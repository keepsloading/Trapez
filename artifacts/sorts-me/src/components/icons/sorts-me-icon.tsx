import type { SVGProps } from 'react';

export function SortsMeIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width="100%"
      height="100%"
      className={className}
      {...props}
    >
      <defs>
        <radialGradient id="sm-bg" cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#0a0d36" />
          <stop offset="100%" stopColor="#00011B" />
        </radialGradient>
        <linearGradient id="sm-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.7)" />
        </linearGradient>
        <filter id="sm-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* #00011B Canvas Base with Squircle Corners */}
      <rect width="512" height="512" rx="116" fill="#00011B" />
      <rect width="512" height="512" rx="116" fill="url(#sm-bg)" />

      {/* Subtle Wireframe Outer Border */}
      <rect x="10" y="10" width="492" height="492" rx="106" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2.5" />

      {/* Inverted Trapezium Budget Ring (Inactive Track) */}
      <polygon
        points="96,112 416,112 360,400 152,400"
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="26"
        strokeLinejoin="round"
      />

      {/* Active Budget / Spending Arc (White Progress Stroke) */}
      <polygon
        points="96,112 416,112 360,400 152,400"
        fill="none"
        stroke="url(#sm-stroke)"
        strokeWidth="26"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="100"
        strokeDasharray="100"
        strokeDashoffset="36"
        filter="url(#sm-glow)"
      />

      {/* "Sorts Me" Transaction Layers (Sorted Funnel) */}
      <rect x="176" y="208" width="160" height="18" rx="9" fill="#FFFFFF" />
      <rect x="196" y="254" width="120" height="18" rx="9" fill="rgba(255,255,255,0.75)" />
      <rect x="216" y="300" width="80" height="18" rx="9" fill="rgba(255,255,255,0.45)" />

      {/* Downward Sort Direction Indicator */}
      <path
        d="M242,342 L256,356 L270,342"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.8"
      />
    </svg>
  );
}
