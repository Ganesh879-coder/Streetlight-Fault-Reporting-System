import { useState, useEffect, useRef, useCallback } from 'react';

export interface UseCameraOptions {
  preferredFacingMode?: 'environment' | 'user';
  maxDimension?: number;
  quality?: number;
}

export interface UseCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement>;
  stream: MediaStream | null;
  isActive: boolean;
  isLoading: boolean;
  error: string | null;
  permissionDenied: boolean;
  facingMode: 'environment' | 'user';
  startCamera: () => Promise<void>;
  stopCamera: () => void;
  switchCamera: () => Promise<void>;
  captureFrame: () => Promise<Blob | null>;
}

export function useCamera({
  preferredFacingMode = 'environment',
  maxDimension = 1920,
  quality = 0.85,
}: UseCameraOptions = {}): UseCameraReturn {
  const videoRef = useRef<HTMLVideoElement>(null!);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isActive, setIsActive] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(preferredFacingMode);

  // Stop all active tracks on media stream
  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => {
        track.stop();
      });
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, [stream]);

  // Start media stream with requested facing mode
  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera API is not supported by this browser. Please use the manual file selection fallback.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setPermissionDenied(false);

    // Stop any existing stream first
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }

    try {
      // Prioritize environmental (rear) camera on mobile without requesting microphone
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(mediaStream);
      setIsActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play().catch(() => {
          // Handled via muted autoplay
        });
      }
    } catch (err: any) {
      console.warn('Camera access error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermissionDenied(true);
        setError('Camera permission denied. Please allow camera access in your browser settings or select a photo manually.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setError('No camera device detected on this hardware. Please use the manual file picker.');
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        setError('Camera hardware is currently occupied by another program. Please close other camera apps and retry.');
      } else {
        setError(`Unable to open camera: ${err.message || 'Unknown device error'}`);
      }
      setIsActive(false);
    } finally {
      setIsLoading(false);
    }
  }, [facingMode, stream]);

  // Toggle between environment (rear) and user (front)
  const switchCamera = useCallback(async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    stopCamera();
    // Restart will be triggered by state change or explicit call
  }, [facingMode, stopCamera]);

  // Capture still frame to JPEG Blob
  const captureFrame = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || !isActive || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const canvas = document.createElement('canvas');
    let width = video.videoWidth;
    let height = video.videoHeight;

    // Rescale down if dimensions exceed maxDimension while preserving aspect ratio
    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);

    return new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (blob) => {
          resolve(blob);
        },
        'image/jpeg',
        quality
      );
    });
  }, [isActive, maxDimension, quality]);

  // Clean up stream tracks on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  return {
    videoRef,
    stream,
    isActive,
    isLoading,
    error,
    permissionDenied,
    facingMode,
    startCamera,
    stopCamera,
    switchCamera,
    captureFrame,
  };
}
