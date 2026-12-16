interface BrandMarkProps {
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Dive's mark: a single point of light with three returning echoes.
 * Built inline so it stays crisp, themeable and dependency-free.
 */
export default function BrandMark({ size = 28, className, title }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={className}
      fill="none"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <circle cx="8.6" cy="22.6" r="3.05" fill="var(--aqua, #7ff0cf)" />
      <path
        d="M7.2 15.6c4.9-.5 8.9 1.4 11.2 5.3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M6.3 10.3c7.8-.8 14.6 2.3 18 8.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path
        d="M7.5 5.5c10.3-.9 19 3 23.1 10.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.4"
      />
    </svg>
  );
}
