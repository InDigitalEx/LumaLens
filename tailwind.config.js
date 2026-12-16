/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "monospace"],
      },
      colors: {
        luma: {
          cyan: "#00F0FF",
          violet: "#9D4EDD",
          obsidian: "#090B10",
        },
      },
    },
  },
  plugins: [],
};
