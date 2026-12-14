import React, { useEffect, useState } from 'react';
import { TopBar } from '../components/TopBar.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { listCards } from '../storage/cards.js';
import './album.css';

function AlbumCard({ card, onOpen }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const imageUrl = URL.createObjectURL(card.preview);
    setUrl(imageUrl);
    return () => URL.revokeObjectURL(imageUrl);
  }, [card.preview]);

  return <li><button type="button" onClick={() => onOpen(card.id)} className="album-card">
    {url && <img src={url} alt="" loading="lazy" />}
    <span>{card.name}</span>
  </button></li>;
}

export function AlbumPage({ onBack, onOpen }) {
  const { t } = useLanguage();
  const [cards, setCards] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    listCards().then(cards => { if (active) setCards(cards); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  return <main className="page">
    <TopBar onBack={onBack} backLabel={t('album.capture')} />
    <header className="page-header"><h1>{t('album.title')}</h1></header>
    {error && <p role="alert">{t('album.error')}</p>}
    {!cards && !error && <p role="status">{t('album.loading')}</p>}
    {cards?.length === 0 && <p>{t('album.empty')}</p>}
    {cards?.length > 0 && <ul className="album-grid">
      {cards.map(card => <AlbumCard key={card.id} card={card} onOpen={onOpen} />)}
    </ul>}
    <button className="button button--secondary" type="button" onClick={onBack}>{t('album.capture')}</button>
  </main>;
}
