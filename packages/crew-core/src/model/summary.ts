import { TOOL_CATEGORIES } from '@kiro-live-messenger/protocol';
import type { SummaryCard, ToolCategory } from '@kiro-live-messenger/protocol';

const MAX_TRACKED_FILES = 50;
const MAX_CARD_FILES = 8;

export interface RunStats {
  toolCounts: Record<ToolCategory, number>;
  toolTotal: number;
  files: Set<string>;
  fileOverflow: number;
  tests: { pass: number; fail: number };
  sawPrompt: boolean;
}

export function newStats(): RunStats {
  const toolCounts = {} as Record<ToolCategory, number>;
  for (const category of TOOL_CATEGORIES) toolCounts[category] = 0;
  return { toolCounts, toolTotal: 0, files: new Set(), fileOverflow: 0, tests: { pass: 0, fail: 0 }, sawPrompt: false };
}

export function recordTool(stats: RunStats, category: ToolCategory, test: 'pass' | 'fail' | undefined): void {
  stats.toolCounts[category]++;
  stats.toolTotal++;
  if (test) stats.tests[test]++;
}

export function recordFile(stats: RunStats, name: string): void {
  if (stats.files.has(name)) return;
  if (stats.files.size >= MAX_TRACKED_FILES) stats.fileOverflow++;
  else stats.files.add(name);
}

export function fileTotal(stats: RunStats): number {
  return stats.files.size + stats.fileOverflow;
}

export function toSummary(
  buddyId: string,
  displayName: string,
  startedAt: number,
  endedAt: number,
  stats: RunStats,
): SummaryCard {
  const names = [...stats.files];
  return {
    buddyId,
    displayName,
    startedAt,
    endedAt,
    toolCounts: { ...stats.toolCounts },
    toolTotal: stats.toolTotal,
    files: names.slice(0, MAX_CARD_FILES),
    moreFiles: Math.max(0, fileTotal(stats) - MAX_CARD_FILES),
    tests: { ...stats.tests },
  };
}
