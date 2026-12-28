/** @type {import('tailwindcss').Config} */
function withOpacity(variableName) {
  return ({ opacityValue }) => {
    if (opacityValue !== undefined) {
      return `color-mix(in srgb, var(${variableName}) calc(${opacityValue} * 100%), transparent)`;
    }
    return `var(${variableName})`;
  };
}

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['class', '[data-theme$="dark"]'],
  theme: {
    extend: {
      colors: {
        background: withOpacity('--background'),
        surface: {
          DEFAULT: withOpacity('--surface'),
          hover: withOpacity('--surface-hover'),
          active: withOpacity('--surface-active'),
        },
        border: withOpacity('--border'),
        'text-primary': withOpacity('--text-primary'),
        'text-secondary': withOpacity('--text-secondary'),
        'text-muted': withOpacity('--text-muted'),
        accent: {
          DEFAULT: withOpacity('--accent'),
          hover: withOpacity('--accent-hover'),
          solid: withOpacity('--accent'),
        },
        'on-accent': withOpacity('--on-accent'),
        danger: withOpacity('--danger'),
        success: withOpacity('--success'),
        warning: withOpacity('--warning'),
      },
      // Filled buttons can be lighter than accent text and icons.
      backgroundColor: {
        accent: {
          DEFAULT: withOpacity('--accent-fill'),
          hover: withOpacity('--accent-fill-hover'),
        },
      },
      fontFamily: {
        sans: ['var(--font-sans, Inter)', 'Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      spacing: {
        '1': '4px',
        '2': '8px',
        '3': '12px',
        '4': '16px',
        '5': '20px',
        '6': '24px',
        '8': '32px',
      },
      borderRadius: {
        sm: 'var(--radius-sm, 4px)',
        DEFAULT: 'var(--radius, 6px)',
        md: 'var(--radius-md, 8px)',
        lg: 'var(--radius-lg, 10px)',
        xl: 'var(--radius-xl, 12px)',
      },
    },
  },
  plugins: [],
};
