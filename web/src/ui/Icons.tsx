// Line icons drawn for this app, 20px on a 24 grid, stroke follows the text colour.
import type { SVGProps } from 'react';

function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const Close = () => <Icon><path d="M6 6l12 12M18 6 6 18" /></Icon>;
export const Check = () => <Icon><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>;
export const Plus = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const Play = () => <Icon><path d="M8 5.5v13l10-6.5-10-6.5Z" /></Icon>;
export const Edit = () => <Icon><path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" /></Icon>;
export const Copy = () => <Icon><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></Icon>;
export const Trash = () => <Icon><path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8l1-12M9 7V4.8A.8.8 0 0 1 9.8 4h4.4a.8.8 0 0 1 .8.8V7" /></Icon>;
export const Lock = () => <Icon><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></Icon>;
export const Unlock = () => <Icon><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5" /></Icon>;
export const Next = () => <Icon><path d="M5 12h13M13 6l6 6-6 6" /></Icon>;
export const Back = () => <Icon><path d="M19 12H6M11 6l-6 6 6 6" /></Icon>;
export const Users = () => <Icon><circle cx="9" cy="9" r="3.4" /><path d="M2.8 19.5c1-3 3.4-4.6 6.2-4.6s5.2 1.6 6.2 4.6" /><path d="M15.5 5.8a3.3 3.3 0 0 1 0 6.4M17.5 14.9c1.8.6 3.1 2 3.7 4.6" /></Icon>;
export const Trophy = () => <Icon><path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></Icon>;
export const External = () => <Icon><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></Icon>;
export const Info = () => <Icon><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></Icon>;
export const Refresh = () => <Icon><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" /></Icon>;
export const Bot = () => <Icon><rect x="5" y="8" width="14" height="11" rx="3" /><path d="M12 4v4M9.5 13h.01M14.5 13h.01M9.5 16h5" /></Icon>;
export const Phone = () => <Icon><rect x="7" y="2.8" width="10" height="18.4" rx="2.2" /><path d="M11 18h2" /></Icon>;
export const Stop = () => <Icon><rect x="6" y="6" width="12" height="12" rx="2" /></Icon>;
export const Wifi = () => <Icon><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a4.8 4.8 0 0 1 6.4 0M12 19.5h.01" /></Icon>;
