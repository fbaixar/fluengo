import { Update } from './offline/Update.tsx';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import { applyTheme } from './ui/preferences.ts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/motion.css';
import './styles/app.css';
import './styles/transitions.css';

applyTheme();
try {
  const legacy = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key?.startsWith('fluengo.course.v1.')) legacy.push(key);
  }
  legacy.forEach((key) => localStorage.removeItem(key));
} catch {
  // Sem armazenamento, não há cache antigo para limpar.
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Update />
      <App />
    </BrowserRouter>
  </StrictMode>,
);
