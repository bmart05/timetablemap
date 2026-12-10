// Guards the architecture rule from CLAUDE.md: src/core must not depend on
// the UI, the DOM, Leaflet, Vite or Node. (tsconfig.core.json also checks
// this with the compiler; this test gives a clearer message.)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesIn(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

describe('src/core', () => {
  const allowed = /^(\.|ical\.js$)/; // relative imports and ical.js only

  it.each(filesIn('src/core'))('%s imports only core code and ical.js', (file) => {
    const imports = [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1] ?? '');
    expect(imports.filter((i) => !allowed.test(i))).toEqual([]);
  });
});
