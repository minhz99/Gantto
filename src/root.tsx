import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { watchInstall } from './addtohome';
import { watchBack } from './back';
import { watchBlank } from './blank';
import { CLOUD, DESKTOP } from './backend';
import { startDesktop } from './desktop';
import { startWorker } from './notify';
import { look, personal } from './personal';
import { watchErrors } from './support';
import { Demo } from './views/Demo';
import { Gate } from './views/Gate';
import { skipNotes } from './views/Update';
import { WebGate } from './views/Web';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './styles.css';

watchErrors();
watchBack();
watchBlank();
if (__WEB__) { watchInstall(); startWorker(); }
if (__EDITION__ === 'admin') document.documentElement.classList.add('admin');
look(personal());
if (DESKTOP && !CLOUD?.url) skipNotes();
void startDesktop().catch(() => {});
createRoot(document.getElementById('root')!).render(<StrictMode>{__WEB__ ? <WebGate /> : __DEMO__ ? <Demo /> : <Gate />}</StrictMode>);
