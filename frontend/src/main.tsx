import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './i18n/index';
import './styles.css';
import App from './App';
import { AuthProvider } from './store/authStore';
import { applyThemePreference, getThemePreference } from './store/themePreference';

applyThemePreference(getThemePreference());

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <App />
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>
);
