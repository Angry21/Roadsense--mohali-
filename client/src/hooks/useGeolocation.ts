import { useState, useCallback } from 'react';
import type { LocationEvidence } from '@roadsense/shared';
import { validateLocation } from '../utils/locationValidation';

export type GeolocationStatus =
  | 'permission-not-requested'
  | 'requesting'
  | 'acquired'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'invalid';

export interface UseGeolocationReturn {
  status: GeolocationStatus;
  location: LocationEvidence | null;
  errorMessage: string | null;
  requestLocation: () => Promise<LocationEvidence | null>;
  reset: () => void;
}

export function useGeolocation(initialLocation?: LocationEvidence | null): UseGeolocationReturn {
  const [status, setStatus] = useState<GeolocationStatus>(
    initialLocation ? 'acquired' : 'permission-not-requested'
  );
  const [location, setLocation] = useState<LocationEvidence | null>(initialLocation ?? null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestLocation = useCallback(async (): Promise<LocationEvidence | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setErrorMessage('Geolocation is not supported by your browser or device.');
      return null;
    }

    setStatus('requesting');
    setErrorMessage(null);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const validated = validateLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy,
            capturedAt: new Date(position.timestamp).toISOString(),
          });

          if (validated.valid) {
            setStatus('acquired');
            setLocation(validated.location);
            setErrorMessage(null);
            resolve(validated.location);
          } else {
            setStatus('invalid');
            setErrorMessage(validated.message);
            resolve(null);
          }
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) {
            setStatus('denied');
            setErrorMessage('Location access was not granted.');
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            setStatus('unavailable');
            setErrorMessage('Location information is currently unavailable from your device.');
          } else if (error.code === error.TIMEOUT) {
            setStatus('timeout');
            setErrorMessage('Location request timed out. Please try again.');
          } else {
            setStatus('unavailable');
            setErrorMessage(error.message || 'Unable to retrieve location.');
          }
          resolve(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        }
      );
    });
  }, []);

  const reset = useCallback(() => {
    setStatus('permission-not-requested');
    setLocation(null);
    setErrorMessage(null);
  }, []);

  return {
    status,
    location,
    errorMessage,
    requestLocation,
    reset,
  };
}
