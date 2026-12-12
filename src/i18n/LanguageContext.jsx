import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { SUPPORTED_LANGS, translate } from './strings.js';

const STORAGE_KEY = 'gomi-gacha.lang';
const LanguageContext = createContext(null);

function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED_LANGS.includes(saved)) return saved;
  } catch { /* storage blocked: fall through */ }
  return navigator.language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export function LanguageProvider({ children, initial }) {
  const [lang, setLang] = useState(() => initial ?? initialLang());

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  }, [lang]);

  const value = useMemo(() => ({
    lang,
    setLang,
    t: (path, vars) => translate(lang, path, vars),
  }), [lang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** const { lang, setLang, t } = useLanguage(); */
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside <LanguageProvider>.');
  return context;
}
