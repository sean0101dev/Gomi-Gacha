import React, { forwardRef } from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { categoryMeta } from '../i18n/categories.js';
import { notes as noteDictionary } from '../i18n/notes.js';
import { WEEK, pick } from '../i18n/strings.js';
import { CONFIDENCE_THRESHOLD } from '../api/contract.js';
import { itemLabel } from './itemLabel.js';

const percent = value => `${Math.round(value * 100)}%`;

function ConfidenceMeter({ value, low }) {
  return <div className={`meter${low ? ' meter--low' : ''}`}>
    <span className="meter__track"><span className="meter__fill" style={{ width: percent(value) }} /></span>
    <span className="meter__value">{percent(value)}</span>
  </div>;
}

function WeekStrip({ days, color }) {
  const { t } = useLanguage();
  return <ol className="week">
    {WEEK.map(day => {
      const on = days.includes(day);
      return <li key={day} className={on ? 'is-on' : undefined} style={on ? { background: color } : undefined}
        aria-hidden={on ? undefined : 'true'}>{t(`days.${day}`)}</li>;
    })}
  </ol>;
}

/** One expandable row in the results list. */
export const ItemCard = forwardRef(function ItemCard({ item, index, open, onToggle }, ref) {
  const { lang, t } = useLanguage();
  const meta = categoryMeta(item.category);
  const sortingLabel = item.sortingCategory ?? pick(meta.name, lang);
  const conditional = item.status === 'conditional';
  const low = item.confidence < CONFIDENCE_THRESHOLD;
  const bodyId = `item-${item.id}-details`;
  const tips = [
    ...item.noteKeys.map(key => noteDictionary[key]).filter(Boolean),
    ...item.notes,
  ].map(note => pick(note, lang)).filter(Boolean);
  const days = item.rule?.collectionDays ?? [];

  return <li ref={ref} className={`item-card${open ? ' is-open' : ''}`} style={{ '--cat': meta.color }}>
    <h3 className="item-card__heading">
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span className="item-card__num" aria-hidden="true">{index + 1}</span>
        <span className="item-card__title">
          <strong>{itemLabel(item, lang)}</strong>{' '}
          <span className="chip">{sortingLabel}</span>
        </span>
        {low && <span className="badge-warn">{t('item.lowConfidence')}</span>}
        <span className="item-card__chevron" aria-hidden="true" />
      </button>
    </h3>
    <div id={bodyId} className="item-card__disclosure" aria-hidden={!open} inert={!open ? true : undefined}>
    <div className="item-card__body">
      <dl className="facts">
        <div><dt>{t('item.sortAs')}</dt><dd><strong>{sortingLabel}</strong>{!item.sortingCategory && <span>{pick(meta.how, lang)}</span>}</dd></div>
        <div><dt>{t('item.confidence')}</dt><dd><ConfidenceMeter value={item.confidence} low={low} /></dd></div>
      </dl>

      {(low || conditional) && item.alternatives.length > 0 && <section className="alternatives">
        <p className="alternatives__hint">{t(conditional ? 'item.conditionalHint' : 'item.lowConfidenceHint')}</p>
        <h4>{t(conditional ? 'item.sortingOptions' : 'item.alternatives')}</h4>
        <ul>
          {item.alternatives.map(alt => {
            const altMeta = categoryMeta(alt.category);
            const altSortingLabel = alt.sortingCategory ?? pick(altMeta.name, lang);
            return <li key={alt.condition || alt.category} style={{ '--cat': altMeta.color }}>
              <span className="alternatives__name">{conditional ? alt.condition : altSortingLabel}</span>
              <span className="alternatives__pct">{conditional ? altSortingLabel : percent(alt.confidence)}</span>
              {!conditional && <span className="alternatives__how">{pick(altMeta.how, lang)}</span>}
            </li>;
          })}
        </ul>
      </section>}

      {tips.length > 0 && <section className="tips">
        <h4>{t('item.tips')}</h4>
        <ul>{tips.map(tip => <li key={tip}>{tip}</li>)}</ul>
      </section>}

      <section className="schedule">
        <h4>{t('item.collection')}</h4>
        {days.length > 0 ? <>
          <WeekStrip days={days} color={meta.color} />
          {item.rule.schedule && <p>{pick(item.rule.schedule, lang)}</p>}
          {item.rule.putOutBy && <p>{t('item.putOutBy', { time: item.rule.putOutBy })}</p>}
        </> : <p>{t('item.noSchedule')}</p>}
      </section>
    </div>
    </div>
  </li>;
});
