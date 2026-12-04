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
  public readonly model = 'pothole_yolov8.pt';

  private pythonPath: string;
  private scriptPath: string;
  private daemonUrl = 'http://127.0.0.1:5005';

  constructor() {
    this.scriptPath = this.resolveScriptPath();
    this.pythonPath = this.resolvePythonBinary();
  }

  private resolveScriptPath(): string {
    const candidates = [
      path.resolve(process.cwd(), 'server', 'src', 'services', 'ai', 'yolo_inference.py'),
      path.resolve(__dirname, 'yolo_inference.py'),
      path.resolve(__dirname, '../../src/services/ai/yolo_inference.py'),
      path.resolve(__dirname, '../../../src/services/ai/yolo_inference.py'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return candidates[0];
  }

  private resolvePythonBinary(): string {
    const candidates = [
      path.resolve(process.cwd(), '.venv', 'Scripts', 'python.exe'),
      path.resolve(process.cwd(), '.venv', 'bin', 'python'),
      path.resolve(__dirname, '../../../../.venv/Scripts/python.exe'),
      path.resolve(__dirname, '../../../../.venv/bin/python'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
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

    // Honest interpretation (Phase 3): Model confidence != Civil damage severity.
    // YOLOv8 identifies optical pothole objects; it does not measure structural/civil depth or asphalt failure.
    // Severity is therefore not artificially fabricated.
    const severity: RoadAnalysis['severity'] = null;

    const analysis: RoadAnalysis = {
      image_quality: 'acceptable',
      assessment: hasPotholes ? 'damaged' : 'undamaged',
      damage_type: hasPotholes ? 'pothole' : null,
      severity,
      description: hasPotholes
        ? `${count} visible pothole${count > 1 ? 's' : ''} identified on the road surface.`
        : 'The visible road surface is intact with no potholes identified.',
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
        model: inferenceOutput.model_name || this.model,
        schemaVersion: config.schemaVersion,
        promptVersion: config.promptVersion,
        imageWidth: inferenceOutput.width,
        imageHeight: inferenceOutput.height,
      },
    };
  }

  private async tryHttpInference(buffer: Buffer): Promise<YoloInferenceOutput> {
    const healthController = new AbortController();
    const healthTimeout = setTimeout(() => healthController.abort(), 200);
    try {
      const healthRes = await fetch(`${this.daemonUrl}/health`, {
        method: 'GET',
        signal: healthController.signal,
      }).catch(() => null);
      if (!healthRes || !healthRes.ok) {
        throw new Error('Local YOLO HTTP daemon is not active');
      }
    } finally {
      clearTimeout(healthTimeout);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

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

      child.stdin.on('error', (err) => {
        // Suppress unhandled EPIPE/EOF on stdin if child exits or closes early
        if ((err as any).code !== 'EPIPE' && (err as any).code !== 'EOF') {
          reject(err);
        }
      });

      // Write full image frame to stdin and close stream
      child.stdin.write(buffer);
      child.stdin.end();
    });
  }
}
