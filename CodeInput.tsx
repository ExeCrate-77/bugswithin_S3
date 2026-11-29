'use client';

import { ClipboardEvent, KeyboardEvent, useRef } from 'react';

interface Props {
  value: string;
  onChange: (next: string) => void;
}

/** Four separate boxes for the 4-digit team code. Handles typing, backspace and paste. */
export default function CodeInput({ value, onChange }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const focusBox = (i: number) => {
    const el = refs.current[Math.max(0, Math.min(3, i))];
    el?.focus();
    el?.select();
  };

  const handleInput = (i: number, raw: string) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    if (!digit) return;
    onChange((value.slice(0, i) + digit + value.slice(i + 1)).slice(0, 4));
    focusBox(i + 1);
  };

  const handleKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (value[i]) {
        onChange(value.slice(0, i) + value.slice(i + 1));
      } else if (i > 0) {
        onChange(value.slice(0, i - 1) + value.slice(i));
        focusBox(i - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      focusBox(i - 1);
    } else if (e.key === 'ArrowRight') {
      focusBox(i + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    onChange(digits);
    focusBox(digits.length);
  };

  return (
    <div className="flex gap-3" role="group" aria-label="4-digit team code">
      {[0, 1, 2, 3].map((i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={value[i] ?? ''}
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => handleInput(i, e.target.value)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => {
            if (i > value.length) focusBox(value.length);
            else e.target.select();
          }}
          className="h-20 w-16 border-2 border-trace bg-deep text-center font-display text-5xl font-bold text-silk focus:border-gold focus:outline-none sm:w-[4.5rem]"
        />
      ))}
    </div>
  );
}
