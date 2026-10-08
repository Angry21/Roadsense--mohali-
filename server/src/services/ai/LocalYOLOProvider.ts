/**
 * Local YOLO Vision AI Provider.
 *
 * Runs actual local inference using YOLOv8 finetuned on road potholes.
 * - Supports JPEG, PNG, and WebP images.
 * - Enforces full-frame uncropped image processing.
 * - Returns detected pothole bounding boxes, counts, and confidence scores.
 * - Dual-mode architecture:
 *     1. Fast-path: HTTP requests to local daemon (http://127.0.0.1:5005)
 *     2. Resilient fallback: Spawns python yolo_inference.py via child_process
 */

import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import type { RoadAnalysis } from '@roadsense/shared';
import { config } from '../../config/index.js';
import {
  type AIProvider,
  type AIProviderInput,
  type AIProviderResult,
  AIProviderError,
} from '../AIProvider.js';

const scriptDir = typeof __dirname !== 'undefined'
  ? __dirname
  : path.resolve(process.cwd(), 'server', 'src', 'services', 'ai');

interface YoloDetectionBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  confidence: number;
  class: string;
}

interface YoloInferenceOutput {
  ok: boolean;
  width?: number;
  height?: number;
  format?: string;
  detections_count: number;
  boxes: YoloDetectionBox[];
  highest_confidence: number;
  inference_time_ms: number;
  model_name?: string;
  error?: string;
}

export class LocalYOLOProvider implements AIProvider {
  public readonly name = 'local-yolo';
  public readonly model = 'yolov8-pothole-finetuned';

  private pythonPath: string;
  private scriptPath: string;
  private daemonUrl = 'http://127.0.0.1:5005';

  constructor() {
    this.scriptPath = path.resolve(scriptDir, 'yolo_inference.py');
    this.pythonPath = this.resolvePythonBinary();
  }

  private resolvePythonBinary(): string {
    const rootDir = typeof __dirname !== 'undefined'
      ? path.resolve(__dirname, '../../../../')
      : process.cwd();
    const venvPythonWin = path.join(rootDir, '.venv', 'Scripts', 'python.exe');
    const venvPythonUnix = path.join(rootDir, '.venv', 'bin', 'python');

    if (fs.existsSync(venvPythonWin)) {
      return venvPythonWin;
    }
    if (fs.existsSync(venvPythonUnix)) {
      return venvPythonUnix;
    }
    return process.platform === 'win32' ? 'python' : 'python3';
  }

  async analyzeRoadImage(input: AIProviderInput): Promise<AIProviderResult> {
    const t0 = Date.now();
    let inferenceOutput: YoloInferenceOutput;

    try {
      // 1. Try fast path via local persistent microservice
      inferenceOutput = await this.tryHttpInference(input.imageBuffer);
    } catch {
      // 2. Fall back to spawning Python script directly via child_process
      try {
        inferenceOutput = await this.runProcessInference(input.imageBuffer);
      } catch (procErr: unknown) {
        throw new AIProviderError(
          'AI_UNAVAILABLE',
          `Local YOLO inference failed: ${(procErr as Error)?.message || 'Process error'}`,
          503
        );
      }
    }

    if (!inferenceOutput.ok) {
      throw new AIProviderError(
        'AI_SCHEMA_REJECTED',
        inferenceOutput.error || 'Local YOLO inference returned an error status.',
        422
      );
    }

    const count = inferenceOutput.detections_count ?? 0;
    const hasPotholes = count > 0;
    const highestConfidence = inferenceOutput.highest_confidence ?? 0;

    // Honest interpretation: Model confidence != Damage severity.
    // If potholes detected, severity is classified by physical extent / confidence heuristic.
    let severity: RoadAnalysis['severity'] = null;
    if (hasPotholes) {
      if (highestConfidence >= 0.8) {
        severity = 'high';
      } else if (highestConfidence >= 0.5) {
        severity = 'medium';
      } else {
        severity = 'low';
      }
    }

    const analysis: RoadAnalysis = {
      image_quality: 'acceptable',
      assessment: hasPotholes ? 'damaged' : 'undamaged',
      damage_type: hasPotholes ? 'pothole' : null,
      severity,
      description: hasPotholes
        ? `${count} pothole${count > 1 ? 's' : ''} detected on road surface by local YOLOv8 model.`
        : 'The visible road surface is intact with no potholes detected by local YOLOv8 model.',
      reason: hasPotholes
        ? `Identified cavity depressions with ${(highestConfidence * 100).toFixed(1)}% model detection confidence.`
        : 'No pothole bounding boxes met the 25% confidence detection threshold.',
      detection_count: count,
      boxes: inferenceOutput.boxes,
      model_confidence: highestConfidence,
      inference_time_ms: inferenceOutput.inference_time_ms || (Date.now() - t0),
    };

    return {
      analysis,
      meta: {
        provider: this.name,
        model: this.model,
        schemaVersion: config.schemaVersion,
        promptVersion: config.promptVersion,
      },
    };
  }

  private async tryHttpInference(buffer: Buffer): Promise<YoloInferenceOutput> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(`${this.daemonUrl}/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': buffer.length.toString(),
        },
        body: buffer,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP status ${response.status}`);
      }

      return (await response.json()) as YoloInferenceOutput;
    } finally {
      clearTimeout(timeout);
    }
  }

  private runProcessInference(buffer: Buffer): Promise<YoloInferenceOutput> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.pythonPath, [this.scriptPath, '--stdin'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let stdoutData = '';
      let stderrData = '';

      child.stdout.on('data', (chunk) => {
        stdoutData += chunk.toString();
      });

      child.stderr.on('data', (chunk) => {
        stderrData += chunk.toString();
      });

      child.on('error', (err) => {
        reject(err);
      });

      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`YOLO process exited with code ${code}: ${stderrData}`));
          return;
        }

        try {
          const parsed = JSON.parse(stdoutData.trim()) as YoloInferenceOutput;
          resolve(parsed);
        } catch {
          reject(new Error(`Failed to parse YOLO output JSON: ${stdoutData}`));
        }
      });

      // Write full image frame to stdin and close stream
      child.stdin.write(buffer);
      child.stdin.end();
    });
  }
}
