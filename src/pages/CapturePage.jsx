import React, { useState } from 'react';
import { CameraCapture } from '../camera/CameraCapture.jsx';
import { TopBar } from '../components/TopBar.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { pick } from '../i18n/strings.js';
import { prepareImageFile } from '../api/prepareImage.js';
import sampleUrl from '../assets/sample-trash.svg';

/**
 * Page 1. Camera (after Take photo → Scan), file picker or sample calls onSubmit({ blob, width, height, source }),
 * which moves the app to the results page and starts analysis.
 */
export function CapturePage({ ward, onSubmit }) {
  const { lang, t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onSubmit(await prepareImageFile(file));
    } catch {
      setError(t('capture.uploadError'));
      setBusy(false);
    }
  }

  async function useSample() {
    const blob = await (await fetch(sampleUrl)).blob();
    onSubmit({ blob, width: 600, height: 600, source: 'sample' });
  }

  return <main className="page capture-page">
    <TopBar />
    <header className="page-header">
      <p className="eyebrow eyebrow--leaf">{t('capture.eyebrow', { ward: pick(ward.name, lang) })}</p>
      <h1>{t('capture.title')}</h1>
      <p className="lead">{t('capture.lead')}</p>
    </header>

    {/* Taking a photo only shows a preview; nothing is sent until the user taps Scan. */}
    <CameraCapture hideResults idleHint={t('capture.cameraHint')} onScan={captured => onSubmit({ ...captured, source: 'camera' })}
      labels={{ takePhoto: t('camera.takePhoto'), takingPhoto: t('camera.takingPhoto'),
        retake: t('camera.retake'), scan: t('camera.scan'), reviewStatus: t('camera.reviewStatus'),
        liveBadge: t('camera.liveBadge'), capturedBadge: t('camera.capturedBadge') }} />

    <div className="divider"><span>{t('capture.divider')}</span></div>

    <label className={`upload-button${busy ? ' is-busy' : ''}`}>
      <input type="file" accept="image/*" className="visually-hidden" onChange={handleFile} disabled={busy} />
      <span className="upload-button__icon" aria-hidden="true" />
      <span className="upload-button__text">
        <strong>{busy ? t('capture.preparing') : t('capture.upload')}</strong>
        <span>{t('capture.uploadHint')}</span>
      </span>
      <span className="icon icon--arrow" aria-hidden="true" />
    </label>
    {error && <p className="form-error" role="alert">{error}</p>}

    <button type="button" className="link-button" onClick={useSample}>{t('capture.sample')} <span aria-hidden="true">→</span></button>
  </main>;
}
