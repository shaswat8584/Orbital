import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App.jsx';
import { ThemeFilters } from './components/common/ThemeDecor.jsx';
import './styles/globals.css';
import './styles/themes.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeFilters />
    <App />
  </React.StrictMode>
);
