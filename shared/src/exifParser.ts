/**
 * Lightweight, Resilient EXIF GPS Metadata Parser.
 *
 * Implements:
 * - Direct extraction of GPS coordinates from already-captured image files (JPEG APP1 / TIFF)
 * - Pure TypeScript / zero external dependencies
 * - Both Little-Endian ('II') and Big-Endian ('MM') TIFF byte alignment
 * - Degrees, Minutes, Seconds (DMS) rational conversion to decimal degrees
 * - Hemisphere direction handling ('N', 'S', 'E', 'W')
 * - Range validation: latitude in [-90, 90], longitude in [-180, 180]
 * - Fails safely on missing, truncated, or malformed EXIF data without throwing exceptions
 * - Preserves user privacy: extracts strictly GPS and capture timestamps; ignores personal metadata
 */

import type { ExifGpsResult } from './types/index.js';

/**
 * Normalizes input buffer to a DataView.
 */
function toDataView(buffer: ArrayBuffer | Uint8Array | Buffer): DataView {
  if (buffer instanceof DataView) {
    return buffer;
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(buffer)) {
    return new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }
  if (buffer instanceof Uint8Array) {
    return new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }
  return new DataView(buffer);
}

/**
 * Read an unsigned rational (2x 32-bit uints: numerator / denominator).
 */
function readRational(
  view: DataView,
  offset: number,
  littleEndian: boolean
): number | null {
  if (offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  const val = num / den;
  return Number.isFinite(val) ? val : null;
}

/**
 * Parse EXIF GPS coordinates from an image buffer.
 * Supports JPEG with APP1 Exif marker.
 *
 * Returns an ExifGpsResult object. Guaranteed never to throw.
 */
export function parseExifGps(buffer: ArrayBuffer | Uint8Array | Buffer): ExifGpsResult {
  const fallbackResult: ExifGpsResult = {
    hasGps: false,
    latitude: null,
    longitude: null,
    altitudeMeters: null,
    capturedAt: null,
    source: 'none',
  };

  try {
    const view = toDataView(buffer);
    const totalBytes = view.byteLength;

    if (totalBytes < 16) {
      return fallbackResult;
    }

    let tiffOffset = -1;

    // 1. Check for JPEG SOI marker (0xFFD8)
    if (view.getUint16(0) === 0xffd8) {
      let offset = 2;
      while (offset < totalBytes - 4) {
        const marker = view.getUint16(offset);
        // APP1 marker is 0xFFE1
        if (marker === 0xffe1) {
          const app1Length = view.getUint16(offset + 2);
          // Check for 'Exif\0\0' (0x45786966 0x0000)
          if (
            offset + 10 <= totalBytes &&
            view.getUint8(offset + 4) === 0x45 && // E
            view.getUint8(offset + 5) === 0x78 && // x
            view.getUint8(offset + 6) === 0x69 && // i
            view.getUint8(offset + 7) === 0x66 && // f
            view.getUint8(offset + 8) === 0x00 &&
            view.getUint8(offset + 9) === 0x00
          ) {
            tiffOffset = offset + 10;
            break;
          }
          offset += 2 + app1Length;
        } else if ((marker & 0xff00) === 0xff00) {
          // If SOS (Start of Scan) or EOI reached, stop scanning headers
          if (marker === 0xffda || marker === 0xffd9) {
            break;
          }
          const markerLen = view.getUint16(offset + 2);
          offset += 2 + markerLen;
        } else {
          break;
        }
      }
    } else if (
      // Check for standalone TIFF header (e.g. raw or WebP EXIF chunk payload)
      view.getUint16(0) === 0x4949 ||
      view.getUint16(0) === 0x4d4d
    ) {
      tiffOffset = 0;
    }

    if (tiffOffset === -1 || tiffOffset + 8 > totalBytes) {
      return fallbackResult;
    }

    // 2. TIFF Header verification
    const byteOrderMarker = view.getUint16(tiffOffset);
    let littleEndian: boolean;

    if (byteOrderMarker === 0x4949) {
      littleEndian = true; // 'II' = Intel / Little-Endian
    } else if (byteOrderMarker === 0x4d4d) {
      littleEndian = false; // 'MM' = Motorola / Big-Endian
    } else {
      return fallbackResult;
    }

    // 42 magic number
    const magicNumber = view.getUint16(tiffOffset + 2, littleEndian);
    if (magicNumber !== 42 && magicNumber !== 0x002a) {
      return fallbackResult;
    }

    const firstIfdOffsetRel = view.getUint32(tiffOffset + 4, littleEndian);
    const ifd0Offset = tiffOffset + firstIfdOffsetRel;

    if (ifd0Offset + 2 > totalBytes) {
      return fallbackResult;
    }

    // 3. Scan IFD0 for GPSInfoIFDPointer (0x8825) & ExifIFDPointer (0x8769)
    const numEntries = view.getUint16(ifd0Offset, littleEndian);
    let gpsIfdOffset = -1;
    let exifIfdOffset = -1;

    for (let i = 0; i < numEntries; i++) {
      const entryOffset = ifd0Offset + 2 + i * 12;
      if (entryOffset + 12 > totalBytes) break;

      const tag = view.getUint16(entryOffset, littleEndian);
      if (tag === 0x8825) {
        // GPSInfoIFDPointer
        const valOffset = view.getUint32(entryOffset + 8, littleEndian);
        gpsIfdOffset = tiffOffset + valOffset;
      } else if (tag === 0x8769) {
        // ExifIFDPointer
        const valOffset = view.getUint32(entryOffset + 8, littleEndian);
        exifIfdOffset = tiffOffset + valOffset;
      }
    }

    // Capture date from ExifIFD if present (DateTimeOriginal 0x9003)
    let captureDate: string | null = null;
    if (exifIfdOffset > 0 && exifIfdOffset + 2 <= totalBytes) {
      const numExifEntries = view.getUint16(exifIfdOffset, littleEndian);
      for (let i = 0; i < numExifEntries; i++) {
        const entryOffset = exifIfdOffset + 2 + i * 12;
        if (entryOffset + 12 > totalBytes) break;
        const tag = view.getUint16(entryOffset, littleEndian);
        if (tag === 0x9003 || tag === 0x9004) {
          // DateTimeOriginal / DateTimeDigitized
          const strOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
          const count = view.getUint32(entryOffset + 4, littleEndian);
          if (strOffset + count <= totalBytes && count >= 19) {
            let str = '';
            for (let c = 0; c < count - 1; c++) {
              str += String.fromCharCode(view.getUint8(strOffset + c));
            }
            // Format YYYY:MM:DD HH:MM:SS -> ISO
            const match = str.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
            if (match) {
              captureDate = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}.000Z`;
            }
          }
        }
      }
    }

    if (gpsIfdOffset === -1 || gpsIfdOffset + 2 > totalBytes) {
      return fallbackResult;
    }

    // 4. Scan GPS IFD
    const numGpsEntries = view.getUint16(gpsIfdOffset, littleEndian);
    let latRef: string | null = null;
    let lonRef: string | null = null;
    let latDms: [number, number, number] | null = null;
    let lonDms: [number, number, number] | null = null;
    let altitude: number | null = null;
    let altitudeRef = 0;
    let gpsDateStamp: string | null = null;
    let gpsTimeHms: [number, number, number] | null = null;

    for (let i = 0; i < numGpsEntries; i++) {
      const entryOffset = gpsIfdOffset + 2 + i * 12;
      if (entryOffset + 12 > totalBytes) break;

      const tag = view.getUint16(entryOffset, littleEndian);

      switch (tag) {
        case 0x0001: {
          // GPSLatitudeRef ('N' or 'S')
          const char = String.fromCharCode(view.getUint8(entryOffset + 8)).toUpperCase();
          if (char === 'N' || char === 'S') latRef = char;
          break;
        }
        case 0x0002: {
          // GPSLatitude (3 RATIONALs)
          const valOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
          if (valOffset + 24 <= totalBytes) {
            const d = readRational(view, valOffset, littleEndian);
            const m = readRational(view, valOffset + 8, littleEndian);
            const s = readRational(view, valOffset + 16, littleEndian);
            if (d !== null && m !== null && s !== null) {
              latDms = [d, m, s];
            }
          }
          break;
        }
        case 0x0003: {
          // GPSLongitudeRef ('E' or 'W')
          const char = String.fromCharCode(view.getUint8(entryOffset + 8)).toUpperCase();
          if (char === 'E' || char === 'W') lonRef = char;
          break;
        }
        case 0x0004: {
          // GPSLongitude (3 RATIONALs)
          const valOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
          if (valOffset + 24 <= totalBytes) {
            const d = readRational(view, valOffset, littleEndian);
            const m = readRational(view, valOffset + 8, littleEndian);
            const s = readRational(view, valOffset + 16, littleEndian);
            if (d !== null && m !== null && s !== null) {
              lonDms = [d, m, s];
            }
          }
          break;
        }
        case 0x0005: {
          // GPSAltitudeRef (0 = above sea level, 1 = below)
          altitudeRef = view.getUint8(entryOffset + 8);
          break;
        }
        case 0x0006: {
          // GPSAltitude (1 RATIONAL)
          const valOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
          if (valOffset + 8 <= totalBytes) {
            altitude = readRational(view, valOffset, littleEndian);
          }
          break;
        }
        case 0x0007: {
          // GPSTimeStamp (3 RATIONALs: hours, minutes, seconds)
          const valOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
          if (valOffset + 24 <= totalBytes) {
            const h = readRational(view, valOffset, littleEndian);
            const m = readRational(view, valOffset + 8, littleEndian);
            const s = readRational(view, valOffset + 16, littleEndian);
            if (h !== null && m !== null && s !== null) {
              gpsTimeHms = [Math.floor(h), Math.floor(m), Math.floor(s)];
            }
          }
          break;
        }
        case 0x001d: {
          // GPSDateStamp (ASCII 'YYYY:MM:DD\0')
          const strOffset = tiffOffset + view.getUint32(entryOffset + 8, littleEndian);
          const count = view.getUint32(entryOffset + 4, littleEndian);
          if (strOffset + count <= totalBytes && count >= 10) {
            let s = '';
            for (let c = 0; c < 10; c++) {
              s += String.fromCharCode(view.getUint8(strOffset + c));
            }
            gpsDateStamp = s;
          }
          break;
        }
      }
    }

    // 5. Convert DMS to Decimal Degrees
    if (!latDms || !lonDms || !latRef || !lonRef) {
      return fallbackResult;
    }

    let decimalLat = latDms[0] + latDms[1] / 60 + latDms[2] / 3600;
    if (latRef === 'S') {
      decimalLat = -decimalLat;
    }

    let decimalLon = lonDms[0] + lonDms[1] / 60 + lonDms[2] / 3600;
    if (lonRef === 'W') {
      decimalLon = -decimalLon;
    }

    // 6. Strict validation: latitude in [-90, 90], longitude in [-180, 180]
    if (
      !Number.isFinite(decimalLat) ||
      !Number.isFinite(decimalLon) ||
      decimalLat < -90 ||
      decimalLat > 90 ||
      decimalLon < -180 ||
      decimalLon > 180
    ) {
      return {
        ...fallbackResult,
        error: 'EXIF GPS coordinates were outside valid Earth coordinate ranges.',
      };
    }

    // Format altitude
    let finalAltitude: number | null = null;
    if (altitude !== null) {
      finalAltitude = altitudeRef === 1 ? -altitude : altitude;
    }

    // Format final timestamp
    let finalCapturedAt = captureDate;
    if (!finalCapturedAt && gpsDateStamp) {
      const parts = gpsDateStamp.split(':');
      if (parts.length === 3) {
        const year = parts[0];
        const month = parts[1];
        const day = parts[2];
        const h = gpsTimeHms ? String(gpsTimeHms[0]).padStart(2, '0') : '00';
        const m = gpsTimeHms ? String(gpsTimeHms[1]).padStart(2, '0') : '00';
        const s = gpsTimeHms ? String(gpsTimeHms[2]).padStart(2, '0') : '00';
        finalCapturedAt = `${year}-${month}-${day}T${h}:${m}:${s}.000Z`;
      }
    }

    return {
      hasGps: true,
      latitude: Number(decimalLat.toFixed(6)),
      longitude: Number(decimalLon.toFixed(6)),
      altitudeMeters: finalAltitude !== null ? Number(finalAltitude.toFixed(1)) : null,
      capturedAt: finalCapturedAt,
      source: 'exif',
    };
  } catch (err: unknown) {
    return {
      ...fallbackResult,
      error: (err as Error)?.message || 'Failed to parse EXIF metadata.',
    };
  }
}

/**
 * Utility helper to generate a synthetic test JPEG with embedded EXIF GPS tags.
 * Used exclusively for deterministic unit tests and offline viva demonstration.
 */
export function createSyntheticExifJpeg(options: {
  latitude: number;
  longitude: number;
  altitude?: number;
}): Uint8Array {
  const { latitude, longitude, altitude = 312 } = options;

  // Decompose degrees, minutes, seconds
  const toDms = (deg: number) => {
    const absDeg = Math.abs(deg);
    const d = Math.floor(absDeg);
    const minFloat = (absDeg - d) * 60;
    const m = Math.floor(minFloat);
    const s = Math.round((minFloat - m) * 60 * 100); // 100x for precision
    return [
      [d, 1],
      [m, 1],
      [s, 100],
    ];
  };

  const latRef = latitude >= 0 ? 'N' : 'S';
  const lonRef = longitude >= 0 ? 'E' : 'W';
  const latRationals = toDms(latitude);
  const lonRationals = toDms(longitude);

  // Construct a minimal valid JPEG with APP1 EXIF segment (Big-Endian for simplicity)
  // APP1: 0xFFE1, length (2 bytes), 'Exif\0\0' (6 bytes), TIFF Header (8 bytes)
  const buffer = new ArrayBuffer(512);
  const view = new DataView(buffer);

  // JPEG SOI
  view.setUint16(0, 0xffd8);

  // APP1 Marker
  view.setUint16(2, 0xffe1);
  const app1LengthOffset = 4;

  // 'Exif\0\0'
  view.setUint8(6, 0x45);
  view.setUint8(7, 0x78);
  view.setUint8(8, 0x69);
  view.setUint8(9, 0x66);
  view.setUint8(10, 0x00);
  view.setUint8(11, 0x00);

  // TIFF Header starts at offset 12
  const tiffStart = 12;
  // 'MM' Big-Endian
  view.setUint16(tiffStart, 0x4d4d);
  view.setUint16(tiffStart + 2, 42); // 0x002A
  view.setUint32(tiffStart + 4, 8); // IFD0 at tiffStart + 8

  // IFD0 at tiffStart + 8 (offset 20)
  const ifd0 = tiffStart + 8;
  view.setUint16(ifd0, 1); // 1 entry: GPSInfoIFDPointer
  // Entry: tag 0x8825, type LONG (4), count 1, offset relative to tiffStart
  view.setUint16(ifd0 + 2, 0x8825);
  view.setUint16(ifd0 + 4, 4); // LONG
  view.setUint32(ifd0 + 6, 1); // count = 1
  const gpsIfdRelOffset = 26; // tiffStart + 26 = offset 38
  view.setUint32(ifd0 + 10, gpsIfdRelOffset);

  // Next IFD offset = 0
  view.setUint32(ifd0 + 14, 0);

  // GPS IFD at tiffStart + 26 (offset 38)
  const gpsIfd = tiffStart + gpsIfdRelOffset;
  view.setUint16(gpsIfd, 6); // 6 entries: LatRef, Lat, LonRef, Lon, AltRef, Alt

  let entryPos = gpsIfd + 2;
  const dataAreaRel = 104; // values that don't fit in 4 bytes live here

  // 1. GPSLatitudeRef (0x0001, ASCII, 2 chars 'N\0')
  view.setUint16(entryPos, 0x0001);
  view.setUint16(entryPos + 2, 2); // ASCII
  view.setUint32(entryPos + 4, 2); // count
  view.setUint8(entryPos + 8, latRef.charCodeAt(0));
  view.setUint8(entryPos + 9, 0);
  entryPos += 12;

  // 2. GPSLatitude (0x0002, RATIONAL x 3)
  view.setUint16(entryPos, 0x0002);
  view.setUint16(entryPos + 2, 5); // RATIONAL
  view.setUint32(entryPos + 4, 3); // 3 rationals
  view.setUint32(entryPos + 8, dataAreaRel); // offset 104
  entryPos += 12;

  // 3. GPSLongitudeRef (0x0003, ASCII, 2 chars 'E\0')
  view.setUint16(entryPos, 0x0003);
  view.setUint16(entryPos + 2, 2);
  view.setUint32(entryPos + 4, 2);
  view.setUint8(entryPos + 8, lonRef.charCodeAt(0));
  view.setUint8(entryPos + 9, 0);
  entryPos += 12;

  // 4. GPSLongitude (0x0004, RATIONAL x 3)
  view.setUint16(entryPos, 0x0004);
  view.setUint16(entryPos + 2, 5);
  view.setUint32(entryPos + 4, 3);
  view.setUint32(entryPos + 8, dataAreaRel + 24); // offset 128
  entryPos += 12;

  // 5. GPSAltitudeRef (0x0005, BYTE)
  view.setUint16(entryPos, 0x0005);
  view.setUint16(entryPos + 2, 1);
  view.setUint32(entryPos + 4, 1);
  view.setUint8(entryPos + 8, 0); // Above sea level
  entryPos += 12;

  // 6. GPSAltitude (0x0006, RATIONAL)
  view.setUint16(entryPos, 0x0006);
  view.setUint16(entryPos + 2, 5);
  view.setUint32(entryPos + 4, 1);
  view.setUint32(entryPos + 8, dataAreaRel + 48); // offset 152
  entryPos += 12;

  // GPS IFD next offset
  view.setUint32(entryPos, 0);

  // Write Data Area (tiffStart + dataAreaRel = 12 + 104 = 116)
  let dPos = tiffStart + dataAreaRel;

  // Lat Rationals (24 bytes)
  for (const [num, den] of latRationals) {
    view.setUint32(dPos, num);
    view.setUint32(dPos + 4, den);
    dPos += 8;
  }

  // Lon Rationals (24 bytes)
  for (const [num, den] of lonRationals) {
    view.setUint32(dPos, num);
    view.setUint32(dPos + 4, den);
    dPos += 8;
  }

  // Alt Rational (8 bytes)
  view.setUint32(dPos, Math.round(altitude * 10));
  view.setUint32(dPos + 4, 10);
  dPos += 8;

  const app1End = dPos;
  const app1Length = app1End - 4; // exclude marker bytes (2)
  view.setUint16(app1LengthOffset, app1Length);

  // Add JPEG EOI (0xFFD9) at the end
  view.setUint16(app1End, 0xffd9);

  return new Uint8Array(buffer, 0, app1End + 2);
}

/**
 * Mohali Service-Area Conservative Bounding Box.
 * (30.65° N to 30.78° N, 76.68° E to 76.82° E)
 * Note: Not a legal municipal boundary; used for service area validation.
 */
export const MOHALI_BOUNDING_BOX = {
  latMin: 30.65,
  latMax: 30.78,
  lonMin: 76.68,
  lonMax: 76.82,
} as const;

export function isWithinMohaliServiceArea(latitude: number, longitude: number): boolean {
  return (
    latitude >= MOHALI_BOUNDING_BOX.latMin &&
    latitude <= MOHALI_BOUNDING_BOX.latMax &&
    longitude >= MOHALI_BOUNDING_BOX.lonMin &&
    longitude <= MOHALI_BOUNDING_BOX.lonMax
  );
}

