export type CommandRunner = (cmd: string, args: string[], timeoutMs: number) => Promise<string | null>;

export interface NodeCheckResult {
  ok: boolean;
  version: string | null;
}

export async function checkNode(run: CommandRunner): Promise<NodeCheckResult> {
  try {
    const out = await run('node', ['--version'], 5000);
    const match = out === null ? null : /^v(\d+)\./.exec(out.trim());
    if (!match || match[1] === undefined) return { ok: false, version: null };
    return { ok: Number(match[1]) >= 20, version: out === null ? null : out.trim() };
  } catch {
    return { ok: false, version: null };
  }
}
