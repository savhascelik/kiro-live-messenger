import { createRoot } from 'react-dom/client';
import { MessengerApp } from '../app/MessengerApp';
import { createVsCodePort } from './vscodePort';
import type { MessageTarget, VsCodeApiLike } from './vscodePort';

declare function acquireVsCodeApi(): VsCodeApiLike;

const api = acquireVsCodeApi();
const port = createVsCodePort(api, window as unknown as MessageTarget);
const container = document.getElementById('root');
if (container) createRoot(container).render(<MessengerApp port={port} surface="webview" />);
