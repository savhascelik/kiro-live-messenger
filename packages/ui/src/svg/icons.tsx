import type { ReactNode } from 'react';

function Icon({ children, size = 14 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      className="klm-icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const NudgeIcon = () => (
  <Icon>
    <path d="M2 8 L5 4 L8 12 L11 4 L14 8" />
  </Icon>
);
export const SendIcon = () => (
  <Icon>
    <path d="M2 8 H13 M9 4 L13 8 L9 12" />
  </Icon>
);
export const SearchIcon = () => (
  <Icon>
    <circle cx="7" cy="7" r="4" />
    <path d="M10 10 L14 14" />
  </Icon>
);
export const GearIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="2.4" />
    <path d="M8 1.5 V3.5 M8 12.5 V14.5 M1.5 8 H3.5 M12.5 8 H14.5 M3.4 3.4 L4.8 4.8 M11.2 11.2 L12.6 12.6 M12.6 3.4 L11.2 4.8 M4.8 11.2 L3.4 12.6" />
  </Icon>
);
export const PlusIcon = () => (
  <Icon>
    <path d="M8 3 V13 M3 8 H13" />
  </Icon>
);
export const BlockIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M4 12 L12 4" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="M4 4 L12 12 M12 4 L4 12" />
  </Icon>
);
export const ChevronIcon = ({ open }: { open: boolean }) => (
  <Icon size={10}>
    <path d={open ? 'M3 6 L8 11 L13 6' : 'M6 3 L11 8 L6 13'} />
  </Icon>
);
