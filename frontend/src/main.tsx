import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from '@/api/client';
import { App } from '@/App';
import '@/styles.css';

api.warmUp();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
