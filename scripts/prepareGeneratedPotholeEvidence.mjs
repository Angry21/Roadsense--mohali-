import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createSyntheticExifJpeg, parseExifGps } from '../shared/dist/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sourceImagePath = 'C:/Users/Acer/.gemini/antigravity/brain/3317182e-15d4-4291-a2ea-81158132a8f5/pothole_road_evidence_1791580940278.jpg';
const destPaths = [
  path.resolve(__dirname, '../demo-data/pothole-with-exif.jpg'),
  path.resolve(__dirname, '../pothole-with-exif.jpg'),
];

if (!fs.existsSync(sourceImagePath)) {
  console.error('Source image not found:', sourceImagePath);
  process.exit(1);
}

const baseBuffer = fs.readFileSync(sourceImagePath);

// Mohali coordinates (Sector 70, Mohali)
const exifJpeg = createSyntheticExifJpeg({
  latitude: 30.7046,
  longitude: 76.7179,
  altitude: 312,
  captureDate: '2026-10-10T02:49:00.000Z',
});

// Extract APP1 segment from synthetic JPEG (excluding SOI and EOI)
const app1Segment = exifJpeg.subarray(2, exifJpeg.length - 2);

// In JPEG format, APP1 segment must appear after SOI (0xFFD8)
// Combine SOI + APP1 segment + remainder of original JPEG (which may have APP0 JFIF, DQT, DHT, SOF, SOS...)
const combinedBuffer = Buffer.concat([
  baseBuffer.subarray(0, 2),
  app1Segment,
  baseBuffer.subarray(2),
]);

for (const dest of destPaths) {
  fs.writeFileSync(dest, combinedBuffer);
  console.log(`Saved image with EXIF metadata to: ${dest}`);
}

// Verify with RoadSense parseExifGps
const parsed = parseExifGps(combinedBuffer);
console.log('\n[EXIF Metadata Verification]:');
console.log('  hasGps:         ', parsed.hasGps);
console.log('  latitude:       ', parsed.latitude);
console.log('  longitude:      ', parsed.longitude);
console.log('  altitudeMeters: ', parsed.altitudeMeters);
console.log('  capturedAt:     ', parsed.capturedAt);
console.log('  source:         ', parsed.source);

if (!parsed.hasGps || Math.abs((parsed.latitude || 0) - 30.7046) > 0.0001 || Math.abs((parsed.longitude || 0) - 76.7179) > 0.0001) {
  console.error('FAIL: EXIF extraction mismatch');
  process.exit(1);
}

console.log('\nSUCCESS: Image generated with verified Mohali GPS EXIF metadata!');
