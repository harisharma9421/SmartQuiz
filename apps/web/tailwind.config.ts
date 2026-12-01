import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        brand: {
          DEFAULT: '#6366F1',
          hover: '#4F46E5',
          light: '#EEF2FF',
        },
        live: {
          DEFAULT: '#06B6D4',
          hover: '#0891B2',
          light: '#ECFEFF',
        },
        xp: {
          DEFAULT: '#F59E0B',
          light: '#FFFBEB',
        },
      },
    },
  },
  plugins: [],
};

export default config;
