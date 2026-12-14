import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/components.css';
import './styles/app.css';
import './styles/dashboard.css';
import { App } from './App';
import { t } from './i18n/i18n';
import { ContextMenuHost } from './ui/ContextMenu';

document.title = t('app.name');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ContextMenuHost />
  </StrictMode>,
);
