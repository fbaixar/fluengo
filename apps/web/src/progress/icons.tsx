const paths = {
  calendar: 'M4 6h16v14H4zM8 3v4M16 3v4M4 10h16M9 15l2 2 4-4',
  spark: 'M13 2 4 14h7l-1 8 9-12h-7z',
  sprout: 'M12 21v-8M12 13c0-4 3-7 7-7 0 4-3 7-7 7ZM12 13C12 9 9 6 5 6c0 4 3 7 7 7Z',
  medal: 'M8 3h8l-2 6h-4zM12 12a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9',
};

export type ProgressIconName = keyof typeof paths;

export function ProgressIcon({ name }: { name: ProgressIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
