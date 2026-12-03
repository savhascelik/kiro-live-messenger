import { describe, expect, it } from 'vitest';
import { rules } from '../rules/index.mjs';

const byRule = Object.fromEntries(rules.map((r) => [r.rule, r]));
const lines = (n) => 'x\n'.repeat(n);

const cases = [
  ['max-lines', 'a.ts', lines(249), lines(250)],
  ['max-lines', 'a.md', lines(900), null],
  ['no-bom', 'a.ts', 'ok', '\ufeffok'],
  ['webview-no-remote', 'packages/ui/src/a.ts', 'const a = 1;', 'fetch(x)'],
  ['webview-no-remote', 'packages/ui/src/a.ts', 'ok', 'const u = "https://x.test"'],
  ['webview-no-remote', 'packages/ui/src/a.ts', 'ok', 'el.innerHTML = a'],
  ['webview-no-remote', 'packages/ui/src/a.ts', 'ok', 'new WebSocket(u)'],
  ['webview-no-remote', 'apps/showcase/src/a.ts', 'fetch(x)', null],
  ['showcase-remote-allowlist', 'apps/showcase/src/a.ts', 'u = "https://livemessenger.flownie.com/x"', 'u = "https://cdn.test/a.js"'],
  ['showcase-remote-allowlist', 'apps/showcase/src/a.ts', 'u = "https://github.com/savhascelik/kiro-live-messenger"', 'u = "https://github.com/other/repo"'],
  ['showcase-remote-allowlist', 'apps/showcase/src/a.ts', 'ok', 'new WebSocket(u)'],
  ['showcase-remote-allowlist', 'apps/showcase/src/lobby/lobbyClient.ts', 'new WebSocket(u)', null],
  ['net-privacy', 'apps/relay/src/a.ts', 'const text = 1', 'const p = msg.prompt'],
  ['net-privacy', 'packages/net-client/src/a.ts', 'const a = 1', 'const c = cwd'],
  ['net-privacy', 'packages/net-client/src/a.ts', 'import "ws"', 'import x from "@kiro-live-messenger/crew-core"'],
  ['net-privacy', 'packages/net-client/src/a.ts', 'const filePathology = 1', 'const filePath = 1'],
  ['net-privacy', 'packages/crew-core/src/a.ts', 'const prompt = 1', null],
  ['gitignore-kiro', '.gitignore', 'node_modules/\n.kiro-cache-not\n'.replace('.kiro-cache-not\n', ''), '.kiro/\n'],
  ['gitignore-kiro', '.gitignore', 'dist/', '/.kiro'],
  ['gitignore-kiro', '.gitignore', '.agents/\n.kiro/episodes/\n', '.kiro/episodes/\n.kiro/steering/\n'],
  ['gitignore-kiro', '.gitignore', '/.kiro/episodes/', '.kiro/*'],
];

describe('audit rules', () => {
  it.each(cases)('%s on %s', (id, file, good, bad) => {
    const rule = byRule[id];
    expect(rule.check(file, good)).toEqual([]);
    if (bad !== null) {
      const found = rule.check(file, bad);
      expect(found.length).toBeGreaterThan(0);
      expect(found[0]).toMatchObject({ file, rule: id });
    }
  });
});