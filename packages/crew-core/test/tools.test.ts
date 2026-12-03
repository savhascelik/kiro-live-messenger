import { describe, expect, it } from 'vitest';
import { categorizeTool, personalMessageFor } from '../src/tools';

describe('categorizeTool', () => {
  it.each([
    ['fs_write', 'write'],
    ['str_replace', 'write'],
    ['read_file', 'read'],
    ['execute_pwsh', 'shell'],
    ['web_fetch', 'web'],
    ['remote_web_search', 'web'],
    ['run_workflow', 'workflow'],
    ['send_message', 'workflow'],
    ['mcp_github_create_issue', 'write'],
    ['mcp_docs_search', 'read'],
    ['zzz', 'other'],
  ])('%s -> %s', (name, category) => expect(categorizeTool(name)).toBe(category));
});

describe('personalMessageFor', () => {
  it('describes each category', () => {
    expect(personalMessageFor({ category: 'write', toolName: 'fs_write', lastFile: 'a.ts' })).toBe('✍️ Writing code · a.ts');
    expect(personalMessageFor({ category: 'write', toolName: 'fs_write' })).toBe('✍️ Writing code');
    expect(personalMessageFor({ category: 'read', toolName: 'x' })).toBe('📖 Reading the codebase');
    expect(personalMessageFor({ category: 'shell', toolName: 'x' })).toBe('⌨️ Running a command');
    expect(personalMessageFor({ category: 'shell', toolName: 'x', test: 'pass' })).toBe('✅ Tests passed');
    expect(personalMessageFor({ category: 'shell', toolName: 'x', test: 'fail' })).toBe('🧪 Tests failed');
    expect(personalMessageFor({ category: 'web', toolName: 'x' })).toBe('🌐 Browsing the web');
    expect(personalMessageFor({ category: 'workflow', toolName: 'x' })).toBe('🧩 Coordinating the crew');
    expect(personalMessageFor({ category: 'other', toolName: 'zzz' })).toBe('⚙️ Using zzz');
  });

  it('cuts long text to 120 code points', () => {
    const msg = personalMessageFor({ category: 'write', toolName: 'x', lastFile: 'f'.repeat(300) });
    expect([...msg].length).toBe(120);
  });
});
