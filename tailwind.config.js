/** @type {import('tailwindcss').Config} */

export default {
  content: ["./src/**/*.{html,js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#0B1020",
        surface: "#111827",
        accent: "#00D4FF",
        "accent-secondary": "#7C3AED",
        foreground: "#FFFFFF",
        "muted-foreground": "#94A3B8",
      },
    },
  },
};
