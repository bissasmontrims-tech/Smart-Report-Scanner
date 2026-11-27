/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4ff', 100: '#d9e6ff', 200: '#bcd3ff', 300: '#8eb6ff', 400: '#5990ff',
          500: '#3b6df5', 600: '#2a4fe0', 700: '#2440b5', 800: '#1e3a8a', 900: '#172554',
        },
      },
    },
  },
  plugins: [],
};
