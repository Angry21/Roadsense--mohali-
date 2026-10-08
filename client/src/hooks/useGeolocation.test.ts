import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGeolocation } from './useGeolocation';

describe('useGeolocation Hook', () => {
  const originalGeolocation = navigator.geolocation;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: originalGeolocation,
      writable: true,
      configurable: true,
    });
  });

  it('initializes in permission-not-requested state when no initial location provided', () => {
    const { result } = renderHook(() => useGeolocation());
    expect(result.current.status).toBe('permission-not-requested');
    expect(result.current.location).toBeNull();
    expect(result.current.errorMessage).toBeNull();
  });

  it('handles successful geolocation acquisition', async () => {
    const mockPosition = {
      coords: {
        latitude: 30.7046,
        longitude: 76.7179,
        accuracy: 15,
      },
      timestamp: 1600000000000,
    };

    const getCurrentPositionMock = vi.fn().mockImplementation((success) => {
      success(mockPosition);
    });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: getCurrentPositionMock },
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useGeolocation());

    let acquiredLocation;
    await act(async () => {
      acquiredLocation = await result.current.requestLocation();
    });

    expect(result.current.status).toBe('acquired');
    expect(result.current.location?.latitude).toBe(30.7046);
    expect(result.current.location?.longitude).toBe(76.7179);
    expect(result.current.location?.accuracyMeters).toBe(15);
    expect(result.current.errorMessage).toBeNull();
    expect(acquiredLocation).toEqual(result.current.location);
  });

  it('handles permission denied error (code 1)', async () => {
    const getCurrentPositionMock = vi.fn().mockImplementation((_success, error) => {
      error({
        code: 1, // PERMISSION_DENIED
        message: 'User denied Geolocation',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: getCurrentPositionMock },
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      const loc = await result.current.requestLocation();
      expect(loc).toBeNull();
    });

    expect(result.current.status).toBe('denied');
    expect(result.current.errorMessage).toContain('Location access was not granted');
    expect(result.current.location).toBeNull();
  });

  it('handles position unavailable error (code 2)', async () => {
    const getCurrentPositionMock = vi.fn().mockImplementation((_success, error) => {
      error({
        code: 2, // POSITION_UNAVAILABLE
        message: 'Position unavailable',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: getCurrentPositionMock },
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      await result.current.requestLocation();
    });

    expect(result.current.status).toBe('unavailable');
    expect(result.current.errorMessage).toContain('unavailable');
  });

  it('handles timeout error (code 3)', async () => {
    const getCurrentPositionMock = vi.fn().mockImplementation((_success, error) => {
      error({
        code: 3, // TIMEOUT
        message: 'Timeout expired',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: getCurrentPositionMock },
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      await result.current.requestLocation();
    });

    expect(result.current.status).toBe('timeout');
    expect(result.current.errorMessage).toContain('timed out');
  });

  it('handles browser without geolocation support', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: undefined,
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      await result.current.requestLocation();
    });

    expect(result.current.status).toBe('unavailable');
    expect(result.current.errorMessage).toContain('not supported');
  });
});
