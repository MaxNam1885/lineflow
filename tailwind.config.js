/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0c1b33',
        brand: '#2563eb',
        canvas: '#f6f8fb',
        chrome: '#eef2f7',
        ink: '#13233a',
        line: '#d8e1ec',
        signal: '#0f8fb5',
      },
    },
  },
  plugins: [],
}
