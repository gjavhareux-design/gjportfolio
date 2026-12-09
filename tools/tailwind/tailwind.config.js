// Tailwind build for the homepage. Rebuild after changing classes in index.html:
//   python3 tools/build-css.py
module.exports = {
  content: ['./index.html'],
  theme: {
    extend: {
      colors: { ink: 'var(--ink)' },
      fontFamily: { sans: ['"Google Sans"', 'system-ui', 'sans-serif'] },
    },
  },
};
