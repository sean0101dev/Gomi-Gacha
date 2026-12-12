import React from 'react';
import { createRoot } from 'react-dom/client';
import { CameraCapture } from './camera/CameraCapture.jsx';
import './page.css';

function App() {
  return <main className="app-shell">
    <header><p className="eyebrow">BINSENSE · NAKANO CITY</p><h1>Start with a photo.</h1>
      <p>Keep the items you want to sort in view, then tap Scan.</p></header>
    <CameraCapture />
  </main>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
