import React from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { SUPPORTED_LANGS } from '../i18n/strings.js';

/** EN | 日本語 segmented toggle. Both labels are always shown in their own language. */
export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();
  return <div className="lang-toggle" data-lang={lang} role="group" aria-label={t('language.group')}>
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
    {onBack
      ? <button type="button" className="top-bar__back" onClick={onBack}>
          <span className="top-bar__back-icon" aria-hidden="true" />{backLabel}
        </button>
      : <span className="top-bar__brand"><span className="top-bar__logo" aria-hidden="true" />{t('appName')}</span>}
    <LanguageToggle />
  </div>;
}
