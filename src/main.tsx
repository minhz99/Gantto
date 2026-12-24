import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Gate } from './views/Gate';
import './styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><Gate /></StrictMode>);
