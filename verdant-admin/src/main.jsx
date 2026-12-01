import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ensureInitialised } from './data/store';
import './lib/theme';
import './styles/index.css';

ensureInitialised();
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
