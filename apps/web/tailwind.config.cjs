/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require("@dv/ui/tailwind-preset")],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
};
