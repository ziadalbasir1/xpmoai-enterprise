/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // XPMO AI Brand Colors
        brand: {
          50:  '#f0f4ff',
          100: '#e0eaff',
          200: '#c7d7fd',
          300: '#a5bafc',
          400: '#8196f8',
          500: '#6272f1',
          600: '#4a52e4',
          700: '#3d42ca',
          800: '#3337a3',
          900: '#2e3381',
          950: '#1c1f4e',
        },
        navy: {
          900: '#0a0e1a',
          800: '#0f1628',
          700: '#141d35',
          600: '#1a2545',
          500: '#1e2d54',
        },
        accent: {
          gold:  '#f4b942',
          green: '#22d3a4',
          red:   '#f25c5c',
          blue:  '#38bdf8',
        }
      },
      fontFamily: {
        sans:    ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        mono:    ['JetBrains Mono', 'monospace'],
      },
      backgroundImage: {
        'grid-pattern': "linear-gradient(rgba(98,114,241,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(98,114,241,0.05) 1px, transparent 1px)",
      },
      backgroundSize: {
        'grid': '40px 40px',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in':    'fadeIn 0.5s ease-in-out',
        'slide-up':   'slideUp 0.4s ease-out',
      },
      keyframes: {
        fadeIn:  { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { transform: 'translateY(16px)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
      },
    },
  },
  plugins: [],
}
