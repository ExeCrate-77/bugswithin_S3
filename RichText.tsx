/** Renders text where `backtick spans` become inline code. */
export default function RichText({ text }: { text: string }) {
  const parts = text.split('`');
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="border border-trace bg-deep px-1.5 py-0.5 font-mono text-[0.92em] text-gold">
            {part}
          </code>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}
