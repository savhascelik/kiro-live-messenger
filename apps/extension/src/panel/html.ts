export interface HtmlInput {
  cspSource: string;
  nonce: string;
  scriptUri: string;
  styleUri: string;
}

export function buildCsp(cspSource: string, nonce: string): string {
  return [
    "default-src 'none'",
    `img-src ${cspSource} data: blob:`,
    `media-src ${cspSource} data: blob:`,
    `font-src ${cspSource}`,
    `style-src ${cspSource} 'unsafe-inline'`,
    `script-src 'nonce-${nonce}' ${cspSource}`,
    `connect-src ${cspSource}`,
  ].join('; ');
}

export function buildHtml(input: HtmlInput): string {
  const { cspSource, nonce, scriptUri, styleUri } = input;
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${buildCsp(cspSource, nonce)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<link rel="stylesheet" href="${styleUri}">`,
    '<title>Kiro Live Messenger</title>',
    '</head>',
    '<body>',
    '<div id="root"></div>',
    `<script type="module" nonce="${nonce}" src="${scriptUri}"></script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}