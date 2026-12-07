import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const conf = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'nginx.conf'), 'utf8');

describe('nginx.conf compression (NFR-1)', () => {
  it('gzips the JS, CSS and JSON the catalogue loads over a phone connection', () => {
    expect(conf).toMatch(/^\s*gzip on;$/m);
    const types = /^\s*gzip_types ([^;]+);$/m.exec(conf)?.[1]?.split(/\s+/) ?? [];
    for (const t of ['application/javascript', 'text/javascript', 'text/css', 'application/json'])
      expect(types).toContain(t);
  });
});
