import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { ApiConfigProvider } from './context/ApiConfigContext';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ApiConfigProvider>
      <App />
    </ApiConfigProvider>
  </React.StrictMode>
);
