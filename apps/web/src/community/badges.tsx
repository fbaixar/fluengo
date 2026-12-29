// Selos em SVG próprio, estilo broche: cada um tem uma forma diferente, e o nome acessível diz
// o tipo, a semana e o idioma.
import type { Badge, BadgeKind } from '@fluengo/contracts';
import { badgeTitles } from '@fluengo/learning';
import type { ReactNode } from 'react';
import { uiLocale, formatValue } from '../language/locale.ts';
import { copy } from '../language/messages/community.ts';

const shapes: Record<BadgeKind, ReactNode> = {
  gold: (
    <>
      <path
        d="M24 2l4.7 7.8 8.8-2.5-2.3 8.8L43 21.8l-7.8 4.7 2.5 8.8-8.8-2.3L24 41l-4.9-8-8.8 2.3 2.5-8.8L5 21.8l7.8-5.7-2.3-8.8 8.8 2.5z"
        fill="#FFD400"
        stroke="#B87900"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="22" r="10" fill="#FFF2A6" stroke="#B87900" strokeWidth="2" />
      <path
        d="M24 15l2.1 4.3 4.7.7-3.4 3.3.8 4.7L24 25.8l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z"
        fill="#B87900"
      />
      <path d="M19 42h10" stroke="#B87900" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  silver: (
    <>
      <path
        d="M24 3l17 7v13c0 10-7 17-17 22C14 40 7 33 7 23V10z"
        fill="#D7E0EE"
        stroke="#5F7394"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M24 11l9 8-9 13-9-13z"
        fill="#F6F9FF"
        stroke="#5F7394"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M17 44h14" stroke="#5F7394" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  bronze: (
    <>
      <path
        d="M24 2l19 11v22L24 46 5 35V13z"
        fill="#D98245"
        stroke="#7D3E18"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="23" r="9" fill="#FFD3B2" stroke="#7D3E18" strokeWidth="2" />
      <path
        d="M20 23l3 3 5-6"
        fill="none"
        stroke="#7D3E18"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  teacher: (
    <>
      <path
        d="M24 12c-4-5-12-4-14 3-2 7 1 15 5 20 2 2 4 3 6 1 1 2 5 2 6 0 2 2 4 1 6-1 4-5 7-13 5-20-2-7-10-8-14-3z"
        fill="#E44D6B"
        stroke="#8A1C36"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M25 12c1-5 5-8 10-7-1 5-5 8-10 7z"
        fill="#4BAF6B"
        stroke="#245B36"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M25 12c-1-3-3-5-6-6"
        fill="none"
        stroke="#5A2A16"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <ellipse cx="19" cy="20" rx="2.5" ry="4" fill="#FFB3C1" opacity="0.8" />
    </>
  ),
  helper: (
    <>
      <path
        d="M24 41S6 30 6 17c0-7 5-11 11-11 3 0 6 2 7 5 1-3 4-5 7-5 6 0 11 4 11 11 0 13-18 24-18 24z"
        fill="#10C9B4"
        stroke="#075E56"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M17 18v8m-4-4h8M29 18v8m-4-4h8"
        stroke="#075E56"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </>
  ),
  'full-week': (
    <>
      <rect
        x="5"
        y="8"
        width="38"
        height="34"
        rx="8"
        fill="#7C6CF0"
        stroke="#352B86"
        strokeWidth="2"
      />
      <path d="M5 18h38M15 4v8M33 4v8" stroke="#352B86" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="16" cy="27" r="2" fill="#E9E5FF" />
      <circle cx="24" cy="27" r="2" fill="#E9E5FF" />
      <circle cx="32" cy="27" r="2" fill="#E9E5FF" />
      <path
        d="M16 34l5 4 11-9"
        fill="none"
        stroke="#E9E5FF"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
};

const podium = new Set<BadgeKind>(['gold', 'silver', 'bronze']);

export function badgeLabel(badge: Badge): string {
  const titles = badgeTitles[badge.kind][uiLocale()];
  const week = podium.has(badge.kind)
    ? formatValue(badge.weekNumber)
    : copy().semanaNumero(badge.weekNumber).toLocaleLowerCase(uiLocale());
  const title = podium.has(badge.kind) ? `${titles} ${week}` : `${titles} · ${week}`;
  const language = badge.language ? copy().idioma[badge.language] : undefined;
  return language ? `${title} · ${language}` : title;
}

export function BadgeIcon({ badge, size = 32 }: { badge: Badge; size?: number }) {
  const label = badgeLabel(badge);
  return (
    <svg
      className={`community-badge-icon community-badge-icon--${badge.kind}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      {shapes[badge.kind]}
    </svg>
  );
}
