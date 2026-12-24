import type { SVGProps } from 'react';

export type IconName =
  | 'more'
  | 'media'
  | 'search'
  | 'close'
  | 'refresh'
  | 'settings'
  | 'tune'
  | 'pricing'
  | 'chevron-down'
  | 'chevron-right'
  | 'external'
  | 'copy'
  | 'check'
  | 'key'
  | 'info'
  | 'database'
  | 'sort'
  | 'sparkle'
  | 'cloud'
  | 'alert'
  | 'arrow-down'
  | 'arrow-up'
  | 'trash'
  | 'tag'
  | 'grid'
  | 'apps'
  | 'plus'
  | 'table'
  | 'share'
  | 'star'
  | 'arrow-up-circle';

const PATHS: Record<IconName, string> = {
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  media: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15.5 8h.1',
  search: 'M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6Zm4.9-.2L20.5 21',
  close: 'M6 6l12 12M18 6L6 18',
  refresh: 'M19 12a7 7 0 1 1-2.1-5M19 4v4h-4',
  settings:
    'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm8-3.2a8 8 0 0 0-.1-1.3l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2.2-1.3L15 2.8H9l-.4 2.7a8 8 0 0 0-2.2 1.3l-2.3-1-2 3.4 2 1.5a8 8 0 0 0 0 2.6l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2.2 1.3l.4 2.7h6l.4-2.7a8 8 0 0 0 2.2-1.3l2.3 1 2-3.4-2-1.5c.06-.44.1-.86.1-1.3Z',
  tune: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 4.5v5M10 14.5v5',
  pricing: 'M4 19V9M9.5 19V5M15 19v-6M20.5 19v-9',
  'chevron-down': 'M7 10l5 5 5-5',
  'chevron-right': 'M10 7l5 5-5 5',
  external: 'M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4',
  copy: 'M9 9V5.5A1.5 1.5 0 0 1 10.5 4h8A1.5 1.5 0 0 1 20 5.5v8a1.5 1.5 0 0 1-1.5 1.5H15M5.5 9h8A1.5 1.5 0 0 1 15 10.5v8A1.5 1.5 0 0 1 13.5 20h-8A1.5 1.5 0 0 1 4 18.5v-8A1.5 1.5 0 0 1 5.5 9Z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  key: 'M15 8.5a3.5 3.5 0 1 1-3.4 4.4L4 20.5h3l1.5-1.5v-2h2v-2h2l1.4-1.4A3.5 3.5 0 0 1 15 8.5Z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v.5m0 3.5v6',
  database: 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  sort: 'M4 7h11M4 12h8M4 17h5M17 8v9m0 0 3-3m-3 3-3-3',
  sparkle: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3ZM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15Z',
  cloud: 'M7 18h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1.4A4 4 0 0 0 7 18Z',
  alert: 'M12 8.5v5m0 3v.5M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
  'arrow-down': 'M12 5v14m0 0 6-6m-6 6-6-6',
  'arrow-up': 'M12 19V5m0 0 6 6m-6-6-6 6',
  trash: 'M4 7h16M9 7V4.5h6V7m-8 0 1 13h8l1-13',
  tag: 'M4 11V6a2 2 0 0 1 2-2h5l9 9-7 7-9-9Zm4-4h.5',
  grid: 'M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z',
  apps: 'M4 4h4v4H4V4Zm6 0h4v4h-4V4Zm6 0h4v4h-4V4ZM4 10h4v4H4v-4Zm6 0h4v4h-4v-4Zm6 0h4v4h-4v-4ZM4 16h4v4H4v-4Zm6 0h4v4h-4v-4Zm6 0h4v4h-4v-4Z',
  plus: 'M12 5v14M5 12h14',
  table: 'M4 5h16v14H4V5Zm0 5h16M4 14.5h16M9.5 5v14M15 5v14',
  share: 'M12 15V4m0 0L8.5 7.5M12 4l3.5 3.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13',
  star: 'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 17l-5.2 2.6 1-5.8L3.6 9.7l5.8-.8L12 3.6Z',
  'arrow-up-circle': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v8m0-8-3.5 3.5M12 8l3.5 3.5',
};

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 24, className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`ic ${className ?? ''}`}
      aria-hidden="true"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
