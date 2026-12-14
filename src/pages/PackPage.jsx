import React, { useEffect, useRef, useState } from 'react';
import './pack.css';

// A single dry paper snap, synthesized on the opening gesture.
function paperSnap() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  let context;
  try {
    context = new Audio();
    const duration = .085;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      samples[i] = (Math.random() * 2 - 1) * Math.exp(-6 * t) * (.025 + .09 * Math.sin(t * 18) ** 8);
    }
    const paper = context.createBufferSource();
    paper.buffer = buffer;
    paper.connect(context.destination);
    paper.onended = () => context.close().catch(() => {});
    context.resume().then(() => paper.start()).catch(() => context.close().catch(() => {}));
  } catch {
    context?.close().catch(() => {});
  }
}

export function PackPage({ language, onReveal }) {
  const ja = language === 'ja';
  const [phase, setPhase] = useState('sealed');
  const [progress, setProgress] = useState(0);
  const gesture = useRef(null);
  const reveal = useRef(onReveal);
  useEffect(() => { reveal.current = onReveal; }, [onReveal]);
  useEffect(() => {
    if (phase !== 'opening' && phase !== 'turning') return;
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => {
      if (phase === 'opening') setPhase('back');
      else reveal.current();
    }, quiet ? 10 : phase === 'opening' ? 720 : 300);
    return () => clearTimeout(timer);
  }, [phase]);

  const open = () => {
    if (phase !== 'sealed') return;
    setPhase('opening');
    navigator.vibrate?.(12);
    paperSnap();
  };
  const advance = phase === 'back' ? () => setPhase('turning') : open;
  const busy = phase === 'opening' || phase === 'turning';
  const back = phase === 'back' || phase === 'turning';
  const label = back ? (ja ? 'カードをめくる' : 'Turn card over') : (ja ? 'パックを開ける' : 'Open pack');

  function distance(event) {
    return Math.min(1, Math.abs(event.clientX - gesture.current.x) / (event.currentTarget.clientWidth * .75));
  }
  function release(event) {
    if (gesture.current?.id !== event.pointerId) return;
    const amount = distance(event);
    gesture.current = null;
    setProgress(0);
    if (amount >= .56 || amount < .035) open();
  }
  return (
    <main className="gg-pack" data-phase={phase} style={{ '--pull': progress }}>
      <h1>{back ? (ja ? 'そっと、めくって。' : 'A little keepsake.') : (ja ? '封を切って。' : 'Break the seal.')}</h1>
      <p aria-live="polite">{back ? (ja ? 'カードをめくって、お披露目。' : 'Turn it over to meet your keepsake.') : (ja ? '上の帯を引くか、タップして開封。' : 'Pull the top strip sideways, or tap to open.')}</p>
      <div className="gg-pack-stage">
        <div className="gg-card-reverse" aria-hidden="true"><span>G</span><i>Gomi Gacha</i></div>
        <div className="gg-envelope" aria-hidden="true">
          <span className="gg-imprint">Gomi Gacha</span>
          <div className="gg-postmark"><i>G</i></div>
          <strong>Keepsake<br/>Post</strong>
          <small>{ja ? '思い出の標本便' : 'One object, enclosed'}</small>
        </div>
        {phase === 'sealed' || phase === 'opening' ? (
          <button type="button" className="gg-tear-strip" aria-label={ja ? '開封帯を引く' : 'Pull tear strip'} disabled={busy}
            onPointerDown={e => {
              if (!e.isPrimary || e.button !== 0) return;
              gesture.current = { id: e.pointerId, x: e.clientX };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e => { if (gesture.current?.id === e.pointerId) setProgress(distance(e)); }}
            onPointerUp={release}
            onPointerCancel={() => { gesture.current = null; setProgress(0); }}
            onClick={e => { if (e.detail === 0) open(); }}>
            <span>←</span> {ja ? '開封口' : 'PULL HERE'} <span>→</span>
          </button>
        ) : null}
        {phase === 'back' && <button className="gg-turn-area" type="button" onClick={advance} aria-label={ja ? '裏面をタップ' : 'Flip card back'} />}
      </div>
      <button className="gg-pack-action" type="button" disabled={busy} onClick={advance}>{label}</button>
    </main>
  );
}
export default PackPage;
