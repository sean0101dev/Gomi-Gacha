import React, { useEffect, useRef, useState } from 'react';
import { CapturePage } from './pages/CapturePage.jsx';
import { ResultsPage } from './pages/ResultsPage.jsx';
import { analyzeImage } from './api/analyze.js';

/** Base ward for the hackathon. Ward switching later = make this state. */
export const DEFAULT_WARD = { id: 'nakano', name: { en: 'Nakano City', ja: '中野区' } };

/**
 * Two "pages" without a router: no photo → Capture page, photo → Results page.
 * The phone's Back gesture returns to Capture (history entry pushed on submit).
 */
export function App() {
  const [photo, setPhoto] = useState(null);       // { blob, url, width, height, source }
  const [analysis, setAnalysis] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const photoUrl = useRef(null);

  function clearPhoto() {
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    photoUrl.current = null;
    setPhoto(null);
  }

  function submit(captured) {
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current);
    const url = URL.createObjectURL(captured.blob);
    photoUrl.current = url;
    setPhoto({ ...captured, url });
    window.history.pushState({ page: 'results' }, '');
    window.scrollTo?.(0, 0);
  }

  function back() {
    if (window.history.state?.page === 'results') window.history.back();
    else clearPhoto();
  }

  useEffect(() => {
    const onPop = event => { if (event.state?.page !== 'results') clearPhoto(); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Run analysis whenever a new photo arrives (or Retry is pressed); ignore stale responses.
  useEffect(() => {
    if (!photo) return undefined;
    const controller = new AbortController();
    setAnalysis({ status: 'loading' });
    analyzeImage(photo.blob, { wardId: DEFAULT_WARD.id, signal: controller.signal, forceMock: photo.source === 'sample' })
      .then(data => { if (!controller.signal.aborted) setAnalysis({ status: 'ready', data }); })
      .catch(error => { if (!controller.signal.aborted) setAnalysis({ status: 'error', error }); });
    return () => controller.abort();
  }, [photo, attempt]);

  return photo
    ? <ResultsPage photo={photo} analysis={analysis} ward={DEFAULT_WARD} onBack={back} onRetry={() => setAttempt(n => n + 1)} />
    : <CapturePage ward={DEFAULT_WARD} onSubmit={submit} />;
}
