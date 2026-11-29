import { Fragment } from 'react';

interface Props {
  /** Keys are "row-col", values are the card letter placed there. */
  placed: Record<string, string>;
  highlight?: { row: number; col: number } | null;
  size?: 'sm' | 'lg';
}

export default function MatGrid({ placed, highlight = null, size = 'sm' }: Props) {
  const cell = size === 'lg' ? 'h-24 w-24 text-6xl' : 'h-16 w-16 text-4xl';
  return (
    <div
      className="inline-grid gap-1.5 text-xs text-dim"
      style={{ gridTemplateColumns: 'auto repeat(3, auto)' }}
      role="img"
      aria-label="3 by 3 grid mat"
    >
      <span />
      {[1, 2, 3].map((c) => (
        <span key={c} className="text-center">
          Col {c}
        </span>
      ))}
      {[1, 2, 3].map((r) => (
        <Fragment key={r}>
          <span className="flex items-center pr-1">Row {r}</span>
          {[1, 2, 3].map((c) => {
            const letter = placed[`${r}-${c}`];
            const isTarget = highlight?.row === r && highlight?.col === c;
            const tone = letter ? 'border-gold bg-gold text-deep' : isTarget ? 'border-gold text-gold' : 'border-trace text-trace';
            return (
              <div
                key={c}
                className={`${cell} flex items-center justify-center border-2 font-display font-extrabold ${tone} ${
                  isTarget ? 'outline outline-2 outline-offset-2 outline-silk' : ''
                }`}
              >
                {letter ?? (isTarget ? '?' : '')}
              </div>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
