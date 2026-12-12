import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LanguageProvider } from '../src/i18n/LanguageContext.jsx';
import { LanguageToggle } from '../src/components/TopBar.jsx';
import { ResultsPage } from '../src/pages/ResultsPage.jsx';
import { mockResponse } from '../src/api/mockResponse.js';
import { normalizeResponse } from '../src/api/contract.js';
import { mapAnalyzeResponse } from '../src/api/analyze.js';

const ward = { id: 'nakano', name: { en: 'Nakano City', ja: '中野区' } };
const photo = { url: 'blob:x', width: 600, height: 600 };

function renderResults(analysis, lang = 'en') {
  return render(<LanguageProvider initial={lang}>
    <ResultsPage photo={photo} analysis={analysis} ward={ward} onBack={() => {}} onRetry={() => {}} />
  </LanguageProvider>);
}
afterEach(cleanup);

describe('results page', () => {
  const ready = { status: 'ready', data: normalizeResponse(mockResponse) };

  it('draws a box per item and opens the first card', () => {
    renderResults(ready);
    expect(screen.getByText('4 items found')).toBeTruthy();
    const box = screen.getByRole('button', { name: '1. PET bottle' });
    expect(box.style.left).toBe('8%');
    expect(box.style.width).toBe('22%');
    expect(screen.getByRole('button', { name: /PET bottle PET bottles/ }).getAttribute('aria-expanded')).toBe('true');
  });

  it('displays the API sorting label and preparation for an identified laptop', () => {
    const data = normalizeResponse(mapAnalyzeResponse({ items: [{
      id: 'item-1',
      name: 'Laptop',
      status: 'identified',
      sorting_category: 'Computers (separate recycling)',
      preparation: ['Contact the manufacturer for collection.'],
      identification_confidence: 0.92,
    }] }));

    renderResults({ status: 'ready', data });
    expect(screen.getByRole('button', { name: /Laptop Computers \(separate recycling\)/ })).toBeTruthy();
    expect(screen.getByText('Contact the manufacturer for collection.')).toBeTruthy();
    expect(screen.queryByText('Unknown')).toBeNull();
  });

  it('tapping a box opens its card; low confidence shows alternatives', () => {
    renderResults(ready);
    fireEvent.click(screen.getByRole('button', { name: '4. Pizza box' }));
    const header = screen.getByRole('button', { name: /Pizza box.*Not sure/ });
    expect(header.getAttribute('aria-expanded')).toBe('true');
    const details = document.getElementById(header.getAttribute('aria-controls'));
    expect(within(details).getByText('It might also be')).toBeTruthy();
    expect(within(details).getByText('41%')).toBeTruthy();
    fireEvent.click(header);
    expect(header.getAttribute('aria-expanded')).toBe('false');
  });

  it('hides alternatives when confident', () => {
    renderResults(ready);
    const details = document.getElementById('item-item-1-details');
    expect(within(details).queryByText('It might also be')).toBeNull();
    expect(within(details).getByText(/cap and label are plastic/)).toBeTruthy();
  });

  it('switches to Japanese without new data', () => {
    render(<LanguageProvider initial="en">
      <LanguageToggle />
      <ResultsPage photo={photo} analysis={ready} ward={ward} onBack={() => {}} onRetry={() => {}} />
    </LanguageProvider>);
    fireEvent.click(screen.getAllByRole('button', { name: '日本語' })[0]);
    expect(screen.getByText('4件見つかりました')).toBeTruthy();
    expect(screen.getByRole('button', { name: '1. ペットボトル' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('ja');
  });

  it('shows loading, empty and error states', () => {
    const { rerender } = renderResults({ status: 'loading' });
    expect(screen.getByText('Looking for trash…')).toBeTruthy();
    const page = a => <LanguageProvider initial="en"><ResultsPage photo={photo} analysis={a} ward={ward} onBack={() => {}} onRetry={() => {}} /></LanguageProvider>;
    rerender(page({ status: 'ready', data: normalizeResponse({ items: [] }) }));
    expect(screen.getByText('No items found')).toBeTruthy();
    rerender(page({ status: 'error', error: new Error('x') }));
    expect(screen.getByRole('alert').textContent).toMatch(/Something went wrong/);
  });
});
