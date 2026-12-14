import React, { useEffect, useRef, useState } from 'react';
import { CameraCapture } from '../camera/CameraCapture.jsx';
import { TopBar } from '../components/TopBar.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { strings } from '../i18n/strings.js';
import { prepareImageFile } from '../images/prepareImage.js';

export function CapturePage({ onSubmit, onAlbum }) {
  const { lang, t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef(0);

  useEffect(() => () => { request.current += 1; }, []);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const current = ++request.current;
    setBusy(true);
    setError(false);
    try {
      const image = await prepareImageFile(file);
      if (request.current === current) onSubmit(image);
    } catch {
      if (request.current !== current) return;
      setError(true);
      setBusy(false);
    }
  }

  return <main className="page capture-page">
    <TopBar />
    <button type="button" className="album-link" onClick={onAlbum}>{t('album.title')}</button>
    <header className="page-header">
      <h1>{t('capture.title')}</h1>
      <p className="lead">{t('capture.lead')}</p>
    </header>
    <CameraCapture labels={strings[lang].camera} onCapture={photo => { request.current += 1; onSubmit(photo); }} />

    <div className="divider">{t('capture.divider')}</div>
    <label className="upload-button">
      <input type="file" accept="image/*" className="visually-hidden" onChange={handleFile} />
      <span className="upload-button__icon" aria-hidden="true" />
      <span>{t(busy ? 'capture.preparing' : 'capture.upload')}</span>
      <span className="icon icon--arrow" aria-hidden="true" />
    </label>
    {error && <p className="form-error" role="alert">{t('capture.uploadError')}</p>}
  </main>;
}
