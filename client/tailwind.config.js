/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // RoadSense brand colours — can be refined in later milestones
        brand: {
          50: '#eff6ff',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
        },
        danger: '#dc2626',
        warning: '#d97706',
        success: '#16a34a',
      },
    },
  },
  plugins: [],
};
