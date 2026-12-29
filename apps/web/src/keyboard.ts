// Nomes de teclas e o que recebe foco: não são texto da interface.
export const keys = {
  right: 'ArrowRight',
  left: 'ArrowLeft',
  first: 'Home',
  last: 'End',
  close: 'Escape',
} as const;

export const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
