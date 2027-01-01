/** The same four-tile mark is used by the header and the favicon. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
  return (
    <img src="/brand/houseparty-mark.svg" alt="" aria-hidden="true"
      width="64" height="64" className={`shrink-0 object-contain ${className}`} />
  );
}
