const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4 4',
  builder: 'M4 20 14 10M12 4l8 8M9 7l8 8',
  builds: 'M4 5h16v5H4zM4 14h16v5H4z',
  classes: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 20c1-4 4-6 8-6s7 2 8 6',
  database: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  theme: 'M12 3a9 9 0 0 1 0 18',
  down: 'm5 9 7 7 7-7',
  back: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  menu: 'M4 5h16v14H4zM9.5 5v14',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  download: 'M12 4v10M7.5 10 12 14.5 16.5 10M5 19h14',
  minus: 'M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  edit: 'M4 20h4L19 9l-4-4L4 16ZM13 7l4 4',
  undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  redo: 'm16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h4',
  warning: 'M12 4 2.5 20h19ZM12 10v4.5M12 17.2v.1',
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
