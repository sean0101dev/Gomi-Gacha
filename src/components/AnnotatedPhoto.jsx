import React from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { categoryMeta } from '../i18n/categories.js';
import { itemLabel } from './itemLabel.js';

/**
 * The photo with a box + numbered tag per detected item.
 * Boxes use % of the image (bbox is normalized 0–1), and the frame keeps the
 * photo's aspect ratio, so boxes stay aligned at any screen width.
 */
export function AnnotatedPhoto({ src, width, height, items = [], activeId, onSelect, loading }) {
  const { lang, t } = useLanguage();
  const ratio = width && height ? width / height : 1;
  return <figure className={`annotated-photo${loading ? ' is-loading' : ''}`}
    style={{ aspectRatio: `${ratio}`, width: `min(100%, calc(58vh * ${ratio}))` }}>
    <img src={src} alt={t('results.photoAlt')} />
    {items.map((item, index) => {
      if (!item.bbox) return null;
      const { x, y, width: w, height: h } = item.bbox;
      const label = itemLabel(item, lang);
      const classes = ['box',
        item.id === activeId && 'is-active',
        y < 0.09 && 'box--tag-inside',
        x + w > 0.75 && 'box--tag-right'].filter(Boolean).join(' ');
      return <button key={item.id} type="button" className={classes}
        style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`,
          '--cat': categoryMeta(item.category).color }}
        aria-label={`${index + 1}. ${label}`} aria-pressed={item.id === activeId}
        onClick={() => onSelect?.(item.id)}>
        <span className="box__tag" aria-hidden="true"><b>{index + 1}</b>{label}</span>
      </button>;
    })}
    {loading && <div className="annotated-photo__scan" aria-hidden="true"><span /></div>}
  </figure>;
}
