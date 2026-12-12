import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/700.css';
import '@fontsource/permanent-marker/400.css';
import '@fontsource/patrick-hand/400.css';
import './styles/base.css';
import './styles/note.css';
import './styles/app.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
