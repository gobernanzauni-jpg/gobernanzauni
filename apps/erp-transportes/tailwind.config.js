/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          950: '#4F0E0A',
          900: '#6D140F',
          800: '#7B2D2D',
          700: '#943636',
          600: '#B03D3D',
          200: '#EBC9C9',
          100: '#F7E4E4',
          50: '#FDF2F2',
        },
        surface: {
          bg: '#FAF9F7',
          card: '#FFFFFF',
          muted: '#F3F0EC',
          border: '#E5E0D8',
        },
      },
    },
  },
  plugins: [],
};
