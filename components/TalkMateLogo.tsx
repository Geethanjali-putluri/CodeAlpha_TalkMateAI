interface TalkMateLogoProps {
  showText?: boolean;
  compact?: boolean;
}

/**
 * Distinctive TalkMate AI brand mark using overlapping speech bubbles
 * in the indigo/violet brand palette.
 */
export function TalkMateLogo({ showText = true, compact = false }: TalkMateLogoProps) {
  const iconSize = compact ? 28 : 32;

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="tm-bubble-primary" x1="2" y1="4" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
          <linearGradient id="tm-bubble-secondary" x1="12" y1="12" x2="34" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
        {/* Back overlapping bubble */}
        <path
          d="M15.5 13C15.5 11.067 17.067 9.5 19 9.5H28.5C30.433 9.5 32 11.067 32 13V20.5C32 22.433 30.433 24 28.5 24H27L29.5 28.5L23.5 24H19C17.067 24 15.5 22.433 15.5 20.5V13Z"
          fill="url(#tm-bubble-secondary)"
          fillOpacity="0.9"
        />
        {/* Front overlapping bubble */}
        <path
          d="M4 9.5C4 7.567 5.567 6 7.5 6H18.5C20.433 6 22 7.567 22 9.5V17.5C22 19.433 20.433 21 18.5 21H12.5L6.5 25.5L8.7 21H7.5C5.567 21 4 19.433 4 17.5V9.5Z"
          fill="url(#tm-bubble-primary)"
        />
        {/* Clean dialogue bars inside primary bubble */}
        <rect x="8.5" y="11" width="9" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.95" />
        <rect x="8.5" y="15" width="5.5" height="2" rx="1" fill="#E0E7FF" fillOpacity="0.9" />
      </svg>
      {showText && (
        <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-50">
          TalkMate <span className="text-indigo-600 dark:text-indigo-400">AI</span>
        </span>
      )}
    </span>
  );
}
