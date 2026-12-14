import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cameraError, captureFrame, stopStream } from './capture.js';
import { fixedSquareGuide, displayRectToSource } from './crop.js';
import './camera.css';

/** Default button/status copy; hosts can override any key via the `labels` prop (e.g. for Japanese). */
export const DEFAULT_CAMERA_LABELS = Object.freeze({
  region: 'Camera capture',
  view: 'Live camera view',
  guide: 'Square crop guide',
  preview: 'Captured photo',
  open: 'Open camera',
  retry: 'Try camera again',
  cancel: 'Cancel',
  idleTitle: 'Frame one piece of packaging',
  idleHint: 'Leave a little room around its edges.',
  waiting: 'Waiting for camera…',
  permission: 'Allow camera access when your browser asks.',
  unavailable: 'Camera unavailable',
  fit: 'Fit the packaging inside the square.',
  takePhoto: 'Take photo',
  takingPhoto: 'Taking photo…',
  retake: 'Retake',
  confirm: 'Make a card',
  reviewStatus: 'Keep this photo or retake it.',
  liveBadge: 'Live view',
  capturedBadge: 'Captured photo',
});

/** onCapture receives the frozen JPEG. onConfirm receives the same JPEG after the user accepts it. */
export function CameraCapture({ onCapture, onReset, onConfirm, captureOptions, labels }) {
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
  const confirmed = useRef(false);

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
      confirmed.current = false;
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

  function confirmPhoto() {
    if (!photo || confirmed.current) return;
    confirmed.current = true;
    const { blob, width, height, capturedAt } = photo;
    onConfirm?.({ blob, width, height, capturedAt });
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
  return <section className="camera-capture" aria-label={text.region}>
    <div className="camera-capture__view">
      <div className="camera-capture__stage">
      <video ref={video} muted playsInline autoPlay hidden={frozen}
        aria-label={text.view} onLoadedData={() => {
          if (stream.current && video.current?.readyState >= 2 && video.current.videoWidth > 0) {
            updateGuide();
            setPhase(current => current === 'requesting' ? 'live' : current);
          }
        }} />
      {!frozen && guide && ['live', 'capturing'].includes(phase) && <div ref={guideElement}
        className="camera-capture__guide" aria-label={text.guide} role="img"
        style={{ left: guide.x, top: guide.y, width: guide.width, height: guide.height }} />}
      </div>
      {frozen && <img src={photo.url} alt={text.preview} />}
      {['idle', 'error', 'requesting'].includes(phase) && <div className="camera-capture__overlay">
        {phase === 'idle' ? <div className="capture-example" aria-hidden="true">
          <div className="capture-example__card">
            <div className="capture-example__well"><div className="capture-example__wrapper"><i /><b>CITRUS</b></div></div>
          </div>
        </div> : <svg className="camera-capture__icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M17 13l3-5h8l3 5h7a4 4 0 014 4v20a4 4 0 01-4 4H10a4 4 0 01-4-4V17a4 4 0 014-4z" />
          <circle cx="24" cy="27" r="8" />
          <path d="M34 19h2" />
        </svg>}
        <p>{pending ? text.waiting : phase === 'error' ? text.unavailable : text.idleTitle}</p>
        <span>{pending ? text.permission : text.idleHint}</span>
      </div>}
      {(phase === 'live' || frozen) && <span className="camera-capture__badge">{frozen ? text.capturedBadge : text.liveBadge}</span>}
    </div>
    <p className="camera-capture__status" role="status" aria-live="polite">
      {message || (frozen ? text.reviewStatus : phase === 'live' ? text.fit : '')}
    </p>
    <div className="camera-capture__actions">
      {frozen ? <div className="camera-capture__split">
          <button type="button" className="camera-capture__retake" onClick={reset}>{text.retake}</button>
          {onConfirm && <button type="button" className="camera-capture__confirm" onClick={confirmPhoto}>{text.confirm}</button>}
        </div> : pending ? <button onClick={() => { release(); setPhase('idle'); }}>{text.cancel}</button> : phase === 'live' || phase === 'capturing' ? <button onClick={takePhoto} disabled={phase !== 'live' || !guide}>{phase === 'capturing' ? text.takingPhoto : text.takePhoto}</button> : <button onClick={openCamera}>{phase === 'error' ? text.retry : text.open}</button>}
    </div>
  </section>;
}
