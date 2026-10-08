import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  validateImage,
  formatBytes,
  MAX_IMAGE_BYTES,
  SUPPORTED_MIME_TYPES,
} from './imageValidation';

describe('Image Validation & Metadata Extraction', () => {
  let originalImage: typeof Image;

  beforeEach(() => {
    originalImage = window.Image;
  });

  afterEach(() => {
    window.Image = originalImage;
    vi.restoreAllMocks();
  });

  // Helper to mock successful Image load with given dimensions
  function mockImageDimensions(width: number, height: number) {
    class MockSuccessImage {
      naturalWidth = width;
      naturalHeight = height;
      width = width;
      height = height;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => {
          if (this.onload) this.onload();
        }, 0);
      }
    }
    window.Image = MockSuccessImage as unknown as typeof Image;
  }

  // Helper to mock Image decode failure (corrupt image)
  function mockImageFailure() {
    class MockFailureImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => {
          if (this.onerror) this.onerror();
        }, 0);
      }
    }
    window.Image = MockFailureImage as unknown as typeof Image;
  }

  it('rejects when no file is provided', async () => {
    const result = await validateImage(null);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_REQUIRED');
      expect(result.message).toContain('Please add a road photo');
    }
  });

  it('accepts valid JPEG and extracts metadata correctly', async () => {
    mockImageDimensions(1920, 1080);
    const file = new File(['fake-jpeg-binary-data'], 'road_sample.jpg', {
      type: 'image/jpeg',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.evidence.fileName).toBe('road_sample.jpg');
      expect(result.evidence.mimeType).toBe('image/jpeg');
      expect(result.evidence.width).toBe(1920);
      expect(result.evidence.height).toBe(1080);
      expect(result.evidence.sizeBytes).toBe(file.size);
    }
  });

  it('accepts valid PNG', async () => {
    mockImageDimensions(1280, 720);
    const file = new File(['fake-png-binary-data'], 'road_pothole.png', {
      type: 'image/png',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.evidence.mimeType).toBe('image/png');
      expect(result.evidence.width).toBe(1280);
      expect(result.evidence.height).toBe(720);
    }
  });

  it('accepts valid WebP', async () => {
    mockImageDimensions(2048, 1536);
    const file = new File(['fake-webp-binary-data'], 'road_crack.webp', {
      type: 'image/webp',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.evidence.mimeType).toBe('image/webp');
      expect(result.evidence.width).toBe(2048);
      expect(result.evidence.height).toBe(1536);
    }
  });

  it('rejects unsupported MIME type (e.g. image/gif)', async () => {
    const file = new File(['fake-gif-data'], 'animation.gif', {
      type: 'image/gif',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_INVALID');
      expect(result.message).toContain('JPEG, PNG, or WebP');
    }
  });

  it('rejects non-image MIME type (e.g. application/pdf)', async () => {
    const file = new File(['fake-pdf-data'], 'document.pdf', {
      type: 'application/pdf',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_INVALID');
    }
  });

  it('rejects oversized file (> 10 MB)', async () => {
    // Construct mock file exceeding MAX_IMAGE_BYTES
    const oversizedFile = new File(['test'], 'huge_image.jpg', {
      type: 'image/jpeg',
    });
    Object.defineProperty(oversizedFile, 'size', { value: MAX_IMAGE_BYTES + 1 });

    const result = await validateImage(oversizedFile);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_TOO_LARGE');
      expect(result.message).toContain('Image is too large');
    }
  });

  it('rejects empty file (0 bytes)', async () => {
    const emptyFile = new File([], 'empty.jpg', { type: 'image/jpeg' });
    const result = await validateImage(emptyFile);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_INVALID');
      expect(result.message).toContain('empty');
    }
  });

  it('rejects zero-dimension image (0x0)', async () => {
    mockImageDimensions(0, 0);
    const file = new File(['fake-zero-dimensions'], 'zero.jpg', {
      type: 'image/jpeg',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_INVALID');
      expect(result.message).toContain('zero or invalid');
    }
  });

  it('rejects corrupt image that fails decoding', async () => {
    mockImageFailure();
    const file = new File(['corrupt-header-data'], 'corrupt.jpg', {
      type: 'image/jpeg',
    });

    const result = await validateImage(file);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.code).toBe('IMG_INVALID');
      expect(result.message).toContain('corrupt');
    }
  });

  it('formats byte sizes correctly', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2.5 MB');
  });
});

describe('CRITICAL FULL-FRAME INVARIANT TESTS', () => {
  it('guarantees validation does NOT crop or modify original file reference', async () => {
    const originalContent = 'original-unmodified-full-frame-bytes';
    const sourceFile = new File([originalContent], 'full_frame_evidence.jpg', {
      type: 'image/jpeg',
    });

    // Mock decode
    const originalImage = window.Image;
    class MockEvidenceImage {
      naturalWidth = 1920;
      naturalHeight = 1080;
      width = 1920;
      height = 1080;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => {
          if (this.onload) this.onload();
        }, 0);
      }
    }
    window.Image = MockEvidenceImage as unknown as typeof Image;

    const result = await validateImage(sourceFile);
    expect(result.valid).toBe(true);

    if (result.valid) {
      // Invariant: sizeBytes matches original byte length exactly
      expect(result.evidence.sizeBytes).toBe(sourceFile.size);
      expect(result.evidence.fileName).toBe(sourceFile.name);
      // Invariant: dimensions preserve original aspect ratio and resolution
      expect(result.evidence.width).toBe(1920);
      expect(result.evidence.height).toBe(1080);
    }

    // Verify source file content was unaltered
    const reader = new FileReader();
    const readPromise = new Promise<string>((resolve) => {
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(sourceFile);
    });
    const content = await readPromise;
    expect(content).toBe(originalContent);

    window.Image = originalImage;
  });

  it('verifies that supported MIME list contains only standard complete frame formats', () => {
    expect(SUPPORTED_MIME_TYPES).toEqual(['image/jpeg', 'image/png', 'image/webp']);
  });
});
