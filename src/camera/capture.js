import { clampRegion } from './crop.js';

export const DEFAULT_CAPTURE_OPTIONS = Object.freeze({ maxEdge: 1024, quality: 0.85 });

/** Encode a supplied SOURCE-pixel rectangle. Region selection is deliberately separate. */
export async function captureFrame(video, region, options = {}) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    throw new Error('The camera is not ready. Wait for the live view and try again.');
  }
  const { maxEdge, quality } = { ...DEFAULT_CAPTURE_OPTIONS, ...options };
  if (!Number.isInteger(maxEdge) || maxEdge < 1 || !Number.isFinite(quality) || quality <= 0 || quality > 1) {
    throw new Error('Invalid photo encoding options.');
  }
  const crop = clampRegion(region, { width: video.videoWidth, height: video.videoHeight });
  const scale = Math.min(1, maxEdge / Math.max(crop.width, crop.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(crop.width * scale));
  canvas.height = Math.max(1, Math.floor(crop.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Photo capture is unavailable in this browser.');
  context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob?.size || blob.type !== 'image/jpeg') reject(new Error('The photo was empty or JPEG capture was unavailable. Please try again.'));
      else resolve({ blob, width: canvas.width, height: canvas.height, capturedAt: new Date().toISOString() });
    }, 'image/jpeg', quality);
  });
}

export function stopStream(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function cameraError(error) {
  switch (error?.name) {
    case 'NotAllowedError': return 'Camera access was blocked. Allow camera access for this site in your browser and iPhone settings, then try again.';
    case 'NotFoundError': return 'No camera was found. Try a device with a camera.';
    case 'NotReadableError': return 'The camera is busy or unavailable. Close other camera apps, then try again.';
    default: return 'The camera could not start. Check camera access and try again.';
  }
}
