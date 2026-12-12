import { normalizeResponse } from './contract.js';
import { mockEmptyResponse, mockResponse } from './mockResponse.js';

/**
 * App teammate: this is the ONE function to wire to the real backend.
 * - No VITE_API_BASE_URL set (default) → returns mock data after a short delay.
 * - Set VITE_API_BASE_URL=http://host:port in .env.local → POSTs the photo to {base}/analyze.
 * - Add ?mock=empty or ?mock=error to the page URL to preview those UI states.
 */
const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL ?? '';

export async function analyzeImage(blob, { wardId = 'nakano', signal, forceMock = false } = {}) {
  const scenario = new URLSearchParams(window.location.search).get('mock');
  if (forceMock || scenario || !API_BASE_URL) return mockAnalyze(scenario, signal);

  const body = new FormData();
  body.append('image', blob, 'scan.jpg');
  body.append('ward', wardId);
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/analyze`, { method: 'POST', body, signal });
  if (!response.ok) throw new Error(`Analyze failed: HTTP ${response.status}`);
  return normalizeResponse(await response.json());
}

function mockAnalyze(scenario, signal, delay = 900) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (scenario === 'error') reject(new Error('Mock analyze error'));
      else resolve(normalizeResponse(scenario === 'empty' ? mockEmptyResponse : mockResponse));
    }, delay);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });
}
