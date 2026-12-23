/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        emergency: '#D62828',
        navy: '#0B1F3A',
        teal: '#0E9AA7',
        safe: '#2E9E5B',
        amber: '#F4A100',
        surface: '#F6F8FB',
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      borderRadius: {
        card: '16px',
      },
      boxShadow: {
        soft: '0 4px 20px rgba(11, 31, 58, 0.06)',
        card: '0 2px 12px rgba(11, 31, 58, 0.07)',
      },
    },
  },
  plugins: [],
};
