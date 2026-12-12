import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { AuthProvider } from './auth';
import { SealProvider, ToastProvider } from './ui';

createRoot(document.getElementById('root')!).render(
  <StrictMode><AuthProvider><ToastProvider><SealProvider><App /></SealProvider></ToastProvider></AuthProvider></StrictMode>,
);
