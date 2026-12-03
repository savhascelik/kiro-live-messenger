import { useEffect, useState } from 'react';

const LINES = [
  'export function createApp(config: Config) {',
  '  const router = createRouter(config.routes);',
  '  router.get("/health", () => ({ ok: true }));',
  '  router.post("/orders", validate(orderSchema), createOrder);',
  '  return { router, start: () => listen(config.port) };',
  '}',
  '',
  'test("health responds", async () => {',
  '  expect(await get("/health")).toEqual({ ok: true });',
  '});',
];

/** A pretend editor. Lines type out while the demo crew is working. */
export function FakeEditor({ running }: { running: boolean }) {
  const [shown, setShown] = useState(4);
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setShown((n) => (n >= LINES.length ? 4 : n + 1)), 900);
    return () => clearInterval(timer);
  }, [running]);
  return (
    <pre className="sc-editor" aria-label="Simulated editor">
      {LINES.slice(0, shown).map((line, i) => (
        <div key={i}>
          <span className="sc-ln">{i + 1}</span>
          {line}
        </div>
      ))}
      {running ? <span className="sc-caret"> </span> : null}
    </pre>
  );
}
