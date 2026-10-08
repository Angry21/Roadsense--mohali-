const fs = require('fs');
const path = require('path');
const { createSyntheticExifJpeg, parseExifGps } = require('../shared/dist/index.js');

const targetPath = path.resolve(__dirname, '../demo-data/demo-pothole-with-gps.jpg');

if (!fs.existsSync(targetPath)) {
  console.error('Target file does not exist:', targetPath);
  process.exit(1);
}

const baseBuffer = fs.readFileSync(targetPath);

// Generate synthetic EXIF header with Mohali coordinates
const exifJpeg = createSyntheticExifJpeg({
  latitude: 30.7046,
  longitude: 76.7179,
  altitude: 312,
  captureDate: '2026-10-07T14:30:00.000Z',
});

// exifJpeg is: SOI (2 bytes: FF D8) + APP1 (170 bytes: FF E1 ... ) + EOI (2 bytes: FF D9)
// Extract the complete APP1 segment (indices 2 to exifJpeg.length - 2)
const app1Segment = exifJpeg.subarray(2, exifJpeg.length - 2);

// Combine: SOI from base image + APP1 segment + remainder of base image
const combinedBuffer = Buffer.concat([
  baseBuffer.subarray(0, 2),
  app1Segment,
  baseBuffer.subarray(2),
]);

fs.writeFileSync(targetPath, combinedBuffer);

// Verify parsing
const parsed = parseExifGps(combinedBuffer);
console.log('[EXIF Injection] Successfully injected EXIF GPS into demo-pothole-with-gps.jpg:');
console.log('  hasGps:', parsed.hasGps);
console.log('  latitude:', parsed.latitude);
console.log('  longitude:', parsed.longitude);
console.log('  altitudeMeters:', parsed.altitudeMeters);
console.log('  capturedAt:', parsed.capturedAt);
console.log('  source:', parsed.source);

if (!parsed.hasGps || parsed.latitude !== 30.7046 || parsed.longitude !== 76.7179) {
  console.error('ERROR: Verification failed!');
  process.exit(1);
}
