const paths = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  moon: 'M21 14A9 9 0 0 1 10 3a8 8 0 0 0 11 11Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  voz: 'M3 9h4l5-5v16l-5-5H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
  mudo: 'M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6',
  close: 'M5 5l14 14M5 19 19 5',
  down: 'M6 9l6 6 6-6',
  trilha:
    'M7 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7 7h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10M21 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  praticar: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2',
  historia: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  ninho: 'M2 13h20c-1 5-5 8-10 8S3 18 2 13Zm6 0c0-6 2-9 4-9s4 3 4 9',
  ranking: 'M8 3h8v4a4 4 0 0 1-8 0V3Zm0 1H5v2a3 3 0 0 0 3 3m8-5h3v2a3 3 0 0 1-3 3m-4 4v5m-4 1h8',
  perfil: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c1-5 4-7 8-7s7 2 8 7',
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
