/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        nexus: {
          900: '#0B0F19',
          800: '#111827',
          700: '#1F2937',
          blue: '#3B82F6',
          accent: '#8B5CF6'
        }
      }
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
}
