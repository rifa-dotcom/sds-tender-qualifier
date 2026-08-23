import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Chrome — taken from the SDS Manager brand deck.
        ink: { DEFAULT: '#14161F', soft: '#1E2130', line: '#2B2F42' },
        amber: { brand: '#F5B335', deep: '#C98A16' },
        // Status — GHS signal-word vocabulary, used only to carry meaning.
        verdict: {
          fit: '#0E7C66',
          fitbg: '#E6F4F0',
          review: '#B8730B',
          reviewbg: '#FDF3E2',
          nonfit: '#C0271F',
          nonfitbg: '#FCEDEC',
          low: '#5B6472',
          lowbg: '#EFF1F5',
        },
        surface: { DEFAULT: '#FFFFFF', sunk: '#F5F7FA', edge: '#E3E7EE' },
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 2px rgba(20,22,31,.06), 0 8px 24px -12px rgba(20,22,31,.18)',
      },
    },
  },
  plugins: [],
};
export default config;
