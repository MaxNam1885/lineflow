/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0c1b33',
        brand: '#2563eb',
      },
    },
  },
  plugins: [],
}
