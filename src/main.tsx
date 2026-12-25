import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startDesktop } from './desktop';
import { look, personal } from './personal';
import { watchErrors } from './support';
import { Demo } from './views/Demo';
import { Gate } from './views/Gate';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './styles.css';

watchErrors();
look(personal());
void startDesktop().catch(() => {});
createRoot(document.getElementById('root')!).render(<StrictMode>{__DEMO__ ? <Demo /> : <Gate />}</StrictMode>);
