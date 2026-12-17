/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#030816',
          900: '#071126',
          850: '#0B1936',
          800: '#102247',
          700: '#1A3466'
        },
        electric: {
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB'
        },
        cyber: {
          400: '#22D3EE',
          500: '#06B6D4',
          600: '#0891B2'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Cairo', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Cairo', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      boxShadow: {
        glow: '0 0 32px -6px rgba(34, 211, 238, 0.35)',
        'glow-blue': '0 0 36px -8px rgba(37, 99, 235, 0.45)'
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' }
        },
        pulseRing: {
          '0%': { transform: 'scale(0.95)', opacity: '0.65' },
          '70%': { transform: 'scale(1.12)', opacity: '0' },
          '100%': { transform: 'scale(1.12)', opacity: '0' }
        },
        scanLine: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(400%)' }
        }
      },
      animation: {
        'float-slow': 'floatSlow 5s ease-in-out infinite',
        'pulse-ring': 'pulseRing 2.6s cubic-bezier(0.24, 0, 0.38, 1) infinite',
        'scan-line': 'scanLine 4s linear infinite'
      }
    }
  },
  plugins: []
};
