/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#07111f',
          900: '#0b1b2d',
          800: '#12283f',
          700: '#1b3a57',
        },
        teal: {
          50: '#eefdfa',
          100: '#d4f8f1',
          500: '#0aa88f',
          600: '#088b78',
          700: '#076e60',
        },
      },
      boxShadow: {
        card: '0 12px 30px rgba(15, 23, 42, 0.08)',
      },
      borderRadius: {
        xl: '1rem',
      },
    },
  },
  plugins: [],
}
