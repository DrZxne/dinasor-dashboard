// One authored icon set: 24px grid, 1.75 stroke, round caps.
const P: Record<string, React.ReactNode> = {
  today: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  activity: <><path d="M4 12h4l2.5-6 3 12 2.5-6H20" /></>,
  team: <><circle cx="9" cy="9" r="3.2" /><path d="M3.5 19c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6" /><path d="M15.5 6.2a3 3 0 0 1 0 5.6M17 14.6c1.8.5 3 1.9 3.5 4.4" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v2.2M12 18.8V21M4.2 7.5l1.9 1.1M17.9 15.4l1.9 1.1M4.2 16.5l1.9-1.1M17.9 8.6l1.9-1.1" /><circle cx="12" cy="12" r="7" /></>,
  check: <><path d="m5 12.5 4.5 4.5L19 7.5" /></>,
  alert: <><path d="M12 4 3 20h18L12 4Z" /><path d="M12 10v4.5M12 17.3v.2" /></>,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  share: <><path d="M12 15V4M8 8l4-4 4 4" /><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  send: <><path d="M5 12h12M13 6l6 6-6 6" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  moon: <><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" /></>,
  auto: <><circle cx="12" cy="12" r="8" /><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16" fill="currentColor" stroke="none" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5Z" /></>,
  logout: <><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 8l-4 4 4 4M6 12h10" /></>,
  edit: <><path d="M5 19h4L19 9l-4-4L5 15v4Z" /><path d="m13 7 4 4" /></>,
  trash: <><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /></>,
  close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  chevron: <><path d="m10 6 6 6-6 6" /></>,
  refresh: <><path d="M19 12a7 7 0 1 1-2.1-5" /><path d="M19 4v4h-4" /></>,
  upload: <><path d="M12 16V5M7.5 9.5 12 5l4.5 4.5" /><path d="M5 19h14" /></>,
  image: <><rect x="4" y="5" width="16" height="14" rx="3" /><circle cx="9.5" cy="10" r="1.8" /><path d="m5 17 4.5-4.5 3 3 2.5-2.5L19 17" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  key: <><circle cx="8" cy="15" r="3.5" /><path d="m10.5 12.5 8-8M16 7l2 2M14 9l1.5 1.5" /></>,
  handoff: <><path d="M4 13h4l3 3h5a2 2 0 0 0 0-4h-3" /><path d="M8 13 11 9h5l4 4" /><path d="M4 19h16" /></>,
  instagram: <><rect x="4" y="4" width="16" height="16" rx="5" /><circle cx="12" cy="12" r="3.6" /><path d="M16.8 7.2v.1" /></>,
  x: <><path d="M5 5l14 14M19 5 5 19" /></>,
  tiktok: <><path d="M13 4v10.5a3.5 3.5 0 1 1-3.5-3.5" /><path d="M13 4c.4 2.6 2.2 4.3 5 4.5" /></>,
  snapchat: <><path d="M12 4.5c2.8 0 4.5 2 4.5 4.6v2.2l1.8-.4c.4.6 0 1.2-1.6 1.8.6 1.9 2 3.2 3.3 3.6-.4.8-1.7 1-2.7 1.2l-.5 1.4c-1.2-.3-2.4-.2-3.3.6-.6.5-1 .7-1.5.7s-.9-.2-1.5-.7c-.9-.8-2.1-.9-3.3-.6l-.5-1.4c-1-.2-2.3-.4-2.7-1.2 1.3-.4 2.7-1.7 3.3-3.6-1.6-.6-2-1.2-1.6-1.8l1.8.4V9.1C7.5 6.5 9.2 4.5 12 4.5Z" /></>,
};
export type IconName = keyof typeof P;
export function Icon({ name, size, className = "", label }: { name: string; size?: "sm"; className?: string; label?: string }) {
  return (
    <svg className={`ic ${size ?? ""} ${className}`} viewBox="0 0 24 24" aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label}>
      {P[name] ?? P.alert}
    </svg>
  );
}
