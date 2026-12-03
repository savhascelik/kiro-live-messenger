const TEST_COMMAND =
  /\b(vitest|jest|mocha|ava|pytest|playwright\s+test|cargo\s+test|go\s+test|dotnet\s+test|mvn\s+test|gradlew?\s+test|(npm|pnpm|yarn|bun)(\s+run)?\s+test(:\S+)?|node\s+--test)\b/i;
const EXIT_CODE = /Exit Code:\s*(-?\d+)\s*$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function commandOf(toolInput: unknown): string | null {
  const input = asRecord(toolInput);
  if (!input) return null;
  const command = input['command'] ?? input['cmd'];
  return typeof command === 'string' ? command : null;
}

function responseText(toolResponse: unknown): string | null {
  if (typeof toolResponse === 'string') return toolResponse;
  const response = asRecord(toolResponse);
  if (!response) return null;
  for (const key of ['output', 'stdout', 'text']) {
    const value = response[key];
    if (typeof value === 'string') return value;
  }
  return null;
}

export function detectTest(toolInput: unknown, toolResponse: unknown): 'pass' | 'fail' | undefined {
  try {
    const command = commandOf(toolInput);
    if (command === null || !TEST_COMMAND.test(command)) return undefined;
    const text = responseText(toolResponse);
    if (text === null) return undefined;
    const match = EXIT_CODE.exec(text.slice(-200));
    if (!match || match[1] === undefined) return undefined;
    return Number(match[1]) === 0 ? 'pass' : 'fail';
  } catch {
    return undefined;
  }
}
