import React from 'react';
import { CLUSTER_CATALOG } from '../shared/framework.ts';
import { resolveClusterFromCode } from '../shared/scoringEngine.ts';

interface TypeEmblemProps {
  code: string;
  size?: number;
  className?: string;
}

export const TypeEmblem: React.FC<TypeEmblemProps> = ({ code, size = 56, className = '' }) => {
  const clean = code.toUpperCase().padEnd(6, 'O').slice(0, 6);
  const clusterId = resolveClusterFromCode(clean);
  const accent = CLUSTER_CATALOG[clusterId].accentHex;

  // Deterministic bit flags from 6 letters
  const b0 = clean[0] === 'O';
  const b1 = clean[1] === 'A';
  const b2 = clean[2] === 'L';
  const b3 = clean[3] === 'S';
  const b4 = clean[4] === 'D';
  const b5 = clean[5] === 'V';

  // Build 6 radial axis points reflecting the 6 dimension poles
  const cx = 32;
  const cy = 32;
  const flags = [b0, b1, b2, b3, b4, b5];
  const points = flags.map((isPoleA, idx) => {
    const angle = (idx * Math.PI) / 3 - Math.PI / 2;
    const radius = isPoleA ? 23 : 14;
    return `${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`;
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="2" width="60" height="60" rx="12" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.25" />
      <circle
        cx="32"
        cy="32"
        r={b3 ? 21 : 18}
        stroke="#E2E8F0"
        strokeWidth="1"
        strokeDasharray={b3 ? undefined : '3 3'}
      />
      <polygon
        points={points.join(' ')}
        fill={accent}
        fillOpacity={b4 ? 0.14 : 0.09}
        stroke={accent}
        strokeWidth={b5 ? 1.8 : 1.35}
        strokeLinejoin={b1 ? 'miter' : 'round'}
      />
      {flags.map((isPoleA, idx) => {
        const angle = (idx * Math.PI) / 3 - Math.PI / 2;
        const radius = isPoleA ? 23 : 14;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        return (
          <circle
            key={idx}
            cx={x}
            cy={y}
            r={isPoleA ? 2.4 : 1.8}
            fill={isPoleA ? accent : '#FFFFFF'}
            stroke={accent}
            strokeWidth="1.2"
          />
        );
      })}
      <circle cx="32" cy="32" r={b2 ? 2.5 : 3.5} fill={b0 ? accent : '#0F172A'} />
    </svg>
  );
};
