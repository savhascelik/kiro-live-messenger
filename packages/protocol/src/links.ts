/**
 * Link and protocol-scheme detection for chat text and personal messages. Messages are plain
 * text between people who only know each other's handle, so anything that could be clicked or
 * pasted into a browser or an editor is refused outright (phishing and protocol injection).
 */

// Any `scheme://` (http, https, ftp, ws, vscode, kiro, custom app schemes ...).
const SCHEME_SLASHES = /[a-z][a-z0-9+.-]{1,30}:\/\//;
// Schemes that work without slashes; refused when something follows the colon directly.
const SCHEME_BARE = /\b(?:javascript|vbscript|data|vscode(?:-insiders)?|command|file|kiro|mailto|tel|sms|blob|about|jar|intent|ms-[a-z-]+):\S/;
const WWW = /\bwww\d?\./;
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/;
// host.tld followed by a path, port or query: evil.example/login, my-site.io:8080
const HOST_WITH_PATH = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}[/:?#]\S/;
// Bare domains on commonly abused or common top-level domains: bit.ly, login-help.com
const TLDS =
  'com|net|org|io|co|dev|app|ai|me|ly|gg|xyz|info|biz|site|online|top|link|click|live|page|so|to|tv|sh|cc|ws|' +
  'ru|cn|tk|ml|ga|cf|gq|pw|su|us|uk|de|fr|tr|eu|in|br|jp|kr|edu|gov|zip|mov|shop|store|icu|cloud|tech|pro|vip';
const BARE_DOMAIN = new RegExp(`\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:${TLDS})\\b`);
// "example dot com", "example[.]com", "example (dot) io"
const OBFUSCATED_DOT = new RegExp(`\\b[a-z0-9-]+\\s*(?:\\[\\.\\]|\\(\\.\\)|\\[dot\\]|\\(dot\\)|\\sdot\\s)\\s*(?:${TLDS})\\b`);

/** Folds look-alike characters (full-width letters, odd dots) so they cannot hide a link. */
function fold(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u3002\uFF0E\uFF61\u2024\u2027\u00B7]/g, '.')
    .replace(/[\u2215\u2044\uFF0F]/g, '/');
}

export function containsLink(text: string): boolean {
  const t = fold(text);
  return [SCHEME_SLASHES, SCHEME_BARE, WWW, IPV4, HOST_WITH_PATH, BARE_DOMAIN, OBFUSCATED_DOT].some((re) => re.test(t));
}
