import type { CardView } from '@/lib/types';

export default function CardTile({ card, onOpen }: { card: CardView; onOpen: () => void }) {
  const solved = card.solved;
  const label = solved && card.coord
    ? `Card ${card.id}, solved, place at row ${card.coord.row}, column ${card.coord.col}`
    : `Card ${card.id}, ${card.hints.length} of 2 hints used`;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      className={`flex aspect-square flex-col justify-between border-2 p-2.5 text-left transition-colors sm:p-3.5 ${
        solved ? 'border-gold bg-gold text-deep' : 'border-trace bg-plate hover:border-gold'
      }`}
    >
      <span className={`text-xs font-bold sm:text-sm ${solved ? 'text-deep/70' : 'text-dim'}`}>{card.domain}</span>
      <span className="font-display text-7xl font-extrabold leading-none sm:text-8xl">{card.id}</span>
      {solved && card.coord ? (
        <span className="text-xs font-bold sm:text-sm">
          Row {card.coord.row}, Col {card.coord.col}
        </span>
      ) : (
        <span className="flex items-center justify-between text-xs text-dim sm:text-sm">
          <span>Unsolved</span>
          <span className="flex gap-1" aria-hidden="true">
            {[0, 1].map((i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 border ${i < card.hints.length ? 'border-fault bg-fault' : 'border-dim'}`}
              />
            ))}
          </span>
        </span>
      )}
    </button>
  );
}
