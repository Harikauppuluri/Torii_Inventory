import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { publicApi } from './services/api';

if (typeof window !== 'undefined' && window.location.pathname === '/') {
  publicApi.getDashboard().catch(() => {});
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
