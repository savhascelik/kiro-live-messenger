import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const media = join(import.meta.dirname, '..', '..', 'apps', 'extension', 'media');
try {
  const svg = readFileSync(join(media, 'icon.svg'), 'utf8');
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 128 }, background: 'rgba(0,0,0,0)' })
    .render()
    .asPng();
  writeFileSync(join(media, 'icon.png'), png);
  console.log(`icon.png written (${png.length} bytes)`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}