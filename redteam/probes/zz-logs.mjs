// Log scan (/redteam 4c), runs last. No users, passwords or tokens exist (D-004); the scan looks for secrets in
// general (JWT-like strings, private keys, DATABASE_URL passwords), error-level entries and stack traces.
export default async function logs({ check, skip, sh, env }) {
  if (!env.LOG_CMD) return skip('log scan', 'LOG_CMD not set');
  const { code, out } = await sh(env.LOG_CMD);
  if (code !== 0) return skip('log scan', `LOG_CMD failed: ${out.slice(0, 120)}`);
  const lines = out.split('\n');
  const errors = lines.filter((l) => /"level":(50|60)/.test(l));
  check(
    'logs: no error-level entries',
    errors.length === 0,
    '0',
    `${errors.length} ${errors[0]?.slice(0, 160) ?? ''}`,
    'n/a (security.md Leakage)',
  );
  const secrets = lines.filter((l) =>
    /eyJ[\w-]{10,}\.[\w-]{10,}\.|-----BEGIN [A-Z ]*PRIVATE KEY|postgres:\/\/[^:\s]+:[^@\s]+@|password"\s*:\s*"[^[]/.test(
      l,
    ),
  );
  check(
    'logs: no secrets',
    secrets.length === 0,
    '0',
    `${secrets.length} ${secrets[0]?.slice(0, 160) ?? ''}`,
    'n/a (security.md Logs)',
  );
  const stacks = lines.filter((l) => /\n?\s+at [\w.<>]+ \(|"stack":/.test(l));
  check(
    'logs: no stack traces',
    stacks.length === 0,
    '0',
    `${stacks.length} ${stacks[0]?.slice(0, 160) ?? ''}`,
    'n/a (security.md Leakage)',
  );
  check('logs: present', lines.length > 5, 'request logs exist', lines.length, 'n/a');
}
