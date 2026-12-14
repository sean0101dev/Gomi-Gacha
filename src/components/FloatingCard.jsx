import React, { useLayoutEffect, useRef } from 'react';
import { CARD_HEIGHT, CARD_WIDTH } from '../images/renderCard.js';
import './floatingCard.css';

export function FloatingCard({ card, alt }) {
  const stage = useRef(null);
  const frame = useRef(null);
  const mount = useRef(null);
  const gesture = useRef(null);
  const animation = useRef(0);
  const pending = useRef(null);

  useLayoutEffect(() => {
    const element = stage.current;
    let active = true;
    delete element.dataset.ready;
    mount.current.replaceChildren(card.mount);
    const images = Array.from(element.querySelectorAll('img'));
    Promise.all(images.map(image => image.decode ? image.decode() : new Promise((resolve, reject) => {
      if (image.complete) return image.naturalWidth ? resolve() : reject(new Error('Image failed'));
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', reject, { once: true });
    }))).then(() => {
      if (active && images.every(image => image.naturalWidth)) element.dataset.ready = 'true';
    }).catch(() => {});
    return () => {
      active = false;
      cancelAnimationFrame(animation.current);
      animation.current = 0;
      pending.current = null;
      gesture.current = null;
      delete element.firstElementChild.dataset.tilt;
      delete element.firstElementChild.dataset.engaged;
    };
  }, [card.mount, card.objectUrl, card.url]);

  function apply() {
    animation.current = 0;
    const value = pending.current;
    if (!value || !frame.current) return;
    const rect = stage.current.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, 2 * (value.x - rect.left) / rect.width - 1));
    const y = Math.max(-1, Math.min(1, 2 * (value.y - rect.top) / rect.height - 1));
    const style = frame.current.style;
    style.setProperty('--turn-x', `${(x * 22).toFixed(2)}deg`);
    style.setProperty('--turn-y', `${(-y * 15).toFixed(2)}deg`);
    style.setProperty('--drift-x', `${(x * 18).toFixed(2)}px`);
    style.setProperty('--drift-y', `${(y * 13).toFixed(2)}px`);
    style.setProperty('--glint-x', `${(50 + x * 42).toFixed(1)}%`);
    style.setProperty('--glint-y', `${(50 + y * 42).toFixed(1)}%`);
    frame.current.dataset.engaged = 'true';
    frame.current.dataset.tilt = 'on';
  }

  function down(event) {
    if (!event.isPrimary || event.button !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false };
  }

  function move(event) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    if (!start.moving && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 3) return;
    if (!start.moving && Math.abs(event.clientY - start.y) > Math.abs(event.clientX - start.x)) {
      gesture.current = null;
      return;
    }
    start.moving = true;
    pending.current = { x: event.clientX, y: event.clientY };
    if (!animation.current) animation.current = requestAnimationFrame(apply);
  }

  function reset(event) {
    if (!gesture.current || gesture.current.id !== event.pointerId) return;
    gesture.current = null;
    pending.current = null;
    cancelAnimationFrame(animation.current);
    animation.current = 0;
    delete frame.current.dataset.tilt;
  }

  const { x, y, width, height } = card.bounds;
  return <div className="floating-stage" ref={stage} onPointerDown={down} onPointerMove={move}
    onLostPointerCapture={reset} onPointerUp={reset} onPointerCancel={reset}>
    <div className="floating-print" ref={frame}>
      <img className="floating-print__still" src={card.url} alt={alt} draggable="false" />
      <div className="floating-print__layers" aria-hidden="true">
        <div className="floating-print__board" ref={mount} />
        <img className="floating-print__object" src={card.objectUrl} alt="" draggable="false"
          style={{ left: `${x / CARD_WIDTH * 100}%`, top: `${y / CARD_HEIGHT * 100}%`,
            width: `${width / CARD_WIDTH * 100}%`, height: `${height / CARD_HEIGHT * 100}%` }} />
        <div className="floating-print__glint" />
      </div>
    </div>
  </div>;
}
