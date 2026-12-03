const COPIED = ['engines', 'main', 'activationEvents', 'contributes', 'capabilities'];
export function toShippingManifest(dev) {
  const manifest = {
    name: 'kiro-live-messenger',
    displayName: 'Kiro Live Messenger',
    description:
      'A retro desktop-messenger side panel for Kiro: your Kiro windows and workflow crew as live buddies, plus opt-in private 1:1 contacts with chat and Nudges.',
    version: '1.0.0',
    publisher: 'savhascelik',
    license: 'MIT',
    icon: 'media/icon.png',
    galleryBanner: { color: '#0a58c9', theme: 'dark' },
    categories: ['Other', 'Visualization'],
    keywords: ['kiro', 'messenger', 'retro', 'hooks', 'presence', 'chat', 'nudge'],
    repository: { type: 'git', url: 'https://github.com/savhascelik/kiro-live-messenger.git' },
    homepage: 'https://livemessenger.flownie.com',
    bugs: { url: 'https://github.com/savhascelik/kiro-live-messenger/issues' },
  };
  for (const key of COPIED) if (dev[key] !== undefined) manifest[key] = dev[key];
  return manifest;
}
export const FORBIDDEN_KEYS = ['private', 'type', 'scripts', 'dependencies', 'devDependencies'];
export function checkManifest(manifest) {
  const problems = [];
  const expect = (key, value) => {
    if (JSON.stringify(manifest[key]) !== JSON.stringify(value)) problems.push(`manifest.${key}`);
  };
  expect('name', 'kiro-live-messenger');
  expect('displayName', 'Kiro Live Messenger');
  expect('version', '1.0.0');
  expect('publisher', 'savhascelik');
  expect('license', 'MIT');
  expect('icon', 'media/icon.png');
  expect('repository', { type: 'git', url: 'https://github.com/savhascelik/kiro-live-messenger.git' });
  expect('homepage', 'https://livemessenger.flownie.com');
  if (!manifest.bugs?.url) problems.push('manifest.bugs.url');
  for (const key of ['engines', 'main', 'activationEvents', 'contributes', 'capabilities', 'categories', 'keywords', 'galleryBanner']) {
    if (manifest[key] === undefined) problems.push(`manifest.${key} missing`);
  }
  for (const key of FORBIDDEN_KEYS) if (key in manifest) problems.push(`manifest.${key} must not be present`);
  return problems;
}