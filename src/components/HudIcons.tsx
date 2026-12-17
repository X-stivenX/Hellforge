import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * COD Mobile style bullet + targeting reticle SVG for Primary Fire (+attack).
 */
export function BulletFireIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Outer partial reticle ticks */}
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="8.5" strokeOpacity="0.45" />
      {/* Stylized slanted bullet cartridge */}
      <path
        d="M10 16.5L13.5 13c1.5-1.5 2.5-3.8 2.5-5.5-1.7 0-4 1-5.5 2.5L7 13.5l3 3z"
        fill="currentColor"
        fillOpacity="0.85"
      />
      <path d="M6.2 14.3l3.5 3.5" />
    </svg>
  );
}

/**
 * Tactical ADS / Secondary Fire reticle SVG (+altattack).
 */
export function AltFireScopeIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </svg>
  );
}

/**
 * Radial Weapon Wheel selector icon for the ARMAS touch button.
 */
export function WeaponWheelIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.8" />
      <path d="M12 3v6M19.8 7.5l-5.2 3M19.8 16.5l-5.2-3M12 21v-6M4.2 16.5l5.2-3M4.2 7.5l5.2 3" />
    </svg>
  );
}
