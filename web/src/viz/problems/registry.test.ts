// @vitest-environment node
import { describe, expect, it } from 'vitest';
import '../engine/schemas';
import { runProblemChecks } from '../engine/testing';
import { loadProblemModule, problemLoaders } from './index';

/** Every registered problem module, as the page loads it: its own slug, EN-9 lead panel with `leadPanelExempt`. */
describe('problem registry', () => {
  for (const slug of Object.keys(problemLoaders)) {
    it(`${slug}: module loads, lead panel declared by every non-exempt approach, engine checks pass`, async () => {
      const mod = (await loadProblemModule(slug))!;
      expect(mod.slug).toBe(slug);
      const keys = Object.keys(mod.approaches);
      for (const k of mod.leadPanelExempt ?? []) expect(keys).toContain(k);
      for (const [key, a] of Object.entries(mod.approaches)) {
        if (!(mod.leadPanelExempt ?? []).includes(key)) expect(Object.keys(a.panelKinds), key).toContain(mod.leadPanel);
      }
      const report = runProblemChecks({
        slug,
        approaches: Object.entries(mod.approaches).map(([key, a]) => ({ key, ...a })),
        explainer: mod.explainer,
        reference: mod.reference,
        inputs: mod.inputs,
        orderInsensitive: mod.orderInsensitive,
        leadPanel: mod.leadPanel,
        leadPanelExempt: mod.leadPanelExempt,
        randomCount: 10,
      });
      expect(report.violations).toEqual([]);
    });
  }
});
