import type { Config } from 'tailwindcss';

/* Mesmo tema do HTML original (tailwind.config embutido na página).
   A única diferença: as fontes vêm de next/font, que expõe cada família
   numa variável CSS; a cadeia de reserva é a mesma do original. */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg:       'rgb(var(--c-bg) / <alpha-value>)',
        surface:  'rgb(var(--c-surface) / <alpha-value>)',
        surface2: 'rgb(var(--c-surface-2) / <alpha-value>)',
        line:     'rgb(var(--c-line) / <alpha-value>)',
        ink:      'rgb(var(--c-text) / <alpha-value>)',
        muted:    'rgb(var(--c-muted) / <alpha-value>)',
        accent:   'rgb(var(--c-accent) / <alpha-value>)',
        hot:      'rgb(var(--c-hot) / <alpha-value>)',
        hot2:     'rgb(var(--c-hot-2) / <alpha-value>)',
        ok:       'rgb(var(--c-ok) / <alpha-value>)',
        closed:   'rgb(var(--c-closed) / <alpha-value>)',
      },
      fontFamily: {
        display: ['var(--font-anton)', 'Arial Narrow', 'sans-serif'],
        cond:    ['var(--font-barlow-condensed)', 'Arial Narrow', 'sans-serif'],
        body:    ['var(--font-barlow)', 'system-ui', 'sans-serif'],
      },
      borderRadius: { pill: '999px' },
      boxShadow: { card: '0 10px 34px rgb(0 0 0 / .5)' },
    },
  },
  plugins: [],
};

export default config;
