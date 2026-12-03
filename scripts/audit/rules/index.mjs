import * as maxLines from './max-lines.mjs';
import * as noBom from './no-bom.mjs';
import * as webview from './webview-no-remote.mjs';
import * as showcase from './showcase-remote-allowlist.mjs';
import * as netPrivacy from './net-privacy.mjs';
import * as gitignoreKiro from './gitignore-kiro.mjs';

export const rules = [maxLines, noBom, webview, showcase, netPrivacy, gitignoreKiro];