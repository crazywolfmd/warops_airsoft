/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  theme: {
    extend: {
      fontFamily: {
        'heading': ['Orbitron', 'sans-serif'],
        'body': ['Rajdhani', 'sans-serif'],
        'mono': ['JetBrains Mono', 'monospace'],
      },
      colors: {
        background: '#0f1115',
        panels: '#1a1d24',
        primary: {
          DEFAULT: '#00ff9c',
          glow: 'rgba(0, 255, 156, 0.4)',
          muted: 'rgba(0, 255, 156, 0.15)',
        },
        enemy: {
          DEFAULT: '#ff3b3b',
          glow: 'rgba(255, 59, 59, 0.4)',
        },
        ally: {
          DEFAULT: '#3ba4ff',
          glow: 'rgba(59, 164, 255, 0.4)',
        },
        neutral: '#ffd23b',
        'text-primary': '#ffffff',
        'text-secondary': '#a1a1aa',
        'text-disabled': '#52525b',
        'border-glow': 'rgba(0, 255, 156, 0.2)',
      },
      borderRadius: {
        lg: '0',
        md: '0',
        sm: '0',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 5px rgba(0, 255, 156, 0.4)' },
          '50%': { boxShadow: '0 0 20px rgba(0, 255, 156, 0.4), 0 0 30px rgba(0, 255, 156, 0.4)' },
        },
        'radar-sweep': {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'radar-sweep': 'radar-sweep 4s linear infinite',
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
