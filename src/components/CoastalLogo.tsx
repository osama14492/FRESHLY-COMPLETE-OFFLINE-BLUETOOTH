import React from 'react';
import { LogoPalette } from '../types/cafe';
import { resolveAssetUrl } from './LocalizedHelper';

export const LOGO_PALETTES: Record<
  LogoPalette,
  {
    nameAr: string;
    nameEn: string;
    bgFrom: string;
    bgTo: string;
    waveLight: string;
    waveAccent: string;
    accentHex: string;
    ringClass: string;
  }
> = {
  aegean: {
    nameAr: 'أزرق بحر إيجة العميق',
    nameEn: 'Aegean Deep Navy',
    bgFrom: '#063d70',
    bgTo: '#087bbd',
    waveLight: '#E0F2FE',
    waveAccent: '#67D0F4',
    accentHex: '#087bbd',
    ringClass: 'ring-[#087bbd]',
  },
  lagoon: {
    nameAr: 'فيروزي البحيرة الساحلية',
    nameEn: 'Turquoise Lagoon',
    bgFrom: '#0B4F6C',
    bgTo: '#06B6D4',
    waveLight: '#ECFEFF',
    waveAccent: '#67E8F9',
    accentHex: '#0891B2',
    ringClass: 'ring-[#0891B2]',
  },
  abyssal: {
    nameAr: 'كحلي الميناء الليلي',
    nameEn: 'Midnight Marina',
    bgFrom: '#06283D',
    bgTo: '#1D4ED8',
    waveLight: '#DBEAFE',
    waveAccent: '#93C5FD',
    accentHex: '#2563EB',
    ringClass: 'ring-[#2563EB]',
  },
  coral_tide: {
    nameAr: 'موجة الشعاب المرجانية',
    nameEn: 'Ocean & Coral Tide',
    bgFrom: '#0B3954',
    bgTo: '#14B8A6',
    waveLight: '#F0FDFA',
    waveAccent: '#5EEAD4',
    accentHex: '#0D9488',
    ringClass: 'ring-[#0D9488]',
  },
};

interface CoastalLogoProps {
  palette?: LogoPalette;
  size?: number;
  className?: string;
  variant?: 'badge' | 'goldCrest';
  logoUrl?: string;
}

export const CoastalLogo: React.FC<CoastalLogoProps> = ({
  palette = 'aegean',
  size = 40,
  className = '',
  variant = 'badge',
  logoUrl,
}) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  if (logoUrl && logoUrl.trim() && !imgFailed) {
    return (
      <img
        src={resolveAssetUrl(logoUrl)}
        alt="FRESHLY · Premier Beveridge Co Logo"
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className={`rounded-2xl object-cover shrink-0 border border-[#F5D27A]/60 bg-white/10 ${className}`}
      />
    );
  }

  const colors = LOGO_PALETTES[palette] || LOGO_PALETTES.aegean;
  const gradId = `freshlyGrad_${palette}_${size}_${variant}`;

  if (variant === 'goldCrest') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Freshly Gold Crest"
      >
        <defs>
          <linearGradient id={gradId} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF5C8" />
            <stop offset="45%" stopColor="#F0BD49" />
            <stop offset="100%" stopColor="#B87A14" />
          </linearGradient>
        </defs>
        <path d="M36 8L31 20" stroke={`url(#${gradId})`} strokeWidth="4" strokeLinecap="round" />
        <rect x="15" y="19" width="34" height="5" rx="2.5" stroke={`url(#${gradId})`} strokeWidth="2.8" fill="#06384C" />
        <path
          d="M18 24H46L41.5 52C41 54.8 38.6 56.5 35.8 56.5H28.2C25.4 56.5 23 54.8 22.5 52L18 24Z"
          stroke={`url(#${gradId})`}
          strokeWidth="3.2"
          fill="#06384C"
          fillOpacity="0.45"
        />
        <path
          d="M21.5 34C26 31.5 30 35.5 34.5 34C38 32.8 40.5 31.5 43.2 32.8L40.5 50.5C40.2 52.3 38.6 53.5 36.8 53.5H27.2C25.4 53.5 23.8 52.3 23.5 50.5L21.5 34Z"
          fill={`url(#${gradId})`}
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Freshly Premier Beveridge Co Logo"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={colors.bgFrom} />
          <stop offset="100%" stopColor={colors.bgTo} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradId})`} />
      <path
        d="M49 12L50.5 15.5L54 17L50.5 18.5L49 22L47.5 18.5L44 17L47.5 15.5L49 12Z"
        fill={colors.waveAccent}
      />
      <path d="M35 12L31 22" stroke={colors.waveLight} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M21 22H41L38.2 41.5C37.9 43.4 36.2 44.8 34.3 44.8H27.7C25.8 44.8 24.1 43.4 23.8 41.5L21 22Z" fill="#FFFFFF" />
      <rect x="19" y="19" width="24" height="3.5" rx="1.75" fill={colors.waveLight} />
      <circle cx="31" cy="32.5" r="4.8" fill={colors.bgTo} />
      <path d="M29 32.5L30.8 34.3L33.5 30.8" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M11 49.5C16.5 45.8 22.5 45.8 28 49.5C33.5 53.2 39.5 53.2 45 49.5C47.8 47.7 50.2 47 53 47"
        stroke={colors.waveLight}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M11 55.5C16.5 51.8 22.5 51.8 28 55.5C33.5 59.2 39.5 59.2 45 55.5C47.8 53.7 50.2 53 53 53"
        stroke={colors.waveAccent}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
};
