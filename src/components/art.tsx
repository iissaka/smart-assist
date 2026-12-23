/** Illustrations originales du projet. Décoratives : toujours accompagnées d'un texte. */

export function Robot({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <path d="M32 8v8" stroke="var(--color-brand-dark)" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="32" cy="7" r="4.2" fill="var(--color-brand)" />
      <rect x="3" y="29" width="10" height="16" rx="5" fill="var(--color-brand-dark)" /><rect x="51" y="29" width="10" height="16" rx="5" fill="var(--color-brand-dark)" />
      <rect x="8" y="14" width="48" height="44" rx="20" fill="var(--color-brand)" />
      <rect x="14.5" y="23.5" width="35" height="26" rx="13" fill="#fff" />
      <circle cx="25" cy="35" r="3.6" fill="#3a1216" /><circle cx="39" cy="35" r="3.6" fill="#3a1216" />
      <path d="M27.5 41.5q4.500 3.800 9 0" stroke="#3a1216" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export const Success = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 200 110" aria-hidden className={className}>
    <circle cx="100" cy="55" r="40" fill="#e10512" /><path d="m82 56 13 13 24-27" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <g strokeWidth="4.500" strokeLinecap="round"><path d="m40 22 5 5M30 50h8M152 24l6-7M162 52l8-2" stroke="#e10512" /><path d="m48 84-6 6M24 34l3 5M156 82l7 5M176 32l-5 4" stroke="#f4a3a8" /><path d="m54 12 2 6M144 12l-1 5M30 72l6-2M172 68l-6-1" stroke="#ffb92e" /></g>
  </svg>
);
