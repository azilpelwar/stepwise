import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import './zodConfig';

/** RT-7: no runtime code generation under the CSP (no 'unsafe-eval', D-019). */
describe('zod config', () => {
  it('runs zod jitless, so it never probes new Function()', () => {
    expect(z.config().jitless).toBe(true);
  });

  it('main.tsx imports it before anything else', () => {
    const main = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'main.tsx'), 'utf8');
    const firstImport = /^import .*$/m.exec(main)?.[0];
    expect(firstImport).toBe("import './lib/zodConfig';");
  });
});
