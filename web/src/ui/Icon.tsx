const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4 4',
  builder: 'M4 20 14 10M12 4l8 8M9 7l8 8',
  builds: 'M4 5h16v5H4zM4 14h16v5H4z',
  classes: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 20c1-4 4-6 8-6s7 2 8 6',
  database: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  theme: 'M12 3a9 9 0 0 1 0 18',
};

export type IconName = keyof typeof PATHS;

export function Icon({name, size = 22}: {name: IconName; size?: number}) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round">
      {name === 'theme' && <path d="M12 3a9 9 0 1 0 0 18Z" fill="currentColor" />}
      <path d={PATHS[name]} />
    </svg>
  );
}
