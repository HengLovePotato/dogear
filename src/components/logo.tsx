/** A book with its top corner folded down and a ribbon marker: a dog-ear. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="5" y="3" width="22" height="26" rx="3" fill="#f8f5ef" />
      <path d="M27 3v9l-9-9z" fill="#4a1322" />
      <path d="M18 3l9 9h-6a3 3 0 0 1-3-3z" fill="#c9bfae" />
      <path d="M10 3h5v13l-2.5-2-2.5 2z" fill="#b8415c" />
      <path d="M9 21h14M9 24.5h10" stroke="#9a8f7e" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
