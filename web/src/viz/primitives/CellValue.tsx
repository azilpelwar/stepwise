import { MOTION_CLASS, useMountValue, useVizMotion } from './motion';

/** A value; a changed value slides in (`value`, 200 ms) when the step is animated. */
export function CellValue({ value, struck }: { value: string | number; struck?: boolean }) {
  return <ValueSpan key={String(value)} value={value} struck={struck} />;
}

function ValueSpan({ value, struck }: { value: string | number; struck?: boolean }) {
  const motion = useVizMotion();
  const animate = useMountValue(motion.transitions);
  const cls = ['viz-v', struck ? 'viz-strike' : '', animate ? MOTION_CLASS.value : ''].filter(Boolean).join(' ');
  return struck ? <s className={cls}>{value}</s> : <span className={cls}>{value}</span>;
}
