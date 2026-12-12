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
  const [openId, setOpenId] = useState(null);
  const cards = useRef({});

  // Open the first item when results arrive.
  useEffect(() => { setOpenId(items[0]?.id ?? null); }, [analysis]); // eslint-disable-line react-hooks/exhaustive-deps

  function selectFromPhoto(id) {
    setOpenId(id);
    requestAnimationFrame(() => cards.current[id]?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }));
  }

  const wardName = pick(analysis.data?.ward?.name ?? ward.name, lang);

  return <main className="page results-page">
    <TopBar onBack={onBack} backLabel={t('results.back')} />
    <header className="page-header page-header--compact">
      <p className="eyebrow eyebrow--leaf">{t('results.wardLabel', { ward: wardName })}</p>
      <h1>{t('results.title')}</h1>
    </header>

    <AnnotatedPhoto src={photo.url} width={photo.width} height={photo.height} items={items}
      activeId={openId} onSelect={selectFromPhoto} loading={analysis.status === 'loading'} />

    <div role="status" aria-live="polite" className="results-status">
      {analysis.status === 'loading' && <>
        <p className="results-status__title">{t('results.analyzing')}</p>
        <p>{t('results.analyzingHint')}</p>
      </>}
      {analysis.status === 'ready' && items.length > 0 && <>
        <p className="results-status__title">{items.length === 1 ? t('results.foundOne') : t('results.foundOther', { count: items.length })}</p>
        <p>{t('results.tapHint')}</p>
      </>}
    </div>

    {analysis.status === 'loading' && <ul className="item-list" aria-hidden="true">
      {[0, 1, 2].map(n => <li key={n} className="item-card item-card--skeleton" />)}
    </ul>}

    {analysis.status === 'error' && <div className="empty-state empty-state--error" role="alert">
      <p className="empty-state__title">{t('results.error')}</p>
      <p>{t('results.errorHint')}</p>
      <button type="button" className="button" onClick={onRetry}>{t('results.retry')}</button>
    </div>}

    {analysis.status === 'ready' && items.length === 0 && <div className="empty-state">
      <p className="empty-state__title">{t('results.none')}</p>
      <p>{t('results.noneHint')}</p>
    </div>}

    {items.length > 0 && <>
      {analysis.data.isMock && <p className="notice">{t('results.mockNotice')}</p>}
      <ul className="item-list">
        {items.map((item, index) => <ItemCard key={item.id} item={item} index={index}
          ref={node => { cards.current[item.id] = node; }}
          open={openId === item.id} onToggle={() => setOpenId(openId === item.id ? null : item.id)} />)}
      </ul>
      <p className="footnote">{t('results.scheduleDisclaimer')}</p>
    </>}

    {analysis.status !== 'loading' && <button type="button" className="button button--soft" onClick={onBack}>
      <span>{t('results.newPhoto')}</span><span className="icon icon--arrow" aria-hidden="true" />
    </button>}
  </main>;
}
