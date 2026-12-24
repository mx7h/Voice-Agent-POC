// The favicon as a component: a serving dome with a voice waveform. Keep in step with
// public/favicon.svg.
export default function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <g className="fill-brand-foreground">
        <circle cx="16" cy="7" r="1.75" />
        <path d="M5.5 21a10.5 10.5 0 0 1 21 0z" />
        <rect x="4" y="22.75" width="24" height="2.5" rx="1.25" />
      </g>
      <path
        d="M12 16.5v2M16 13.5v5M20 16.5v2"
        className="stroke-brand"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
