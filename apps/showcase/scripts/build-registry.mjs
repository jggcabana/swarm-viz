// Builds shadcn registry items: reads registry.json, inlines each file's content and writes
// public/r/<name>.json (and public/r/registry.json). Files stay thin wrappers over the published
// packages; library source is never copied.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const registry = JSON.parse(readFileSync(join(root, 'registry.json'), 'utf8'));
const out = join(root, 'public', 'r');
mkdirSync(out, { recursive: true });

for (const item of registry.items) {
  const deps = new Set(item.dependencies ?? []);
  if (!deps.has('@swarmviz/react') || !deps.has('@swarmviz/core')) throw new Error(`${item.name}: must depend on @swarmviz/react and @swarmviz/core`);
  const files = item.files.map((f) => {
    const content = readFileSync(join(root, f.path), 'utf8');
    if (/from ['"]\.{1,2}\//.test(content)) throw new Error(`${f.path}: relative imports would copy library source`);
    return { ...f, content };
  });
  const built = { $schema: 'https://ui.shadcn.com/schema/registry-item.json', ...item, files };
  writeFileSync(join(out, `${item.name}.json`), `${JSON.stringify(built, null, 2)}\n`);
}
writeFileSync(join(out, 'registry.json'), `${JSON.stringify(registry, null, 2)}\n`);
console.log(`registry: ${registry.items.length} item(s) -> public/r`);
