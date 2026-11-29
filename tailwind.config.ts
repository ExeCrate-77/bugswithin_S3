import type { Config } from 'tailwindcss';

// Palette is taken from a bare PCB: solder-mask green, silkscreen white,
// gold-plated pads, and one warning colour for penalties.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    // Square corners only. rounded-* utilities resolve to 0.
    borderRadius: { none: '0px', DEFAULT: '0px' },
    extend: {
      colors: {
        mask: '#0d2620',
        deep: '#07171a',
        plate: '#123228',
        trace: '#25564a',
        silk: '#e9efe4',
        dim: '#86a89b',
        gold: '#e0b84e',
        fault: '#e8643d',
      },
      fontFamily: {
        display: ['var(--font-display)', 'Impact', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
