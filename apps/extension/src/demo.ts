import type { DemoMode, InstallStatus } from '@kiro-live-messenger/protocol';

/** Demo Mode is on when forced, or in auto mode while the Kiro hook is not installed at all. */
export function resolveDemoActive(mode: DemoMode, install: InstallStatus): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return install === 'missing';
}