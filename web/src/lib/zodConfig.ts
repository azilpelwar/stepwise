import { z } from 'zod';

/**
 * CSP (NFR-5, D-019) has no 'unsafe-eval'. zod's JIT probes `new Function('')` on first parse, which the browser
 * blocks and reports as a violation on every page (red-team finding RT-7). Jitless mode never tries it.
 * Imported first in main.tsx, before any schema runs.
 */
z.config({ jitless: true });
