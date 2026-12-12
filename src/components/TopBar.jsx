import React from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { SUPPORTED_LANGS } from '../i18n/strings.js';

/** EN | 日本語 segmented toggle. Both labels are always shown in their own language. */
export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();
  return <div className="lang-toggle" role="group" aria-label={t('language.group')}>
    {SUPPORTED_LANGS.map(code => <button key={code} type="button" lang={code}
      aria-pressed={lang === code} onClick={() => setLang(code)}>
      {t(`language.${code}`)}
    </button>)}
  </div>;
}

/** Sticky header: optional back button on the left, app name, language toggle on the right. */
export function TopBar({ onBack, backLabel }) {
  const { t } = useLanguage();
  return <div className="top-bar">
    <div className="top-bar__start">
      {onBack && <button type="button" className="icon-button" onClick={onBack} aria-label={backLabel}>
        <span className="icon icon--back" aria-hidden="true" />
      </button>}
      <span className="wordmark">{t('appName')}</span>
    </div>
    <LanguageToggle />
  </div>;
}
