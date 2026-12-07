/**
 * Narration band (FR-42): one sentence per frame under the visualization, announced politely; key-moment frames
 * prefix a small accent chip with the key-moment label.
 */
import '../viz.css';

export type NarrationBandProps = {
  text: string;
  keyMoment?: string | null;
};

export function NarrationBand({ text, keyMoment }: NarrationBandProps) {
  return (
    <div className="viz-narr" aria-live="polite" aria-atomic="true" data-testid="narration">
      {keyMoment ? <span className="viz-km">{keyMoment}</span> : null}
      <span>{text}</span>
    </div>
  );
}
