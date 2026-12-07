/**
 * Minimal Node typings for `testing.ts`, which reads `content/` from Vitest (D-016).
 * The app tsconfig loads only `vite/client` types, so `@types/node` is not in the browser program; these few
 * declarations keep Node globals (Buffer, NodeJS.Timeout, …) out of app code while letting the test helper type-check.
 * If `@types/node` is ever added to the app program, these merge as overloads.
 */
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
  export function dirname(path: string): string;
}
declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}
