import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from '../components/TopBar.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { renderCard } from '../images/renderCard.js';
import { FloatingCard } from '../components/FloatingCard.jsx';
import { saveCard } from '../storage/cards.js';
import './card.css';

const FILE_NAME = 'gomi-gacha-card.png';

export function CardPage({
  item, draftName, onNameChange, savedName, onCollected, onBack, onAdjust, onAlbum,
}) {
  const { lang, t } = useLanguage();
  const name = draftName ?? item.name ?? '';
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const savePending = useRef(false);
  const [source, setSource] = useState(null);
  const [imageError, setImageError] = useState(false);
  const [card, setCard] = useState(null);
  const [failedTitle, setFailedTitle] = useState(null);
  const [shareError, setShareError] = useState(false);
  const objectBlob = item.subject;
  const title = name.trim() || t('card.defaultName');
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(item.capturedAt));
  const brand = t('appName');

  useEffect(() => {
    const url = URL.createObjectURL(objectBlob);
    const image = new Image();
    setImageError(false);
    image.onload = () => setSource({ image, url, blob: objectBlob });
    image.onerror = () => setImageError(true);
    image.src = url;
    return () => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [objectBlob]);

  useEffect(() => {
    if (source?.blob !== objectBlob) return;
    let active = true;
    async function updateCard() {
      try {
        const { blob, mount, bounds } = await renderCard(source.image, { title, date, brand });
        if (!active) return;
        setFailedTitle(null);
        setCard({ title, date, brand, source, mount, bounds, objectUrl: source.url,
          url: URL.createObjectURL(blob), file: new File([blob], FILE_NAME, { type: blob.type }) });
      } catch {
        if (active) setFailedTitle(title);
      }
    }

    const timer = window.setTimeout(updateCard, name ? 100 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [source, objectBlob, title, date, brand, name]);

  useEffect(() => () => {
    if (card) URL.revokeObjectURL(card.url);
  }, [card]);

  const ready = card?.title === title && card.date === date && card.brand === brand &&
    card.source.blob === objectBlob;
  const canShare = ready && typeof navigator.share === 'function' && navigator.canShare?.({ files: [card.file] });

  async function collect() {
    if (!ready || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      await saveCard({ ...item, name: title, preview: card.file, savedAt: Date.now() });
      onCollected(title);
    } catch {
      setSaveError(true);
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  async function share() {
    setShareError(false);
    try {
      await navigator.share({ files: [card.file] });
    } catch (error) {
      if (error.name !== 'AbortError') setShareError(true);
    }
  }

  return <main className="page card-page" data-method={item.method}
    data-separator={item.engine} data-source-bounds={item.bounds?.join(',')}>
    <TopBar onBack={onBack} backLabel={t(onAdjust ? 'card.back' : 'album.title')} />
    <header className="page-header">
      <h1>{t('card.title')}</h1>
    </header>
    <div className="card-preview floating-preview" aria-busy={!ready && !imageError && failedTitle !== title}>
      {card && <FloatingCard card={card} alt={t('card.preview', { name: card.title })} />}
      {!card && !imageError && failedTitle !== title && <p role="status">{t('card.preparing')}</p>}
    </div>
    {card && <p className="card-tilt-hint">{t('card.tilt')}</p>}
    {onAdjust && (item.engine?.includes('+axis') || item.engine === 'color-prior') &&
      <p className="card-check">{lang === 'ja' ? '輪郭と背景を確認してください。タップまたは手動で修正できます。' :
        'Check the edges for background. Tap or trace to fix the cutout.'}</p>}
    {onAdjust && <button className="album-link" type="button" disabled={saving} onClick={onAdjust}>{t('card.adjust')}</button>}
    {onAdjust && <label className="card-name">
      {t('card.name')}
      <input type="text" value={name} placeholder={t('card.defaultName')} maxLength={28}
        onChange={event => { onNameChange(event.target.value); setShareError(false); }} />
    </label>}
    {(imageError || failedTitle === title) && <p className="form-error" role="alert">{t('card.error')}</p>}
    {onAdjust && <div className="card-collect">
      <button className="button" type="button" disabled={!ready || saving || savedName === title}
        onClick={collect}>{t(savedName === title ? 'card.collected' : 'card.collect')}</button>
      {saveError && <p className="form-error" role="alert">{t('card.collectError')}</p>}
      <button className="button button--secondary" type="button" disabled={saving} onClick={onAlbum}>{t('album.title')}</button>
    </div>}
    <div className="card-actions">
      {ready
        ? <a className="button button--secondary" href={card.url} download={FILE_NAME}>{t('card.save')}</a>
        : <button className="button" disabled>{t('card.save')}</button>}
      {canShare && <button className="button button--secondary" type="button" onClick={share}>{t('card.share')}</button>}
    </div>
    {shareError && <p className="form-error" role="alert">{t('card.shareError')}</p>}
  </main>;
}
