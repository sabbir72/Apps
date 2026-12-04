import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Prevent third-party browser extension injection errors from surfacing as app crashes
if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (event) => {
      const src = event.filename || '';
      if (src.startsWith('chrome-extension://') || src.startsWith('moz-extension://')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
}

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
