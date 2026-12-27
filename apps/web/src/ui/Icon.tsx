const paths = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  moon: 'M21 14A9 9 0 0 1 10 3a8 8 0 0 0 11 11Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  voz: 'M3 9h4l5-5v16l-5-5H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
  mudo: 'M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6',
  close: 'M5 5l14 14M5 19 19 5',
  down: 'M6 9l6 6 6-6',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
