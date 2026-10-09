import { useState, useCallback, useEffect } from 'react';
import { isWithinMaccheStudyArea } from '@streetlight-care/shared';

export interface GeoLocationState {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface UseGeolocationReturn {
  coords: GeoLocationState | null;
  isLoading: boolean;
  error: string | null;
  errorCode: number | null;
  isPoorAccuracy: boolean;
  isOutsideStudyArea: boolean;
  distanceFromCenterKm: number | null;
  fetchLocation: () => Promise<void>;
  clearLocation: () => void;
}

const POOR_ACCURACY_THRESHOLD_METERS = 40;

export function useGeolocation(autoFetch = true): UseGeolocationReturn {
  const [coords, setCoords] = useState<GeoLocationState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<number | null>(null);
  const [isPoorAccuracy, setIsPoorAccuracy] = useState<boolean>(false);
  const [isOutsideStudyArea, setIsOutsideStudyArea] = useState<boolean>(false);
  const [distanceFromCenterKm, setDistanceFromCenterKm] = useState<number | null>(null);

  const clearLocation = useCallback(() => {
    setCoords(null);
    setError(null);
    setErrorCode(null);
    setIsPoorAccuracy(false);
    setIsOutsideStudyArea(false);
    setDistanceFromCenterKm(null);
  }, []);

  const fetchLocation = useCallback(async (): Promise<void> => {
    if (!('geolocation' in navigator)) {
      setError('Geolocation API is not supported by your browser.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setErrorCode(null);

    return new Promise<void>((resolve) => {
      const geoOptions: PositionOptions = {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 5000,
      };

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          const acc = position.coords.accuracy;
          const time = position.timestamp;

          setCoords({
            latitude: lat,
            longitude: lon,
            accuracy: acc,
            timestamp: time,
          });

          // Evaluate study area geofence
          const geofence = isWithinMaccheStudyArea(lat, lon);
          setIsOutsideStudyArea(!geofence.isInside);
          setDistanceFromCenterKm(geofence.distanceKm);

          // Evaluate accuracy quality
          setIsPoorAccuracy(acc > POOR_ACCURACY_THRESHOLD_METERS);
          setIsLoading(false);
          resolve();
        },
        (err) => {
          setErrorCode(err.code);
          let msg = 'Unable to determine your current location.';
          switch (err.code) {
            case err.PERMISSION_DENIED:
              msg = 'Location permission was denied. Please allow GPS access in browser settings to accurately pin streetlight positions.';
              break;
            case err.POSITION_UNAVAILABLE:
              msg = 'GPS satellite / network fix unavailable. Please move closer to an open window or check device location toggles.';
              break;
            case err.TIMEOUT:
              msg = 'Location request timed out. Please tap retry to re-acquire high-accuracy GPS fix.';
              break;
          }
          setError(msg);
          setIsLoading(false);
          resolve();
        },
        geoOptions
      );
    });
  }, []);

  useEffect(() => {
    if (autoFetch) {
      fetchLocation();
    }
  }, [autoFetch, fetchLocation]);

  return {
    coords,
    isLoading,
    error,
    errorCode,
    isPoorAccuracy,
    isOutsideStudyArea,
    distanceFromCenterKm,
    fetchLocation,
    clearLocation,
  };
}
