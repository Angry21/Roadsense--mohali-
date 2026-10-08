import { describe, it, expect } from 'vitest';
import { parseExifGps, createSyntheticExifJpeg } from '@roadsense/shared';
import { MohaliRoutingService } from '../src/services/RoutingProvider.js';

describe('EXIF GPS Parser & Mohali Validation Tests', () => {
  // Test 1: Valid GPS EXIF
  it('1. extracts valid GPS EXIF from synthetic JPEG', () => {
    const jpeg = createSyntheticExifJpeg({
      latitude: 30.7046,
      longitude: 76.7179,
      altitude: 312.5,
    });

    const result = parseExifGps(jpeg);
    expect(result.hasGps).toBe(true);
    expect(result.source).toBe('exif');
    expect(result.latitude).toBeCloseTo(30.7046, 4);
    expect(result.longitude).toBeCloseTo(76.7179, 4);
    expect(result.altitudeMeters).toBeCloseTo(312.5, 1);
  });

  // Test 2: No GPS EXIF (Plain JPEG with only SOI/EOI)
  it('2. returns location unavailable for JPEG with no EXIF', () => {
    // Minimal JPEG with SOI (FF D8) and EOI (FF D9)
    const plainJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const result = parseExifGps(plainJpeg);

    expect(result.hasGps).toBe(false);
    expect(result.source).toBe('none');
    expect(result.latitude).toBeNull();
    expect(result.longitude).toBeNull();
  });

  // Test 3: Invalid latitude
  it('3. rejects out-of-bounds latitude (> 90 degrees)', () => {
    // Latitude 120 is impossible on Earth
    const jpeg = createSyntheticExifJpeg({
      latitude: 120.5,
      longitude: 76.7179,
    });

    const result = parseExifGps(jpeg);
    expect(result.hasGps).toBe(false);
    expect(result.source).toBe('none');
    expect(result.error).toMatch(/outside valid Earth coordinate ranges/i);
  });

  // Test 4: Invalid longitude
  it('4. rejects out-of-bounds longitude (> 180 degrees)', () => {
    // Longitude 200 is impossible on Earth
    const jpeg = createSyntheticExifJpeg({
      latitude: 30.7046,
      longitude: 200.0,
    });

    const result = parseExifGps(jpeg);
    expect(result.hasGps).toBe(false);
    expect(result.source).toBe('none');
    expect(result.error).toMatch(/outside valid Earth coordinate ranges/i);
  });

  // Test 5: DMS conversion precision
  it('5. accurately converts degrees, minutes, and fractional seconds into decimal degrees', () => {
    // 30° 42' 16.56" N = 30 + 42/60 + 16.56/3600 = 30.7046
    const jpeg = createSyntheticExifJpeg({
      latitude: 30.7046,
      longitude: 76.7179,
    });

    const result = parseExifGps(jpeg);
    expect(result.hasGps).toBe(true);
    expect(result.latitude).toBeCloseTo(30.7046, 3);
  });

  // Test 6: N/S/E/W conversion (Southern & Western hemisphere)
  it('6. correctly applies negative signs for Southern (S) and Western (W) coordinates', () => {
    // Buenos Aires coordinates: -34.6037° S, -58.3816° W
    const jpeg = createSyntheticExifJpeg({
      latitude: -34.6037,
      longitude: -58.3816,
    });

    const result = parseExifGps(jpeg);
    expect(result.hasGps).toBe(true);
    expect(result.latitude).toBeCloseTo(-34.6037, 3);
    expect(result.longitude).toBeCloseTo(-58.3816, 3);
  });

  // Test 7: Malformed EXIF
  it('7. safely handles malformed or truncated EXIF headers without throwing', () => {
    // Truncated buffer with only APP1 marker and partial Exif string
    const malformed = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20, 0x45, 0x78]);
    const result = parseExifGps(malformed);

    expect(result.hasGps).toBe(false);
    expect(result.source).toBe('none');
  });

  // Test 8: Image with EXIF APP1 but no GPS IFD
  it('8. handles image with valid EXIF headers but missing GPS IFD', () => {
    // Construct APP1 segment with Exif\0\0 and TIFF header, but IFD0 has 0 entries
    const buffer = new ArrayBuffer(40);
    const view = new DataView(buffer);
    view.setUint16(0, 0xffd8); // SOI
    view.setUint16(2, 0xffe1); // APP1
    view.setUint16(4, 34); // length
    view.setUint8(6, 0x45); // E
    view.setUint8(7, 0x78); // x
    view.setUint8(8, 0x69); // i
    view.setUint8(9, 0x66); // f
    view.setUint8(10, 0x00);
    view.setUint8(11, 0x00);
    view.setUint16(12, 0x4d4d); // MM Big Endian
    view.setUint16(14, 42);
    view.setUint32(16, 8); // IFD0 at offset 8 (20)
    view.setUint16(20, 0); // 0 entries
    view.setUint32(22, 0); // next offset
    view.setUint16(26, 0xffd9); // EOI

    const result = parseExifGps(buffer);
    expect(result.hasGps).toBe(false);
    expect(result.source).toBe('none');
  });

  // Test 9: EXIF GPS + valid Mohali coordinates
  it('9. validates extracted EXIF GPS coordinates within Mohali service envelope', async () => {
    const mohaliJpeg = createSyntheticExifJpeg({
      latitude: 30.7046,
      longitude: 76.7179,
    });

    const parsed = parseExifGps(mohaliJpeg);
    expect(parsed.hasGps).toBe(true);

    const routingService = new MohaliRoutingService();
    const route = await routingService.resolve(
      parsed.latitude!,
      parsed.longitude!,
      10
    );

    expect(route.status).toBe('routed');
    expect(route.route?.authorityId).toBe('mc-mohali-general');
  });

  // Test 10: EXIF GPS + outside supported area (Delhi)
  it('10. routes extracted EXIF GPS coordinates outside Mohali to unrouted with fallback', async () => {
    const delhiJpeg = createSyntheticExifJpeg({
      latitude: 28.6139,
      longitude: 77.209,
    });

    const parsed = parseExifGps(delhiJpeg);
    expect(parsed.hasGps).toBe(true);

    const routingService = new MohaliRoutingService();
    const route = await routingService.resolve(
      parsed.latitude!,
      parsed.longitude!,
      10
    );

    expect(route.status).toBe('unrouted');
    expect(route.fallbackChannels?.length).toBeGreaterThan(0);
  });
});
