import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { LocalYOLOProvider } from '../src/services/ai/LocalYOLOProvider.js';

describe('LocalYOLOProvider Integration Test', () => {
  const provider = new LocalYOLOProvider();

  it('initializes with correct name and model', () => {
    expect(provider.name).toBe('local-yolo');
    expect(provider.model).toBe('yolov8-pothole-finetuned');
  });

  it('runs real local YOLOv8 inference on test pothole image', async () => {
    const testImgPath = 'd:\\EXAMS\\sem 7\\ph\\our-national-pothole-is-here-v0-ws6aeb8ad9j11.webp';
    if (!fs.existsSync(testImgPath)) {
      // Skip if file not on this machine
      return;
    }

    const imgBuffer = fs.readFileSync(testImgPath);
    const result = await provider.analyzeRoadImage({
      imageBuffer: imgBuffer,
      mimeType: 'image/webp',
      requestId: 'test-yolo-webp',
    });

    expect(result).toBeDefined();
    expect(result.analysis.image_quality).toBe('acceptable');
    expect(result.analysis.assessment).toBe('damaged');
    expect(result.analysis.damage_type).toBe('pothole');
    expect(result.analysis.detection_count).toBeGreaterThan(0);
    expect(result.analysis.boxes).toBeDefined();
    expect(result.analysis.boxes!.length).toBeGreaterThan(0);
    expect(result.analysis.boxes![0].class).toBe('pothole');
    expect(result.analysis.boxes![0].confidence).toBeGreaterThan(0.5);
    expect(result.meta.provider).toBe('local-yolo');
    expect(result.meta.model).toBe('yolov8-pothole-finetuned');
  }, 25000); // 25s timeout for CPU inference
});
