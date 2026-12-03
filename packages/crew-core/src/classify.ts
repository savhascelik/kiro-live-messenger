import type { PromptKind } from '@kiro-live-messenger/protocol';

const ORCHESTRATOR: readonly RegExp[] = [
  /^A workflow you launched/i,
  /^A workflow step sent/i,
  /^A workflow step\b/i,
  /^A subagent\b/i,
  /^<workflow_(notification|status|update)>/i,
];
const WORKFLOW_START: readonly RegExp[] = [
  /^<workflow_prompt>/i,
  /^Task:/,
  /^You are running as a workflow step/i,
  /^You are (a|an|the) [^\n]{0,120}\b(subagent|workflow step)\b/i,
];
const WORKFLOW_ANYWHERE: readonly string[] = [
  '<workflow_prompt>',
  'You are running as a workflow step',
  'This step belongs to workflow',
];
const WORKFLOW_ID = /\bwf_[A-Za-z0-9]{4,40}\b/;

export function classifyPrompt(prompt: string): PromptKind {
  const text = prompt.trimStart();
  const head = text.slice(0, 600);
  if (ORCHESTRATOR.some((re) => re.test(head))) return 'orchestrator';
  if (WORKFLOW_START.some((re) => re.test(head))) return 'workflow';
  const body = text.slice(0, 4000);
  if (WORKFLOW_ANYWHERE.some((needle) => body.includes(needle))) return 'workflow';
  return 'user';
}

export function extractWorkflowId(prompt: string): string | null {
  const match = WORKFLOW_ID.exec(prompt.slice(0, 4000));
  return match ? match[0] : null;
}
