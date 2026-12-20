export default function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#7c3aed" />
      <path
        d="M19 25 V37 Q19 49 32 49 Q44 49 46 39"
        fill="none"
        stroke="#fff6fb"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <circle cx="19" cy="16" r="3.8" fill="#c6f432" />
      <path
        d="M38 27 Q42.5 22 47 27"
        fill="none"
        stroke="#ff5fa2"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
