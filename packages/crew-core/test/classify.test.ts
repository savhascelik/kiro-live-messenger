import { describe, expect, it } from 'vitest';
import { classifyPrompt, extractWorkflowId } from '../src/classify';

describe('classifyPrompt', () => {
  it.each([
    '<workflow_prompt>do X',
    'Task: write the parser',
    'You are running as a workflow step. Do it.',
    'You are a coding subagent invoked from a workflow.',
    'Please start.\nThis step belongs to workflow `wf_abc123`.',
  ])('workflow: %s', (p) => expect(classifyPrompt(p)).toBe('workflow'));

  it.each([
    'A workflow you launched has completed',
    'A workflow step sent a message',
    'A workflow step finished',
    'A subagent reported back',
    '<workflow_notification>done</workflow_notification>',
    '  \n A workflow you launched failed',
  ])('orchestrator: %s', (p) => expect(classifyPrompt(p)).toBe('orchestrator'));

  it.each(['fix the login bug', 'what is a workflow?', 'Task list please', ''])('user: %s', (p) =>
    expect(classifyPrompt(p)).toBe('user'),
  );

  it('extracts workflow ids', () => {
    expect(extractWorkflowId('This belongs to wf_1c5ce9452052 ok')).toBe('wf_1c5ce9452052');
    expect(extractWorkflowId('no id wf_ab')).toBeNull();
  });
});
