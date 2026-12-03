import type { ToolCategory } from '@kiro-live-messenger/protocol';

const RULES: readonly (readonly [ToolCategory, RegExp])[] = [
  ['workflow', /(workflow|send_message|subagent|delegate|spawn_agent|invoke_agent)/],
  ['web', /(web|fetch|http|browse|url)/],
  ['shell', /(exec|shell|bash|pwsh|powershell|terminal|command|process)/],
  ['write', /(write|replace|edit|create|append|patch|delete|remove|move|rename|insert)/],
  ['read', /(read|grep|search|find|list|glob|view|cat|open|load|inspect|describe|get)/],
];

export function categorizeTool(name: string): ToolCategory {
  const bare = name.toLowerCase().replace(/^mcp_[^_]+_/, '');
  for (const [category, re] of RULES) if (re.test(bare)) return category;
  return 'other';
}

export interface PersonalMessageInput {
  category: ToolCategory;
  toolName: string;
  test?: 'pass' | 'fail' | undefined;
  lastFile?: string | null | undefined;
}

function cut(text: string, max: number): string {
  const points = [...text];
  return points.length <= max ? text : points.slice(0, max - 1).join('') + '…';
}

export function personalMessageFor(input: PersonalMessageInput): string {
  let text: string;
  switch (input.category) {
    case 'write':
      text = input.lastFile ? `✍️ Writing code · ${input.lastFile}` : '✍️ Writing code';
      break;
    case 'read':
      text = '📖 Reading the codebase';
      break;
    case 'shell':
      text = input.test === 'pass' ? '✅ Tests passed' : input.test === 'fail' ? '🧪 Tests failed' : '⌨️ Running a command';
      break;
    case 'web':
      text = '🌐 Browsing the web';
      break;
    case 'workflow':
      text = '🧩 Coordinating the crew';
      break;
    default:
      text = `⚙️ Using ${cut(input.toolName, 40)}`;
  }
  return cut(text, 120);
}
