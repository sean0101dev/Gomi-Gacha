import React, { useEffect, useRef, useState } from 'react';
import { CapturePage } from './pages/CapturePage.jsx';
import { SelectSubject } from './pages/SelectSubject.jsx';
import { CardPage } from './pages/CardPage.jsx';
import { AlbumPage } from './pages/AlbumPage.jsx';
import { TopBar } from './components/TopBar.jsx';
import { useLanguage } from './i18n/LanguageContext.jsx';
import { getCard } from './storage/cards.js';

function SavedCard({ id, onBack }) {
  const { t } = useLanguage();
  const [card, setCard] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    getCard(id).then(card => {
      if (!active) return;
      if (card) setCard(card);
      else setError(true);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id]);
  if (card) return <CardPage item={card} onBack={onBack} />;
  return <main className="page">
    <TopBar onBack={onBack} backLabel={t('album.title')} />
    {error ? <p role="alert">{t('album.missing')}</p> : <p role="status">{t('album.loading')}</p>}
  </main>;
}

export function App() {
  const { t } = useLanguage();
  const [route, setRoute] = useState(() => window.location.hash.slice(1));
  const [draft, setDraft] = useState(null);
  const [subject, setSubject] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [collected, setCollected] = useState(null);
  const currentDraft = useRef(null);

  function clearDraft() {
    currentDraft.current = null;
    setDraft(null);
    setSubject(null);
    setDraftName('');
    setCollected(null);
  }

  useEffect(() => {
    const sync = () => {
      const next = window.location.hash.slice(1);
      if (!next) clearDraft();
      setRoute(next);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [route]);

  function navigate(next, replace = false) {
    if (!next) clearDraft();
    if (window.location.hash.slice(1) === next) return;
    const url = window.location.pathname + window.location.search + (next ? '#' + next : '');
    window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    setRoute(next);
  }

  useEffect(() => {
    if (!draft) return;
    let active = true;
    // Load the local separator when needed. Load and processing failures share the editor fallback.
    let bounds;
    let engine;
    import('./images/autoSegment.js').then(({ isolatePackaging }) => isolatePackaging(draft.blob, {
      onBounds: (crop, separator) => { bounds = crop; engine = separator; },
    }))
      .then(blob => { if (active && currentDraft.current === draft) setSubject(current => current || { blob, method: 'auto', bounds, engine }); })
      .catch(() => { if (active && currentDraft.current === draft) setSubject(current => current || { blob: null, method: 'auto' }); });
    return () => { active = false; };
  }, [draft]);

  function choosePhoto(photo) {
    const next = { ...photo, id: globalThis.crypto.randomUUID() };
    currentDraft.current = next;
    setDraft(next);
    setSubject(null);
    setDraftName('');
    setCollected(null);
    navigate('new');
  }

  if (route === 'album') return <AlbumPage onBack={() => navigate('')} onOpen={id => navigate('card/' + id)} />;
  if (route.startsWith('card/')) return <SavedCard key={route} id={route.slice(5)}
    onBack={() => navigate('album', true)} />;

  if (draft && (route === 'new' || route === 'adjust')) {
    if (route === 'adjust' || (subject && !subject.blob)) {
      return <SelectSubject photo={draft} automaticFailed={route === 'new'} onBack={() =>
        subject?.blob ? navigate('new', true) : navigate('', true)}
      onConfirm={(blob, method) => { setSubject({ blob, method }); navigate('new', true); }} />;
    }
    if (!subject) return <main className="page">
      <TopBar onBack={() => navigate('', true)} backLabel={t('card.back')} />
      <p role="status">{t('card.preparing')}</p>
      <button className="button button--secondary" type="button"
        onClick={() => navigate('adjust', true)}>{t('card.adjust')}</button>
    </main>;
    return <CardPage key={draft.id} item={{
      id: draft.id, capturedAt: draft.capturedAt, subject: subject.blob,
      method: subject.method, bounds: subject.bounds, engine: subject.engine
    }} draftName={draftName} onNameChange={setDraftName}
    savedName={collected?.subject === subject.blob ? collected.name : undefined}
    onCollected={name => {
      if (currentDraft.current === draft) setCollected({ subject: subject.blob, name });
    }}
    onBack={() => navigate('', true)} onAdjust={() => navigate('adjust', true)}
    onAlbum={() => navigate('album')} />;
  }

  return <CapturePage onSubmit={choosePhoto} onAlbum={() => navigate('album')} />;
}
