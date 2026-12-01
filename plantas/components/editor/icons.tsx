/* Ícones do editor (traço e preenchimento simples, 24×24). Decorativos: o nome vai sempre no botão ou em aria-label. */

const PATHS: Record<string, React.ReactNode> = {
  ver: <path d="M5 2.5l14 8.2-6.1 1.8-3 6.9z" fill="currentColor" />,
  escala: (
    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 17L17 3l4 4L7 21z" />
      <path d="M7 13l2 2M10 10l1.5 1.5M13 7l2 2" />
    </g>
  ),
  divisoes: <path d="M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z" fill="currentColor" />,
  portas: <path d="M3 21h18M6 21V5M6 5a14 14 0 0 1 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  moveis: (
    <path
      d="M5 7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3h-2a2 2 0 0 0-2 2v1H9v-1a2 2 0 0 0-2-2H5zM2 12a2 2 0 0 1 4 0v3h12v-3a2 2 0 0 1 4 0v6H2z"
      fill="currentColor"
    />
  ),
  obra: (
    <g fill="currentColor">
      <path d="M4 15a8 8 0 0 1 16 0z" />
      <rect x="2" y="15" width="20" height="3" rx="1.5" />
      <rect x="11" y="5" width="2" height="5" rx="1" fill="var(--glass, #fff)" opacity=".5" />
    </g>
  ),
  camadas: <path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  undo: <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  redo: <path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  plus: <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  minus: <path d="M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  expand: <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  close: <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  lock: <path d="M7 10V7a5 5 0 0 1 10 0v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zm2 0h6V7a3 3 0 0 0-6 0z" fill="currentColor" />,
  logo: (
    <g fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 3v9h9M3 14h5" />
    </g>
  ),
  trash: (
    <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
    </g>
  ),
  compare: <path d="M4 5h7v14H4zM13 5h7v14h-7z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />,
};

export function Icon({ name, size = 22, className }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {PATHS[name]}
    </svg>
  );
}
