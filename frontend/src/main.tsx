import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { OverviewPreview } from './dev/OverviewPreview';
import './styles.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js');
  });
}

function Root() {
  if (import.meta.env.DEV && window.location.pathname === '/dev/overview') {
    return <OverviewPreview />;
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
