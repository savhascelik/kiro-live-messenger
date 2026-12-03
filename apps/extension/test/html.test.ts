import { describe, expect, it } from 'vitest';
import { buildCsp, buildHtml } from '../src/panel/html';
import { createNonce } from '../src/panel/nonce';

const input = { cspSource: 'https://x.vscode-cdn.net', nonce: 'abc123+/=', scriptUri: 'https://x.vscode-cdn.net/w.js', styleUri: 'https://x.vscode-cdn.net/w.css' };

describe('buildHtml', () => {
  it('uses the exact strict CSP', () => {
    expect(buildCsp(input.cspSource, input.nonce)).toBe(
      "default-src 'none'; img-src https://x.vscode-cdn.net data: blob:; media-src https://x.vscode-cdn.net data: blob:; font-src https://x.vscode-cdn.net; style-src https://x.vscode-cdn.net 'unsafe-inline'; script-src 'nonce-abc123+/=' https://x.vscode-cdn.net; connect-src https://x.vscode-cdn.net",
    );
    expect(buildHtml(input)).toContain(`content="${buildCsp(input.cspSource, input.nonce)}"`);
  });

  it('has one module script with the nonce and no other URL', () => {
    const html = buildHtml(input);
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).toContain(`<script type="module" nonce="${input.nonce}" src="${input.scriptUri}"></script>`);
    const urls = html.match(/https?:\/\/[^"\s;]+/g) ?? [];
    expect(new Set(urls)).toEqual(new Set([input.cspSource, input.scriptUri, input.styleUri]));
    expect(html).not.toMatch(/unsafe-eval|wasm-unsafe-eval/);
  });

  it('creates a fresh base64 nonce of 32 bytes', () => {
    const a = createNonce();
    expect(a).not.toBe(createNonce());
    expect(Buffer.from(a, 'base64')).toHaveLength(32);
  });
});