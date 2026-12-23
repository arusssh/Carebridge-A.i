import React from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  showTagline?: boolean;
  knockoutColor?: string;
  wordmarkStyle?: React.CSSProperties;
  className?: string;
}

const SIZE_DIMENSIONS = {
  sm: { width: 29, height: 26, textSize: 'var(--step-small, 1rem)' },
  md: { width: 36, height: 32, textSize: 'var(--step-body, 1.1875rem)' },
  lg: { width: 47, height: 42, textSize: '1.375rem' },
  xl: { width: 59, height: 52, textSize: '1.75rem' }
};

/**
 * Interlocking C + B CareBridge monogram adapted from the founder emblem
 * in the site's clinical forest + emerald palette and Schibsted Grotesk wordmark.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'dark',
  size = 'md',
  showWordmark = true,
  showTagline = false,
  knockoutColor,
  wordmarkStyle,
  className = ''
}) => {
  const dims = SIZE_DIMENSIONS[size];
  const isDark = variant === 'dark';

  const bColor = isDark ? '#f4f7f5' : '#0c2920';
  const cColor = isDark ? '#34d399' : '#059669';
  const seamColor = knockoutColor ?? (isDark ? '#0c2920' : '#ffffff');
  const wordColor = isDark ? '#f4f7f5' : '#0c2920';
  const taglineColor = isDark ? '#9ab8aa' : '#475569';

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <svg
        width={dims.width}
        height={dims.height}
        viewBox="2 4 54 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Architectural B spine, slab serifs, and asymmetric upper/lower bowls */}
        <path
          d="M 14 8 L 36 8 C 44.5 8 48.5 12.2 48.5 17.8 C 48.5 23.4 44.5 27.5 36 27.5 L 22 27.5 M 22 8 L 22 48 M 14 48 L 37.5 48 C 47 48 51.5 43.2 51.5 37.75 C 51.5 32.2 47 27.5 37.2 27.5"
          stroke={bColor}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Clean weave separation where the bridging C crosses the B stem */}
        <path
          d="M 33.5 18 C 28.5 12.8 18 12.5 11.2 17.8 C 4.8 22.8 4.8 33.2 11.2 38.2 C 18 43.5 28.5 43.2 33.5 38"
          stroke={seamColor}
          strokeWidth="8.6"
          strokeLinecap="round"
        />
        {/* Sweeping interlocking C emblem with inward clinical terminals */}
        <path
          d="M 33.5 18 C 28.5 12.8 18 12.5 11.2 17.8 C 4.8 22.8 4.8 33.2 11.2 38.2 C 18 43.5 28.5 43.2 33.5 38"
          stroke={cColor}
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M 33.5 18 L 29.8 18.8 M 33.5 38 L 30.2 36.2"
          stroke={cColor}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            className="font-extrabold tracking-tight"
            style={{
              color: wordColor,
              fontSize: dims.textSize,
              letterSpacing: '-0.03em',
              ...wordmarkStyle
            }}
          >
            CareBridge
          </span>
          <span
            className="font-normal italic"
            style={{
              color: taglineColor,
              fontSize: size === 'sm' ? '0.625rem' : '0.6875rem',
              lineHeight: 1.15,
              marginTop: '1px',
              letterSpacing: '0.01em'
            }}
          >
            By SyntaxError
          </span>
          {showTagline && (
            <span
              className="mt-1 font-medium"
              style={{
                color: taglineColor,
                fontSize: '0.72rem'
              }}
            >
              Post-Discharge Validation &amp; Recovery
            </span>
          )}
        </span>
      )}
    </span>
  );
};

export default BrandLogo;
