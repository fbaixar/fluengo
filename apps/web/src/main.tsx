import { Update } from './offline/Update.tsx';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { clearLegacyCaches, clearLegacyStorage } from './offline/cleanup.ts';
import { applyTheme } from './ui/preferences.ts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/motion.css';
import './styles/app.css';
import './styles/transitions.css';

applyTheme();
clearLegacyStorage();
void clearLegacyCaches();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Update />
      <App />
    </BrowserRouter>
  </StrictMode>,
);
