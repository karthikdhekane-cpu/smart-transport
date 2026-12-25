'use client';

import { GPSPosition } from '../../types';

interface BreadcrumbTrailProps {
  history: GPSPosition[];
  showHistory?: boolean;
  color?: string;
  className?: string;
}

export default function BreadcrumbTrail({
  history,
  showHistory = false,
  color = '#A855F7',
  className,
}: BreadcrumbTrailProps) {
  if (!showHistory || !history || history.length < 2) {
    return null;
  }

  const pathData = history.map(({ lng, lat }, index) =>
    `${index === 0 ? 'M' : 'L'} ${lng} ${lat}`
  ).join(' ');

  return (
    <path
      d={pathData}
      stroke={color}
      strokeWidth="2"
      fill="none"
      strokeOpacity="0.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    />
  );
}
