import React from 'react';
import { CandyColor, LevelObjective } from '../game/types';

interface ObjectiveIconProps {
  objective: LevelObjective;
  size?: number;
  className?: string;
}

export function getObjectiveShortTag(objective: LevelObjective): string {
  switch (objective.type) {
    case 'jelly':
      return 'Jelly';
    case 'frosting':
      return 'Frosting';
    case 'licorice':
      return 'Locks';
    case 'striped':
      return 'Striped';
    case 'special':
      return 'Specials';
    case 'score':
      return 'Score';
    case 'collect': {
      if (!objective.candyColor) return 'Candy';
      if (objective.candyColor === 'orange') return 'Pink';
      return objective.candyColor.charAt(0).toUpperCase() + objective.candyColor.slice(1);
    }
  }
}

export function formatObjectiveRemaining(objective: LevelObjective, remaining: number): string {
  if (remaining <= 0) return '0';
  if (objective.type === 'score' && remaining >= 1000) {
    const k = remaining / 1000;
    return k >= 10 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return remaining.toLocaleString();
}

const CandyShapeSvg: React.FC<{ color: CandyColor; uid: string }> = ({ color, uid }) => {
  switch (color) {
    case 'red':
      // Glossy Cherry-Red Curved Jelly Bean
      return (
        <>
          <defs>
            <linearGradient id={`red-body-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff5e78" />
              <stop offset="45%" stopColor="#e80029" />
              <stop offset="100%" stopColor="#94001a" />
            </linearGradient>
          </defs>
          <path
            d="M14 14 C22 7 35 12 36 22 C37 31 39 36 33 41 C27 46 15 41 12 31 C9 23 8 18 14 14 Z"
            fill={`url(#red-body-${uid})`}
            stroke="#ffb3c1"
            strokeWidth="2.2"
          />
          <path
            d="M17 17 C22 14 28 17 29 24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.82"
          />
          <circle cx="31" cy="31" r="2.2" fill="#ffffff" opacity="0.6" />
        </>
      );

    case 'orange':
      // Glossy Hot-Pink Oval Lozenge
      return (
        <>
          <defs>
            <radialGradient id={`pink-body-${uid}`} cx="36%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#ff8fd1" />
              <stop offset="45%" stopColor="#ff1282" />
              <stop offset="100%" stopColor="#a30052" />
            </radialGradient>
          </defs>
          <ellipse
            cx="24"
            cy="24"
            rx="14"
            ry="18.5"
            fill={`url(#pink-body-${uid})`}
            stroke="#ffc4e4"
            strokeWidth="2.2"
          />
          <ellipse
            cx="19.5"
            cy="15.5"
            rx="4.2"
            ry="7.5"
            transform="rotate(-16 19.5 15.5)"
            fill="#ffffff"
            opacity="0.72"
          />
          <circle cx="28" cy="34" r="2.2" fill="#ffd6ec" opacity="0.55" />
        </>
      );

    case 'yellow':
      // Glossy Golden-Yellow Lemon Drop Diamond
      return (
        <>
          <defs>
            <linearGradient id={`yel-body-${uid}`} x1="0.2" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#fff48f" />
              <stop offset="45%" stopColor="#ffc400" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <path
            d="M24 5 C29 12 39 18 39 24 C39 30 29 36 24 43 C19 36 9 30 9 24 C9 18 19 12 24 5 Z"
            fill={`url(#yel-body-${uid})`}
            stroke="#fff7b8"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M24 11 C20 15 15 19 15 23.5"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="28.5" cy="29.5" r="2.2" fill="#fffbeb" opacity="0.65" />
        </>
      );

    case 'green':
      // Glossy Bright-Lime Cushion Square
      return (
        <>
          <defs>
            <linearGradient id={`grn-body-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#86ff61" />
              <stop offset="48%" stopColor="#1ee008" />
              <stop offset="100%" stopColor="#0b8500" />
            </linearGradient>
          </defs>
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="10"
            fill={`url(#grn-body-${uid})`}
            stroke="#ccffbd"
            strokeWidth="2.4"
          />
          <rect
            x="12"
            y="12"
            width="24"
            height="24"
            rx="6"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.4"
            opacity="0.35"
          />
          <path
            d="M13 15 C16 11.5 23 11.5 29 12"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.82"
          />
        </>
      );

    case 'blue':
      // Glossy Sky-Blue Lollipop Sphere
      return (
        <>
          <defs>
            <radialGradient id={`blu-body-${uid}`} cx="34%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#8ce4ff" />
              <stop offset="48%" stopColor="#0090ff" />
              <stop offset="100%" stopColor="#0044b8" />
            </radialGradient>
          </defs>
          <circle
            cx="24"
            cy="24"
            r="17.5"
            fill={`url(#blu-body-${uid})`}
            stroke="#bae6fd"
            strokeWidth="2.2"
          />
          <path
            d="M14 18 C16 12 22 10 27 11"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.6"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx="31" cy="31" r="2.6" fill="#e0f2fe" opacity="0.65" />
        </>
      );

    case 'purple':
      // Glossy 7-Berry Royal-Purple Grape Cluster
      return (
        <>
          <defs>
            <radialGradient id={`pur-body-${uid}`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#df9eff" />
              <stop offset="52%" stopColor="#8e14ff" />
              <stop offset="100%" stopColor="#4c069e" />
            </radialGradient>
          </defs>
          {[
            [24, 13],
            [15, 19],
            [33, 19],
            [24, 24],
            [15, 30],
            [33, 30],
            [24, 36],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle
                cx={cx}
                cy={cy}
                r="7.4"
                fill={`url(#pur-body-${uid})`}
                stroke="#e9d5ff"
                strokeWidth="1.5"
              />
              <circle cx={cx - 2.3} cy={cy - 2.4} r="2.1" fill="#ffffff" opacity="0.72" />
            </g>
          ))}
        </>
      );
  }
};

export const ObjectiveIcon: React.FC<ObjectiveIconProps> = ({
  objective,
  size = 34,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={`shrink-0 drop-shadow-[0_2px_4px_rgba(65,10,45,0.45)] ${className}`}
      aria-hidden="true"
    >
      {objective.type === 'collect' && (
        <CandyShapeSvg color={objective.candyColor || 'red'} uid={uid} />
      )}

      {objective.type === 'jelly' && (
        <>
          <defs>
            <linearGradient id={`jelly-bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c4f1ff" />
              <stop offset="45%" stopColor="#7c8cff" />
              <stop offset="100%" stopColor="#5b21b6" />
            </linearGradient>
          </defs>
          <rect
            x="6"
            y="6"
            width="36"
            height="36"
            rx="10"
            fill={`url(#jelly-bg-${uid})`}
            stroke="#e0f2fe"
            strokeWidth="2.8"
          />
          <rect
            x="11"
            y="11"
            width="26"
            height="26"
            rx="6"
            fill="#ffffff"
            fillOpacity="0.22"
            stroke="#ffffff"
            strokeOpacity="0.55"
            strokeWidth="1.5"
          />
          <path
            d="M12 16 C15 11.5 23 11 31 12"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.4"
            strokeLinecap="round"
            opacity="0.9"
          />
          <path
            d="M32 25 L33.4 28.6 L37 30 L33.4 31.4 L32 35 L30.6 31.4 L27 30 L30.6 28.6 Z"
            fill="#ffffff"
            opacity="0.92"
          />
        </>
      )}

      {objective.type === 'frosting' && (
        <>
          <defs>
            <linearGradient id={`frost-base-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <radialGradient id={`frost-cream-${uid}`} cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#e5c199" />
            </radialGradient>
          </defs>
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="9"
            fill={`url(#frost-base-${uid})`}
            stroke="#fde68a"
            strokeWidth="2.4"
          />
          <circle
            cx="24"
            cy="24"
            r="13.5"
            fill={`url(#frost-cream-${uid})`}
            stroke="#d97706"
            strokeWidth="1.6"
          />
          <circle
            cx="24"
            cy="24"
            r="8.5"
            fill="none"
            stroke="#d6b289"
            strokeWidth="2.2"
          />
          <circle cx="24" cy="24" r="4.6" fill="#ef4444" stroke="#fecaca" strokeWidth="1.2" />
          <circle cx="22.6" cy="22.4" r="1.4" fill="#ffffff" opacity="0.85" />
        </>
      )}

      {objective.type === 'licorice' && (
        <>
          <defs>
            <radialGradient id={`lock-candy-${uid}`} cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="60%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </radialGradient>
          </defs>
          <rect
            x="6"
            y="6"
            width="36"
            height="36"
            rx="9"
            fill="#271236"
            stroke="#c084fc"
            strokeWidth="2.2"
          />
          <circle cx="24" cy="24" r="12.5" fill={`url(#lock-candy-${uid})`} />
          <path
            d="M11 11 L37 37 M37 11 L11 37"
            stroke="#120918"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M11 11 L37 37 M37 11 L11 37"
            stroke="#4c1d57"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="24" cy="24" r="4.2" fill="#1e1029" stroke="#f5d0fe" strokeWidth="1.4" />
        </>
      )}

      {objective.type === 'striped' && (
        <>
          <defs>
            <radialGradient id={`stripe-orb-${uid}`} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#ff7ab8" />
              <stop offset="50%" stopColor="#ec1879" />
              <stop offset="100%" stopColor="#880946" />
            </radialGradient>
            <clipPath id={`stripe-clip-${uid}`}>
              <circle cx="24" cy="24" r="17.5" />
            </clipPath>
          </defs>
          <circle cx="24" cy="24" r="17.5" fill={`url(#stripe-orb-${uid})`} />
          <g clipPath={`url(#stripe-clip-${uid})`}>
            <rect x="4" y="11" width="40" height="4.6" fill="#ffffff" opacity="0.92" />
            <rect x="4" y="21.7" width="40" height="4.6" fill="#ffffff" opacity="0.92" />
            <rect x="4" y="32.4" width="40" height="4.6" fill="#ffffff" opacity="0.92" />
          </g>
          <circle
            cx="24"
            cy="24"
            r="17.5"
            fill="none"
            stroke="#ffd6ec"
            strokeWidth="2.4"
          />
          <path
            d="M14 14 C17 10.5 22 9.5 26 10"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinecap="round"
            opacity="0.85"
          />
        </>
      )}

      {objective.type === 'special' && (
        <>
          <defs>
            <radialGradient id={`cb-body-${uid}`} cx="34%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#7a4526" />
              <stop offset="55%" stopColor="#42200e" />
              <stop offset="100%" stopColor="#1f0d05" />
            </radialGradient>
          </defs>
          <circle
            cx="24"
            cy="24"
            r="17.5"
            fill={`url(#cb-body-${uid})`}
            stroke="#fde68a"
            strokeWidth="2.4"
          />
          <circle cx="17" cy="16" r="2.7" fill="#ff2e63" />
          <circle cx="27" cy="14" r="2.6" fill="#38bdf8" />
          <circle cx="33" cy="22" r="2.7" fill="#4ade80" />
          <circle cx="24" cy="24" r="3" fill="#facc15" />
          <circle cx="14" cy="26" r="2.6" fill="#c084fc" />
          <circle cx="20" cy="34" r="2.6" fill="#fb923c" />
          <circle cx="30" cy="32" r="2.7" fill="#ff4da6" />
          <circle cx="18" cy="13" r="1.4" fill="#ffffff" opacity="0.7" />
        </>
      )}

      {objective.type === 'score' && (
        <>
          <defs>
            <linearGradient id={`star-gold-${uid}`} x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#fff7a8" />
              <stop offset="48%" stopColor="#ffbf00" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <path
            d="M24 5.5 L29.4 16.8 L41.8 18.5 L32.8 27.2 L35 39.5 L24 33.6 L13 39.5 L15.2 27.2 L6.2 18.5 L18.6 16.8 Z"
            fill={`url(#star-gold-${uid})`}
            stroke="#fffbeb"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M24 10.5 L21.4 17.6 L13.5 19"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.85"
          />
        </>
      )}
    </svg>
  );
};
