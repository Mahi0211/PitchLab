import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { PlayerCatalogProvider } from './context/PlayerCatalogContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PlayerCatalogProvider>
        <App />
      </PlayerCatalogProvider>
    </BrowserRouter>
  </StrictMode>
);
