import { createRoot } from 'react-dom/client';
import { MessengerApp } from '../app/MessengerApp';
import type { MessageTarget, VsCodeApiLike } from './vscodePort';
import { createWebviewPort } from './webviewPort';

declare function acquireVsCodeApi(): VsCodeApiLike;

document.documentElement.classList.add('klm-webview');
const api = acquireVsCodeApi();
const port = createWebviewPort(api, window as unknown as MessageTarget);
const container = document.getElementById('root');
if (container) createRoot(container).render(<MessengerApp port={port} surface="webview" />);
