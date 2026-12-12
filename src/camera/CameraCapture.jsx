import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cameraError, captureFrame, stopStream } from './capture.js';
import { fixedSquareGuide, displayRectToSource } from './crop.js';
import './camera.css';

/** Default button/status copy; hosts can override any key via the `labels` prop (e.g. for Japanese). */
export const DEFAULT_CAMERA_LABELS = Object.freeze({
  takePhoto: 'Take photo',
  takingPhoto: 'Taking photo…',
  retake: 'Retake',
  scan: 'Scan',
  reviewStatus: 'Check your photo. Retake it if needed, or tap Scan to identify the items.',
  liveBadge: 'Live view',
  capturedBadge: 'Captured photo',
});

/** onCapture receives { blob, width, height, capturedAt } as soon as a photo is taken; no recognition is performed here.
 * onScan (optional) receives the same object only when the user confirms the photo with Scan — send it for recognition there.
 * onReset lets the host clear results and cancel any future recognition request (also called by Retake). */
export function CameraCapture({ onCapture, onReset, onScan, renderResults, captureOptions, labels, idleHint, hideResults = false }) {
  const text = { ...DEFAULT_CAMERA_LABELS, ...labels };
  const [phase, setPhase] = useState('idle');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState(null);
  const video = useRef(null);
  const guideElement = useRef(null);
  const [guide, setGuide] = useState(null);

  const updateGuide = useCallback(() => {
    const element = video.current;
    if (!element?.videoWidth || !element.videoHeight) return;
    const viewport = element.getBoundingClientRect();
    if (!viewport.width || !viewport.height) { setGuide(null); return; }
    setGuide(fixedSquareGuide({ width: element.videoWidth, height: element.videoHeight }, viewport));
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(updateGuide);
    observer.observe(video.current);
    video.current.addEventListener('resize', updateGuide);
    const element = video.current;
    return () => { observer.disconnect(); element.removeEventListener('resize', updateGuide); };
  }, [updateGuide]);
  const stream = useRef(null);
  const preview = useRef(null);
  const generation = useRef(0);
  const busy = useRef(false);
  const mounted = useRef(false);
  const scanned = useRef(false);

  const release = useCallback(() => {
    generation.current += 1;
    stopStream(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    busy.current = false;
  }, []);

  useEffect(() => {
    mounted.current = true;
    const suspend = () => {
      if (document.visibilityState === 'hidden') {
        release();
        setPhase(current => current === 'captured' ? current : 'idle');
      }
    };
    document.addEventListener('visibilitychange', suspend);
    return () => {
      mounted.current = false;
      release();
      if (preview.current) URL.revokeObjectURL(preview.current);
      document.removeEventListener('visibilitychange', suspend);
    };
  }, [release]);

  async function openCamera() {
    release();
    setMessage('');
    if (!window.isSecureContext) {
      setMessage('Camera access needs a secure connection. Open this page using trusted HTTPS, then try again.');
      setPhase('error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage('Live camera access is unavailable in this browser. Try an up-to-date browser with camera access.');
      setPhase('error');
      return;
    }
    setGuide(null);
    setPhase('requesting');
    const current = generation.current;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      if (!mounted.current || current !== generation.current) { stopStream(nextStream); return; }
      stream.current = nextStream;
      nextStream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (current !== generation.current || !mounted.current) return;
        release();
        setMessage('The camera stopped. Try opening it again.');
        setPhase('error');
      }));
      video.current.srcObject = nextStream;
      // Remain pending until a decoded frame is available; dimensions alone are not enough.
      await video.current.play();
    } catch (error) {
      if (!mounted.current || current !== generation.current) return;
      release();
      setMessage(cameraError(error));
      setPhase('error');
    }
  }

  async function takePhoto() {
    if (phase !== 'live' || busy.current) return;
    busy.current = true;
    setPhase('capturing');
    setMessage('');
    const current = generation.current;
    try {
      const element = video.current;
      const viewport = element.getBoundingClientRect();
      const visibleGuide = guideElement.current?.getBoundingClientRect();
      if (!visibleGuide) throw new Error('The crop guide is not ready. Please try again.');
      const expected = fixedSquareGuide({ width: element.videoWidth, height: element.videoHeight }, viewport);
      if (Math.abs(visibleGuide.left - viewport.left - expected.x) > 0.5 ||
          Math.abs(visibleGuide.top - viewport.top - expected.y) > 0.5 ||
          Math.abs(visibleGuide.width - expected.width) > 0.5 || Math.abs(visibleGuide.height - expected.height) > 0.5) {
        updateGuide();
        throw new Error(`The camera layout changed. Please tap ${text.takePhoto} again.`);
      }
      // Read the visible guide at click time, even during a resize/orientation transition.
      const region = displayRectToSource({ x: visibleGuide.left - viewport.left, y: visibleGuide.top - viewport.top,
        width: visibleGuide.width, height: visibleGuide.height },
        { width: element.videoWidth, height: element.videoHeight }, viewport);
      const captured = await captureFrame(element, region, captureOptions);
      if (!mounted.current || current !== generation.current) return;
      const url = URL.createObjectURL(captured.blob);
      if (preview.current) URL.revokeObjectURL(preview.current);
      preview.current = url;
      setPhoto({ ...captured, url });
      scanned.current = false;
      release();
      setPhase('captured');
      // Consumer errors must not turn a valid photo into a camera failure.
      try { await onCapture?.(captured); }
      catch { if (mounted.current && generation.current === current + 1) setMessage(`The photo was captured, but could not be handed off. Tap ${text.retake} to try again.`); }
    } catch (error) {
      if (mounted.current && current === generation.current) {
        busy.current = false;
        setMessage(error.message);
        setPhase('live');
      }
    }
  }

  function confirmScan() {
    if (!photo || scanned.current) return;
    scanned.current = true;
    const { blob, width, height, capturedAt } = photo;
    onScan?.({ blob, width, height, capturedAt });
  }

  function reset() {
    if (preview.current) URL.revokeObjectURL(preview.current);
    preview.current = null;
    setPhoto(null);
    setMessage('');
    onReset?.();
    openCamera();
  }

  const pending = phase === 'requesting';
  const frozen = phase === 'captured';
  return <section className="camera-capture" aria-label="Camera capture">
    <div className="camera-capture__view">
      <div className="camera-capture__stage">
      <video ref={video} muted playsInline autoPlay hidden={frozen}
        aria-label="Live camera view" onLoadedData={() => {
          if (stream.current && video.current?.readyState >= 2 && video.current.videoWidth > 0) {
            updateGuide();
            setPhase(current => current === 'requesting' ? 'live' : current);
          }
        }} />
      {!frozen && guide && ['live', 'capturing'].includes(phase) && <div ref={guideElement}
        className="camera-capture__guide" aria-label="Square crop guide" role="img"
        style={{ left: guide.x, top: guide.y, width: guide.width, height: guide.height }} />}
      </div>
      {frozen && <img src={photo.url} alt="Captured items for this scan" />}
      {['idle', 'error', 'requesting'].includes(phase) && <div className="camera-capture__overlay">
        <svg className="camera-capture__icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M17 13l3-5h8l3 5h7a4 4 0 014 4v20a4 4 0 01-4 4H10a4 4 0 01-4-4V17a4 4 0 014-4z" />
          <circle cx="24" cy="27" r="8" />
          <path d="M34 19h2" />
        </svg>
        <p>{pending ? 'Waiting for camera…' : phase === 'error' ? 'Camera unavailable' : 'Ready when you are'}</p>
        <span>{pending ? 'Allow camera access when your browser asks.' : (idleHint ?? 'Your photo stays on this device in this prototype.')}</span>
      </div>}
      {(phase === 'live' || frozen) && <span className="camera-capture__badge">{frozen ? text.capturedBadge : text.liveBadge}</span>}
    </div>
    <p className="camera-capture__status" role="status" aria-live="polite">
      {message || (frozen ? (onScan ? text.reviewStatus : 'Photo captured. Recognition is not connected yet.') : phase === 'live' ? 'Fit one or more whole items inside the square, with a little space around them.' : phase === 'capturing' ? 'Capturing photo…' : pending ? 'Waiting for permission or a live camera frame.' : hideResults ? '' : 'Open the camera to begin.')}
    </p>
    <div className="camera-capture__actions">
      {frozen ? <div className="camera-capture__split">
          <button type="button" className="camera-capture__retake" onClick={reset}>{text.retake}</button>
          {onScan && <button type="button" className="camera-capture__scan" onClick={confirmScan}>{text.scan}</button>}
        </div> : pending ? <button onClick={() => { release(); setPhase('idle'); }}>Cancel</button> : phase === 'live' || phase === 'capturing' ? <button onClick={takePhoto} disabled={phase !== 'live' || !guide}>{phase === 'capturing' ? text.takingPhoto : text.takePhoto}</button> : <button onClick={openCamera}>{phase === 'error' ? 'Try camera again' : 'Open camera'}</button>}
    </div>
    {!hideResults && <section className="camera-capture__results" aria-label="Results">
      <h2>Results</h2>
      {frozen && renderResults ? renderResults(photo) : <p>{frozen ? 'This photo is ready for a future identification service. No items have been identified.' : 'Capture a photo to prepare a scan.'}</p>}
    </section>}
  </section>;
}
