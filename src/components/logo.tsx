/** The Repcraft "Plate R" mark: an R whose bowl is a weight plate. Same artwork as scripts/icon.svg. */
export function Logo({ size = 64, className, tile = true }: { size?: number; className?: string; tile?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} role="img" aria-label="Repcraft logo">
      <defs>
        <linearGradient id="rc-plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff7a3d" /><stop offset="1" stopColor="#ff2e63" /></linearGradient>
      </defs>
      {tile && <rect width="512" height="512" rx="115" fill="#0d0d11" />}
      <g transform="translate(256 256) scale(0.92) translate(-262 -256)">
        <rect x="128" y="104" width="72" height="304" rx="14" fill={tile ? "#ffffff" : "currentColor"} />
        <path d="M236 300 L330 408 h88 L318 292 Z" fill={tile ? "#ffffff" : "currentColor"} />
        <circle cx="286" cy="200" r="112" fill="url(#rc-plate)" />
        <circle cx="286" cy="200" r="78" fill="none" stroke="#0d0d11" strokeOpacity="0.28" strokeWidth="10" />
        <circle cx="286" cy="200" r="30" fill="#0d0d11" />
      </g>
    </svg>
  );
}
