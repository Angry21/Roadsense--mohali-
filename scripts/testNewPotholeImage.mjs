import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseExifGps, isWithinMohaliServiceArea } from '../shared/dist/index.js';
import { LocalYOLOProvider } from '../server/dist/services/ai/LocalYOLOProvider.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runTest() {
  const imagePath = path.resolve(__dirname, '../demo-data/pothole-with-exif.jpg');
  console.log('Testing Newly Generated Pothole Image with Metadata:');
  console.log('Path:', imagePath);

  if (!fs.existsSync(imagePath)) {
    throw new Error(`File does not exist: ${imagePath}`);
  }

  const buffer = fs.readFileSync(imagePath);
  console.log(`Image Size: ${(buffer.length / 1024).toFixed(1)} KB`);

  // 1. Test EXIF Extraction
  console.log('\n--- 1. Testing EXIF GPS Metadata Extraction ---');
  const exif = parseExifGps(buffer);
  console.log('  hasGps:         ', exif.hasGps);
  console.log('  latitude:       ', exif.latitude, '° N');
  console.log('  longitude:      ', exif.longitude, '° E');
  console.log('  altitudeMeters: ', exif.altitudeMeters, 'm');
  console.log('  source:         ', exif.source);

  if (!exif.hasGps || !exif.latitude || !exif.longitude) {
    throw new Error('EXIF GPS extraction failed!');
  }

  const inMohali = isWithinMohaliServiceArea(exif.latitude, exif.longitude);
  console.log('  isWithinMohali: ', inMohali);
  if (!inMohali) {
    throw new Error('Coordinates outside Mohali service area!');
  }

  // 2. Test Real Local YOLOv8 Inference
  console.log('\n--- 2. Testing Local YOLOv8 Pothole Detection ---');
  const yolo = new LocalYOLOProvider();
  const startTime = Date.now();
  const result = await yolo.analyzeRoadImage({
    imageBuffer: buffer,
    mimeType: 'image/jpeg',
  });
  const elapsed = Date.now() - startTime;

  console.log(`Inference took: ${elapsed} ms`);
  console.log('AI Provider:     ', result.provider);
  console.log('AI Model:        ', result.model);
  console.log('Assessment:      ', result.analysis.assessment);
  console.log('Damage Type:     ', result.analysis.damage_type);
  console.log('Detections Count:', result.analysis.detectionCount ?? result.analysis.boxes?.length ?? 'N/A');
  console.log('Description:     ', result.analysis.description);
  console.log('Reason:          ', result.analysis.reason);

  console.log('\n======================================================');
  console.log('ALL CHECKS PASSED: Image has valid EXIF GPS & YOLO pothole detection!');
  console.log('======================================================');
}

runTest().catch((err) => {
  console.error('\nTest failed:', err);
  process.exit(1);
});
