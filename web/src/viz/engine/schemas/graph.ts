/**
 * GraphView panel state (VS-16, §6.1, VS-53): nodes and directed edges. Each node may carry a small badge (e.g. its
 * in-degree, or its place in an order); edges have their own state (a taken course's outgoing edges turn `done`, a
 * cycle edge turns `rejected` and is drawn dashed). Positions come from a deterministic layout of the real edges:
 * layered (top to bottom) when they are acyclic, else circular; `positions` may give authored coordinates instead.
 * An `extra` edge (e.g. a hypothetical one in the explainer's watch-out) is drawn but ignored by the layout, so adding
 * it never moves a node. `trail` is the current path, drawn as a band under its edges (DFS).
 *
 * Element ids: node ids (fly / link targets). Used by P09.
 */
import { z } from 'zod';
import { cellValueSchema, panelKind, scenarioNameSchema, visualStateSchema } from './base';
import { registerPanelSchema } from './registry';

export const graphNodeSchema = z.object({
  /** Stable id (e.g. `c0` for course 0), kept on every frame. */
  id: z.string().min(1),
  value: cellValueSchema,
  state: visualStateSchema,
  /** Scenario name drawn under the node (≤ 12 chars, CT-4). */
  name: scenarioNameSchema.optional(),
  /** Small badge at the node's top-left: an in-degree, an order number, … */
  badge: z.string().min(1).max(8).optional(),
});

export const GRAPH_EDGE_STATES = ['default', 'active', 'compare', 'done', 'found', 'rejected', 'ghost'] as const;

export const graphEdgeSchema = z.object({
  /** Stable id (e.g. `e2` for prerequisites[2]). */
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  state: z.enum(GRAPH_EDGE_STATES),
  /** Short text at the edge's middle (e.g. "back edge"), a non-colour cue. */
  label: z.string().min(1).max(16).optional(),
  /** Drawn, but not part of the layout (a hypothetical edge). */
  extra: z.boolean().optional(),
});

/** A pointer tag on a node (VS-3): `name` exactly as in code. Tags on one node stack upward. */
export const graphPointerSchema = z.object({
  name: z.string().min(1),
  node: z.string().min(1),
  primary: z.boolean().optional(),
});

export const graphStateSchema = z
  .object({
    kind: panelKind('graph'),
    nodes: z.array(graphNodeSchema),
    edges: z.array(graphEdgeSchema),
    pointers: z.array(graphPointerSchema),
    /** Node ids of the current path, in order (consecutive nodes must be joined by an edge). */
    trail: z.array(z.string().min(1)).optional(),
    /**
     * What the text description calls the real (non-`extra`) `rejected` edges: `cycle` (default, "cycle edges") or
     * `blocked` (Kahn's leftover edges, "blocked edges"). `extra` edges always read "if added a → b".
     */
    rejectedAs: z.enum(['cycle', 'blocked']).optional(),
    /** Authored coordinates in layout units (one unit = one node slot), for every node. */
    positions: z.record(z.string(), z.object({ x: z.number(), y: z.number() })).optional(),
  })
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    s.nodes.forEach((n, i) => {
      if (ids.has(n.id))
        ctx.addIssue({ code: 'custom', path: ['nodes', i, 'id'], message: `duplicate node id "${n.id}"` });
      ids.add(n.id);
    });
    const edgeIds = new Set<string>();
    const joined = new Set<string>();
    s.edges.forEach((e, i) => {
      if (edgeIds.has(e.id))
        ctx.addIssue({ code: 'custom', path: ['edges', i, 'id'], message: `duplicate edge id "${e.id}"` });
      edgeIds.add(e.id);
      for (const end of ['from', 'to'] as const) {
        if (!ids.has(e[end]))
          ctx.addIssue({ code: 'custom', path: ['edges', i, end], message: `${end} "${e[end]}" is not a node id` });
      }
      joined.add(`${e.from}>${e.to}`);
    });
    // EN-11 for graphs: a pointer tag must sit on an existing node.
    s.pointers.forEach((p, i) => {
      if (!ids.has(p.node)) {
        ctx.addIssue({
          code: 'custom',
          path: ['pointers', i, 'node'],
          message: `EN-11: pointer "${p.name}" is on "${p.node}", not a node`,
        });
      }
    });
    (s.trail ?? []).forEach((id, i, trail) => {
      if (!ids.has(id))
        ctx.addIssue({ code: 'custom', path: ['trail', i], message: `trail node "${id}" is not a node id` });
      const prev = trail[i - 1];
      if (prev !== undefined && !joined.has(`${prev}>${id}`)) {
        ctx.addIssue({ code: 'custom', path: ['trail', i], message: `no edge ${prev} → ${id} on the trail` });
      }
    });
    if (s.positions) {
      for (const id of ids) {
        if (!Object.hasOwn(s.positions, id))
          ctx.addIssue({ code: 'custom', path: ['positions'], message: `no position for node "${id}"` });
      }
    }
  });

export type GraphViewState = z.infer<typeof graphStateSchema>;
export type GraphNodeState = GraphViewState['nodes'][number];
export type GraphEdgeState = GraphViewState['edges'][number];
export type GraphPointer = GraphViewState['pointers'][number];
export type GraphEdgeVisual = (typeof GRAPH_EDGE_STATES)[number];

registerPanelSchema('graph', graphStateSchema, {
  explainer: true,
  elementIds: (s) => ((s as GraphViewState).nodes ?? []).map((n) => n.id),
});
