/**
 * Scenario strip (FR-12, FR-41): icon well, "Real world", scenario title, the one-sentence story and the mapping
 * chips (`nums = item prices`). `compact` (Stage 2) hides the story, as the prototype's `.s2 .rw p`.
 */
import { Icon, isIconName } from '@/components/ui/Icon';
import '../viz.css';

export type ScenarioStripProps = {
  icon: string;
  title: string;
  story: string;
  mapping: ReadonlyArray<readonly [string, string]>;
  compact?: boolean;
};

export function ScenarioStrip({ icon, title, story, mapping, compact = false }: ScenarioStripProps) {
  return (
    <div className="viz-rw" data-compact={compact ? 'true' : undefined}>
      <div className="viz-well">
        <Icon name={isIconName(icon) ? icon : 'info'} size={20} />
      </div>
      <div>
        <div className="viz-label">Real world</div>
        <div className="viz-t">{title}</div>
        {compact ? null : <p>{story}</p>}
        <div className="viz-maps">
          {mapping.map(([k, v]) => (
            <span key={k} className="viz-chip">
              {`${k} = ${v}`}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
