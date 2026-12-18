import type { SVGProps } from 'react';

const shapes: Record<string, string[]> = {
  overview: ['M3 3h7v7H3z', 'M14 3h7v5h-7z', 'M14 12h7v9h-7z', 'M3 14h7v7H3z'],
  documents: ['M7 3h7l5 5v13H7z', 'M14 3v5h5', 'M10 13h6', 'M10 17h6'],
  analyst: ['M12 3v2', 'M12 19v2', 'M4.2 4.2l1.4 1.4', 'M18.4 18.4l1.4 1.4', 'M3 12h2', 'M19 12h2', 'M4.2 19.8l1.4-1.4', 'M18.4 5.6l1.4-1.4', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  explorer: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z', 'M8 7h8', 'M8 11h8'],
  compare: ['M6 3v12', 'M6 15l-3-3', 'M6 15l3-3', 'M18 21V9', 'M18 9l-3 3', 'M18 9l3 3', 'M10 7h4', 'M10 17h4'],
  insights: ['M9 18h6', 'M10 22h4', 'M8 14c-1.6-1.1-2.5-2.9-2.5-5a6.5 6.5 0 1 1 13 0c0 2.1-.9 3.9-2.5 5-.8.6-1.5 1.4-1.5 2h-5c0-.6-.7-1.4-1.5-2z', 'M12 2v2'],
  reports: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h8', 'M8 9h2'],
  evaluation: ['M9 2v6l-5 9a3 3 0 0 0 2.6 4.5h10.8A3 3 0 0 0 20 17l-5-9V2', 'M9 2h6', 'M8 14h8', 'M10 18h4'],
  admin: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.6 2.8-.2-.1a1.7 1.7 0 0 0-1.8.4h-.1l-3.1-.1v-.2a1.7 1.7 0 0 0-1.1-1.4h-.2l-1.4-2.8.2-.1a1.7 1.7 0 0 0 .4-1.8v-.2l1.6-2.7h.2a1.7 1.7 0 0 0 1.8-.4h.2l3.1.1v.2a1.7 1.7 0 0 0 1.1 1.4h.2z'],
  search: ['m21 21-4.4-4.4', 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z'],
  upload: ['M12 16V4', 'm7 9 5-5 5 5', 'M20 16.5v3A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5v-3'],
  arrow: ['M5 12h14', 'm13 6 6 6-6 6'],
  chevron: ['m9 18 6-6-6-6'],
  plus: ['M12 5v14', 'M5 12h14'],
  clock: ['M12 8v4l3 2', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z'],
  check: ['m5 12 4 4L19 6'],
  shield: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z', 'm9 12 2 2 4-4'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
};

export function Icon({ name, size = 20, strokeWidth = 1.8, ...props }: SVGProps<SVGSVGElement> & { name: string; size?: number; strokeWidth?: number }) {
  const paths = shapes[name] ?? shapes.documents;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {paths.map((path, index) => <path key={`${name}-${index}`} d={path} />)}
    </svg>
  );
}
