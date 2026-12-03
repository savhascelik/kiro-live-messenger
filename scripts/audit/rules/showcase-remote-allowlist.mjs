import { scanLines } from './pattern-rule.mjs';

export const rule = 'showcase-remote-allowlist';
const ALLOWED = ['https://github.com/savhascelik/kiro-live-messenger', 'https://livemessenger.flownie.com'];
const LOBBY_CLIENT = 'apps/showcase/src/lobby/lobbyClient.ts';

function urlsOutsideAllowlist(line) {
  const urls = line.match(/(?:https?|wss?):\/\/[^\s"'`)<>]*/g) ?? [];
  return urls.some((u) => !ALLOWED.some((a) => u === a || u.startsWith(`${a}/`)));
}

export function check(rel, text) {
  if (!rel.startsWith('apps/showcase/src/')) return [];
  const found = scanLines(rel, text, rule, [[/(?:https?|wss?):\/\//, 'URL outside the allowlist']], (line) =>
    urlsOutsideAllowlist(line),
  );
  if (rel !== LOBBY_CLIENT) {
    found.push(...scanLines(rel, text, rule, [[/new\s+WebSocket/, `WebSocket is only allowed in ${LOBBY_CLIENT}`]]));
  }
  return found;
}