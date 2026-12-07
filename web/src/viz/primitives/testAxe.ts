/**
 * axe-core in jsdom for component tests. Colour contrast needs real layout, so it is checked by the e2e axe scans
 * (`@axe-core/playwright`); here every other rule runs.
 */
import axe from 'axe-core';

export async function testAxe(node: Element): Promise<string[]> {
  const result = await axe.run(node, { rules: { 'color-contrast': { enabled: false } } });
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help}`);
}
