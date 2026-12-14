import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from '../components/TopBar.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { cutSubject, maskCanvas, segmentAt } from '../images/segment.js';
import './selectSubject.css';

const copy = {
  en: {
    title: 'Pick your keepsake', auto: 'Tap to select', manual: 'Trace edges', whole: 'Whole photo',
    tapHint: 'Tap the package you want to keep.',
    traceHint: 'Tap around the edges in order. Add at least three points.',
    wholeHint: 'Your full photo will go on the card.',
    selected: 'The bright area will be kept. Tap again or trace the edges to adjust.',
    miss: 'No clear outline here. Try another spot, trace the edges, or keep the whole photo.',
    area: 'Select on the photo', modes: 'Selection method', undo: 'Undo point', count: 'points',
    confirm: 'Make card', back: 'Back to camera', error: 'Couldn’t cut this outline. Try again or use the whole photo.'
  },
  ja: {
    title: '残したいものを選ぶ', auto: 'タップで選ぶ', manual: '輪郭を囲む', whole: '写真全体',
    tapHint: '残したいパッケージをタップしてください。',
    traceHint: '輪郭に沿って順番にタップしてください。3 点以上で囲めます。',
    wholeHint: '写真全体をカードに収めます。',
    selected: '明るい部分を残します。別の場所をタップするか、輪郭を囲んで調整できます。',
    miss: '輪郭を見つけられません。別の場所をタップするか、輪郭を囲むか、写真全体を選んでください。',
    area: '写真上で選ぶ', modes: '選び方', undo: '1 点戻す', count: '点',
    confirm: 'カードを作る', back: '撮影に戻る', error: '切り抜けませんでした。もう一度試すか、写真全体を選んでください。'
  }
};

function traceArea(points) {
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    twiceArea += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twiceArea) / 2;
}

export function SelectSubject({ photo, onConfirm, onBack, language, automaticFailed = false }) {
  const { lang } = useLanguage();
  const t = copy[language || lang] || copy.en;
  const [mode, setMode] = useState('auto');
  const [image, setImage] = useState(null);
  const [points, setPoints] = useState([]);
  const [region, setRegion] = useState(null);
  const [miss, setMiss] = useState(automaticFailed);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pixels = useRef(null);
  const overlay = useRef(null);
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    const url = URL.createObjectURL(photo.blob);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      const preview = document.createElement('canvas');
      const scale = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
      preview.width = Math.max(1, Math.round(img.naturalWidth * scale));
      preview.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = preview.getContext('2d');
      ctx.drawImage(img, 0, 0, preview.width, preview.height);
      pixels.current = ctx.getImageData(0, 0, preview.width, preview.height);
    };
    img.onerror = () => setError(true);
    img.src = url;
    return () => {
      active.current = false;
      img.onload = img.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [photo.blob]);

  useEffect(() => {
    if (!overlay.current || !image) return;
    const canvas = overlay.current;
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (mode === 'auto' && region) {
      ctx.fillStyle = 'rgba(18,22,23,.67)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(region.alpha, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (mode !== 'manual' || !points.length) return;
    const unit = w / Math.max(1, canvas.getBoundingClientRect().width);
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h));
    if (points.length >= 3) {
      ctx.closePath();
      ctx.save();
      ctx.fillStyle = 'rgba(18,22,23,.65)';
      ctx.rect(0, 0, w, h);
      ctx.fill('evenodd');
      ctx.restore();
    }
    ctx.lineWidth = unit * 2;
    ctx.strokeStyle = '#fff6ae';
    ctx.stroke();
    for (const p of points) {
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, unit * 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff6ae';
      ctx.fill();
    }
  }, [image, mode, points, region]);

  async function choose(event) {
    if (busy || mode === 'whole') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const keyboard = event.detail === 0;
    const point = {
      x: keyboard ? .5 : Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: keyboard ? .5 : Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    };
    setError(false);
    if (mode === 'manual') {
      setPoints(prev => [...prev, point]);
      return;
    }
    if (!pixels.current) return;
    setBusy(true);
    setMiss(false);
    setRegion(null);
    try {
      const { selectAtPoint } = await import('../images/autoSegment.js');
      const selection = await selectAtPoint(photo.blob, point);
      if (selection) {
        setRegion(selection);
        return;
      }
    } catch {
      // Keep colour selection available offline if inference failed.
    } finally {
      setBusy(false);
    }
    const found = segmentAt(pixels.current, point);
    setMiss(!found);
    setRegion(found ? { alpha: maskCanvas(found), bounds: found.bounds } : null);
  }

  async function confirm() {
    setBusy(true);
    setError(false);
    try {
      const selection = mode === 'auto' ? region : { points };
      const blob = mode === 'whole' ? photo.blob : await cutSubject(image, selection);
      if (active.current) onConfirm(blob, mode === 'auto' ? 'tap' : mode === 'manual' ? 'trace' : 'whole');
    } catch {
      if (active.current) { setError(true); setBusy(false); }
    }
  }

  const ready = mode === 'whole' || (mode === 'auto' ? region : points.length >= 3 && traceArea(points) > .0001);
  const hint = busy ? (lang === 'ja' ? '処理中…' : 'Working…') : mode === 'whole' ? t.wholeHint : mode === 'manual' ? t.traceHint : miss ? t.miss : region ? t.selected : t.tapHint;
  return <main className="page select-page">
    <TopBar onBack={onBack} backLabel={t.back} />
    <header className="page-header"><h1>{t.title}</h1></header>
    <div className="subject-modes" role="group" aria-label={t.modes}>
      {['auto', 'manual', 'whole'].map(key => <button key={key} type="button" disabled={busy}
        aria-pressed={mode === key} onClick={() => { setMode(key); setError(false); }}>{t[key]}</button>)}
    </div>
    <p className="subject-hint" role="status">{hint}</p>
    <div className="subject-mat">
      {image && <button type="button" className="subject-photo" onClick={choose} aria-label={t.area} disabled={mode === 'whole' || busy}>
        <img src={image.src} alt="" draggable="false" />
        <canvas ref={overlay} width={pixels.current?.width || 320} height={pixels.current?.height || 320} aria-hidden="true" />
      </button>}
    </div>
    {mode === 'manual' && <div className="subject-edit"><span>{points.length} {t.count}</span>
      <button type="button" disabled={!points.length || busy} onClick={() => setPoints(prev => prev.slice(0, -1))}>{t.undo}</button></div>}
    {error && <p className="form-error" role="alert">{t.error}</p>}
    <button className="button subject-confirm" type="button" disabled={!ready || busy} onClick={confirm}>{t.confirm}</button>
  </main>;
}
