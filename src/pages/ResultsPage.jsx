import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from '../components/TopBar.jsx';
import { AnnotatedPhoto } from '../components/AnnotatedPhoto.jsx';
import { ItemCard } from '../components/ItemCard.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { pick } from '../i18n/strings.js';

/**
 * Page 2.
 * analysis: { status: 'loading' } | { status: 'ready', data } | { status: 'error', error }
 */
export function ResultsPage({ photo, analysis, ward, onBack, onRetry }) {
  const { lang, t } = useLanguage();
  const items = analysis.status === 'ready' ? analysis.data.items : [];
  const [selection, setSelection] = useState({ id: null, fromPhoto: false });
  const cards = useRef(new Map());
  const openId = selection.id;
  const firstId = items[0]?.id ?? null;

  // Open the first item when results arrive.
  useEffect(() => { setSelection({ id: firstId, fromPhoto: false }); }, [firstId]);

  // A photo marker is a shortcut to a card. Settle both cards before locating
  // the destination so its heading stays below the sticky bar.
  useEffect(() => {
    if (!selection.fromPhoto) return;
    const heading = cards.current.get(selection.id)?.querySelector('.item-card__heading button');
    heading?.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    heading?.scrollIntoView?.({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'start' });
  }, [selection]);

  const wardName = pick(analysis.data?.ward?.name ?? ward.name, lang);

  return <main className="page results-page">
    <TopBar onBack={onBack} backLabel={t('results.back')} />
    <header className="page-header page-header--compact">
      <p className="eyebrow eyebrow--leaf">{t('results.wardLabel', { ward: wardName })}</p>
      <h1>{t('results.title')}</h1>
    </header>

    <AnnotatedPhoto src={photo.url} width={photo.width} height={photo.height} items={items}
      activeId={openId} onSelect={id => setSelection({ id, fromPhoto: true })} loading={analysis.status === 'loading'} />

    <div role="status" className={`results-status${analysis.status === 'loading' ? ' is-loading' : ''}`}>
      <div className="results-status__content" key={analysis.status}>
        {analysis.status === 'loading' && <>
          <p className="results-status__title">{t('results.analyzing')}</p>
          <p>{t('results.analyzingHint')}</p>
        </>}
        {analysis.status === 'ready' && items.length > 0 && <>
          <p className="results-status__title">{items.length === 1 ? t('results.foundOne') : t('results.foundOther', { count: items.length })}</p>
          <p>{t('results.tapHint')}</p>
        </>}
      </div>
    </div>

    {analysis.status === 'loading' && <ul className="item-list" aria-hidden="true">
      {[0, 1, 2].map(n => <li key={n} className="item-card item-card--skeleton" />)}
    </ul>}

    {analysis.status === 'error' && <div className="empty-state empty-state--error" role="alert">
      <p className="empty-state__title">{t('results.error')}</p>
      <p>{t('results.errorHint')}</p>
      <button type="button" className="button" onClick={onRetry}>{t('results.retry')}</button>
    </div>}

    {analysis.status === 'ready' && items.length === 0 && <div className="empty-state" role="status">
      <p className="empty-state__title">{t('results.none')}</p>
      <p>{t('results.noneHint')}</p>
    </div>}

    {items.length > 0 && <>
      {analysis.data.isMock && <p className="notice">{t('results.mockNotice')}</p>}
      <ul className={`item-list${selection.fromPhoto ? ' is-locating' : ''}`}>
        {items.map((item, index) => <ItemCard key={item.id} item={item} index={index}
          ref={node => {
            if (node) cards.current.set(item.id, node);
            else cards.current.delete(item.id);
          }}
          open={openId === item.id} onToggle={() => setSelection({ id: openId === item.id ? null : item.id, fromPhoto: false })} />)}
      </ul>
      <p className="footnote">{t('results.scheduleDisclaimer')}</p>
    </>}

    {analysis.status !== 'loading' && <button type="button" className="button button--soft" onClick={onBack}>
      <span>{t('results.newPhoto')}</span><span className="icon icon--arrow" aria-hidden="true" />
    </button>}
  </main>;
}
