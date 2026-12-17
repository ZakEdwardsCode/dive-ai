interface BrandMarkProps {
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Dive's mark: one calm wave and a small surface dot.
 * Kept simple so it reads at 16px in the chat header and at 28px in welcome.
 */
export default function BrandMark({ size = 24, className, title }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path
        d="M3 14.4c1.7 0 1.7-1.6 3.4-1.6s1.7 1.6 3.4 1.6 1.7-1.6 3.4-1.6 1.7 1.6 3.4 1.6 1.7-1.6 3.4-1.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.6 18.1c1.4 0 1.4-1.2 2.8-1.2s1.4 1.2 2.8 1.2 1.4-1.2 2.8-1.2 1.4 1.2 2.8 1.2 1.4-1.2 2.8-1.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.45"
      />
      <circle cx="12" cy="7.6" r="2.1" fill="var(--accent, #0f7a69)" />
    </svg>
  );
}
