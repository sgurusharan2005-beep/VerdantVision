import React from 'react';

// ==========================================
// FLIPKART MINUTES STYLE UI & ACTION ICONS
// ==========================================

export function AppLogoIcon({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <rect width="40" height="40" rx="10" fill="#FFFFFF" />
      <path d="M12 28C12 28 14 18 24 14C24 14 26 22 18 26C15 27.5 12 28 12 28Z" fill="#26A541" />
      <path d="M15 25C18 23 21 20 23 16" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M22 12L28 17L23 20L29 27L18 25L23 20L18 16L22 12Z" fill="#FFB300" opacity="0.9" />
    </svg>
  );
}

export function HomeIcon({ size = 22, color = 'currentColor', fill = 'none' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
      <polyline points="9 22 9 12 15 12 15 22"></polyline>
    </svg>
  );
}

export function CartIcon({ size = 22, color = 'currentColor', fill = 'none' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="21" r="1"></circle>
      <circle cx="20" cy="21" r="1"></circle>
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
    </svg>
  );
}

export function RevenueIcon({ size = 22, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23"></line>
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
    </svg>
  );
}

export function SwitchIcon({ size = 22, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 3 21 3 21 8"></polyline>
      <line x1="4" y1="20" x2="21" y2="3"></line>
      <polyline points="21 16 21 21 16 21"></polyline>
      <line x1="15" y1="15" x2="21" y2="21"></line>
      <line x1="4" y1="4" x2="9" y2="9"></line>
    </svg>
  );
}

export function ProfileIcon({ size = 22, color = 'currentColor', fill = 'none' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
      <circle cx="12" cy="7" r="4"></circle>
    </svg>
  );
}

export function SearchIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  );
}

export function BellIcon({ size = 20, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
    </svg>
  );
}

export function WalletIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4"></path>
      <path d="M4 6v12a2 2 0 0 0 2 2h14v-4"></path>
      <circle cx="18" cy="14" r="1.5" fill="currentColor"></circle>
    </svg>
  );
}

export function PinIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
      <circle cx="12" cy="10" r="3"></circle>
    </svg>
  );
}

export function HeartIcon({ size = 18, filled = false, color = '#FF6161' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={filled ? color : '#757575'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
    </svg>
  );
}

export function StarIcon({ size = 12, color = '#FFB300' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={color} strokeWidth="1">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
    </svg>
  );
}

export function LightningIcon({ size = 14, color = '#FFB300' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={color} strokeWidth="1">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
    </svg>
  );
}

export function ShieldCheckIcon({ size = 16, color = '#26A541' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
      <polyline points="9 12 11 14 15 10"></polyline>
    </svg>
  );
}

export function ClockIcon({ size = 14, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <polyline points="12 6 12 12 16 14"></polyline>
    </svg>
  );
}

export function FilterIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
    </svg>
  );
}

export function PackageIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="16.5" y1="9.4" x2="7.5" y2="4.21"></line>
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
      <line x1="12" y1="22.08" x2="12" y2="12"></line>
    </svg>
  );
}

export function SproutIcon({ size = 18, color = '#26A541' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 20h10"></path>
      <path d="M10 20c0-5 2-8 2-12"></path>
      <path d="M12 8c2.5-4 7-4 7 0s-4 5-7 4"></path>
      <path d="M12 12c-2.5-3-7-3-7 1s4 4 7 3"></path>
    </svg>
  );
}

export function CameraIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
      <circle cx="12" cy="13" r="4"></circle>
    </svg>
  );
}

export function CheckCircleIcon({ size = 18, color = '#26A541' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
      <polyline points="22 4 12 14.01 9 11.01"></polyline>
    </svg>
  );
}

export function AlertCircleIcon({ size = 18, color = '#E03131' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="12" y1="8" x2="12" y2="12"></line>
      <line x1="12" y1="16" x2="12.01" y2="16"></line>
    </svg>
  );
}

export function InfoIcon({ size = 18, color = '#1971C2' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="12" y1="16" x2="12" y2="12"></line>
      <line x1="12" y1="8" x2="12.01" y2="8"></line>
    </svg>
  );
}

export function MessageCircleIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
    </svg>
  );
}

export function PhoneIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
    </svg>
  );
}

export function SunIcon({ size = 20, color = '#F59E0B' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5"></circle>
      <line x1="12" y1="1" x2="12" y2="3"></line>
      <line x1="12" y1="21" x2="12" y2="23"></line>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
      <line x1="1" y1="12" x2="3" y2="12"></line>
      <line x1="21" y1="12" x2="23" y2="12"></line>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
    </svg>
  );
}

export function CloudSunIcon({ size = 20, color = '#0284C7' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v2"></path>
      <path d="M4.93 4.93l1.41 1.41"></path>
      <path d="M20 12h2"></path>
      <path d="M19.07 4.93l-1.41 1.41"></path>
      <path d="M15.95 9.05A6 6 0 0 0 6 15"></path>
      <path d="M18 19H7a4 4 0 0 1 0-8 5 5 0 0 1 9.8-1.5A3.5 3.5 0 0 1 18 19z"></path>
    </svg>
  );
}

export function CloudRainIcon({ size = 20, color = '#2563EB' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="16" y1="13" x2="16" y2="21"></line>
      <line x1="8" y1="13" x2="8" y2="21"></line>
      <line x1="12" y1="15" x2="12" y2="23"></line>
      <path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"></path>
    </svg>
  );
}

export function BookOpenIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
    </svg>
  );
}

export function HelpCircleIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
      <line x1="12" y1="17" x2="12.01" y2="17"></line>
    </svg>
  );
}

export function LogoutIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
      <polyline points="16 17 21 12 16 7"></polyline>
      <line x1="21" y1="12" x2="9" y2="12"></line>
    </svg>
  );
}

export function ChartBarIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"></line>
      <line x1="12" y1="20" x2="12" y2="4"></line>
      <line x1="6" y1="20" x2="6" y2="14"></line>
    </svg>
  );
}

export function UsersIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
      <circle cx="9" cy="7" r="4"></circle>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
    </svg>
  );
}

export function SettingsIcon({ size = 18, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"></circle>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  );
}

export function CrossIcon({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  );
}

export function EmptyBasketSvg({ size = 100 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="44" fill="#F4FBF6" />
      <path d="M30 42L38 24C39 22 41 21 43 21H57C59 21 61 22 62 24L70 42" stroke="#26A541" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 42H78L72 74C71.5 76.5 69.5 78 67 78H33C30.5 78 28.5 76.5 28 74L22 42Z" fill="#E8F5EC" stroke="#26A541" strokeWidth="2.5" strokeLinejoin="round" />
      <line x1="36" y1="48" x2="36" y2="72" stroke="#26A541" strokeWidth="2" strokeLinecap="round" />
      <line x1="50" y1="48" x2="50" y2="72" stroke="#26A541" strokeWidth="2" strokeLinecap="round" />
      <line x1="64" y1="48" x2="64" y2="72" stroke="#26A541" strokeWidth="2" strokeLinecap="round" />
      <circle cx="50" cy="58" r="4" fill="#FFB300" opacity="0.8" />
    </svg>
  );
}

export function EmptyOrdersSvg({ size = 100 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="44" fill="#F0F9FF" />
      <rect x="28" y="32" width="44" height="42" rx="6" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.5" />
      <path d="M38 32V25C38 22 40 20 43 20H57C60 20 62 22 62 25V32" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="38" y1="44" x2="62" y2="44" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="38" y1="54" x2="52" y2="54" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="60" cy="62" r="8" fill="#26A541" />
      <polyline points="57 62 59 64 63 60" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EmptyGardenerSvg({ size = 100 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="44" fill="#FFFBEB" />
      <ellipse cx="50" cy="74" rx="28" ry="6" fill="#FDE68A" />
      <path d="M42 50C42 42 50 34 50 34C50 34 58 42 58 50C58 55 54 58 50 58C46 58 42 55 42 50Z" fill="#26A541" />
      <path d="M50 36V56" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M34 68H66L62 76H38L34 68Z" fill="#D97706" />
      <circle cx="34" cy="40" r="3" fill="#F59E0B" />
      <circle cx="66" cy="38" r="4" fill="#F59E0B" />
    </svg>
  );
}

// ==========================================
// QUICK-COMMERCE CATEGORY SVG ICONS
// ==========================================

export function AllCategorySvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="22" fill="#E8F5EC" />
      <path d="M24 10C24 10 20 18 16 22C12 26 12 32 16 36C20 40 28 40 32 36C36 32 36 26 32 22C28 18 24 10 24 10Z" fill="#26A541" />
      <path d="M24 16V34" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 24L18 21" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M24 28L30 25" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function VegetableCategorySvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="22" fill="#FFF0F0" />
      {/* Tomato graphic */}
      <circle cx="24" cy="27" r="13" fill="#E03131" />
      <ellipse cx="21" cy="23" rx="3.5" ry="2" fill="#FF6B6B" opacity="0.6" />
      <path d="M24 14C24 14 22 8 20 7" stroke="#2B8A3E" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 14C21 13 18 15 17 17C21 16 23 15 24 14Z" fill="#2F9E44" />
      <path d="M24 14C27 13 30 15 31 17C27 16 25 15 24 14Z" fill="#2F9E44" />
      <path d="M24 14C24 17 25 19 25 20C24 18 24 16 24 14Z" fill="#2B8A3E" />
    </svg>
  );
}

export function KeeraiCategorySvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="22" fill="#EBF9EE" />
      {/* Keerai bouquet */}
      <path d="M24 38V22" stroke="#2B8A3E" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 24C16 22 14 13 22 11C28 9 27 19 24 24Z" fill="#2F9E44" />
      <path d="M24 28C32 26 34 16 26 14C20 12 21 23 24 28Z" fill="#37B24D" />
      <path d="M24 20C20 14 20 8 24 7C28 8 28 14 24 20Z" fill="#2B8A3E" />
      <ellipse cx="23.5" cy="14" rx="1.5" ry="4" fill="#C3224E" opacity="0.8" />
    </svg>
  );
}

export function FruitCategorySvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="22" fill="#FFF9DB" />
      {/* Banana / Tropical graphic */}
      <path d="M14 18C14 18 20 20 26 27C31 32 36 31 36 31C36 31 32 24 25 18C19 13 14 18 14 18Z" fill="#FAB005" />
      <path d="M13 16L14 19" stroke="#5C3B00" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M35 30L37 32" stroke="#5C3B00" strokeWidth="2" strokeLinecap="round" />
      <circle cx="20" cy="30" r="7" fill="#E67700" />
      <circle cx="20" cy="30" r="5" fill="#FD7E14" />
      <circle cx="20" cy="30" r="2.5" fill="#FFF4E6" />
    </svg>
  );
}

export function HerbCategorySvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="22" fill="#E6FCF5" />
      {/* Mint / Herb graphic */}
      <path d="M24 38C24 38 23 24 24 16" stroke="#099268" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 26C17 26 14 20 18 16C22 13 24 21 24 26Z" fill="#12B886" />
      <path d="M24 20C31 20 34 14 30 10C26 7 24 15 24 20Z" fill="#20C997" />
      <path d="M24 32C18 33 16 28 19 25C22 22 24 28 24 32Z" fill="#0CA678" />
    </svg>
  );
}

export function MicrogreensCategorySvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="22" fill="#F4FCE3" />
      {/* Microgreen shoots */}
      <rect x="12" y="32" width="24" height="6" rx="3" fill="#868E96" />
      <path d="M18 32V20C18 20 14 19 15 16C16 13 20 17 18 20" stroke="#74B816" strokeWidth="2" fill="#94D82D" strokeLinecap="round" />
      <path d="M24 32V16C24 16 21 14 22 11C24 8 27 13 24 16" stroke="#5C940D" strokeWidth="2" fill="#74B816" strokeLinecap="round" />
      <path d="M30 32V21C30 21 34 19 33 16C31 13 28 18 30 21" stroke="#74B816" strokeWidth="2" fill="#94D82D" strokeLinecap="round" />
    </svg>
  );
}

// ==========================================
// HIGH FIDELITY PRODUCE VECTOR ARTWORKS
// ==========================================

export function TomatoSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <radialGradient id="tom_grad" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stopColor="#FF6B6B" />
        <stop offset="60%" stopColor="#E03131" />
        <stop offset="100%" stopColor="#C92A2A" />
      </radialGradient>
      {/* Tomato body */}
      <circle cx="50" cy="56" r="36" fill="url(#tom_grad)" />
      {/* Highlight reflection */}
      <ellipse cx="40" cy="42" rx="14" ry="7" transform="rotate(-25 40 42)" fill="#FFFFFF" opacity="0.32" />
      {/* Stem */}
      <path d="M50 24C50 16 46 10 42 8" stroke="#2B8A3E" strokeWidth="4.5" strokeLinecap="round" />
      {/* Sepals / Calyx */}
      <path d="M50 24L38 18L44 26L34 29L45 31L48 40L52 31L63 31L54 26L60 19L50 24Z" fill="#2F9E44" stroke="#2B8A3E" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function BrinjalSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <radialGradient id="egg_grad" cx="35%" cy="38%" r="65%">
        <stop offset="0%" stopColor="#9C36B5" />
        <stop offset="60%" stopColor="#67167E" />
        <stop offset="100%" stopColor="#3E0B4C" />
      </radialGradient>
      {/* Eggplant body */}
      <path d="M48 24C48 24 30 35 30 60C30 78 40 88 52 88C64 88 72 76 70 56C68 36 54 24 48 24Z" fill="url(#egg_grad)" />
      {/* Glossy shine */}
      <path d="M40 42C37 50 36 62 40 70" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity="0.28" />
      {/* Stem & Calyx */}
      <path d="M48 24C48 16 44 10 40 7" stroke="#2B8A3E" strokeWidth="4" strokeLinecap="round" />
      <path d="M48 24C44 23 38 28 36 34C40 32 44 32 48 26C52 32 58 32 62 33C58 27 52 23 48 24Z" fill="#2F9E44" />
    </svg>
  );
}

export function ChilliSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Green chilli */}
      <path d="M46 22C58 32 64 54 58 72C54 84 46 90 40 90C40 90 44 80 44 68C44 50 38 32 46 22Z" fill="#2F9E44" />
      <path d="M48 30C54 42 56 58 52 70" stroke="#A9E34B" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
      {/* Red chilli pair */}
      <path d="M38 24C28 35 24 55 30 74C34 85 41 89 45 88C43 80 40 68 40 52C40 36 44 26 38 24Z" fill="#E03131" />
      {/* Stems */}
      <path d="M46 22C46 14 42 9 38 7" stroke="#2B8A3E" strokeWidth="3" strokeLinecap="round" />
      <path d="M38 24C38 17 34 11 30 9" stroke="#2B8A3E" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function KeeraiSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Main stalk */}
      <path d="M50 90V40" stroke="#C92A2A" strokeWidth="4" strokeLinecap="round" />
      {/* Red Amaranthus leaves */}
      <path d="M50 50C30 46 22 26 40 18C52 12 55 38 50 50Z" fill="#2B8A3E" stroke="#C92A2A" strokeWidth="2" />
      <ellipse cx="40" cy="28" rx="8" ry="12" fill="#A61E4D" opacity="0.75" />
      <path d="M50 60C70 54 78 34 60 26C48 20 45 46 50 60Z" fill="#2F9E44" stroke="#C92A2A" strokeWidth="2" />
      <ellipse cx="60" cy="36" rx="7" ry="10" fill="#A61E4D" opacity="0.75" />
      <path d="M50 36C40 22 40 10 50 8C60 10 60 22 50 36Z" fill="#37B24D" />
    </svg>
  );
}

export function MintSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <path d="M50 88V32" stroke="#099268" strokeWidth="3.5" strokeLinecap="round" />
      {/* Mint leaves with serrated edges */}
      <path d="M50 55C32 55 24 44 32 35C40 28 48 45 50 55Z" fill="#12B886" />
      <path d="M38 42L44 47" stroke="#087F5B" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M50 45C68 45 76 34 68 25C60 18 52 35 50 45Z" fill="#20C997" />
      <path d="M62 32L56 37" stroke="#087F5B" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M50 32C42 18 42 10 50 8C58 10 58 18 50 32Z" fill="#0CA678" />
    </svg>
  );
}

export function CurryLeavesSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Central sprig twig */}
      <path d="M25 85C40 70 55 45 75 15" stroke="#2B8A3E" strokeWidth="3" strokeLinecap="round" />
      {/* Little leaflets */}
      <ellipse cx="38" cy="62" rx="8" ry="4" transform="rotate(-30 38 62)" fill="#2F9E44" />
      <ellipse cx="48" cy="68" rx="8" ry="4" transform="rotate(35 48 68)" fill="#2F9E44" />
      <ellipse cx="48" cy="48" rx="8" ry="4" transform="rotate(-30 48 48)" fill="#37B24D" />
      <ellipse cx="58" cy="54" rx="8" ry="4" transform="rotate(35 58 54)" fill="#37B24D" />
      <ellipse cx="58" cy="34" rx="7" ry="3.5" transform="rotate(-30 58 34)" fill="#2F9E44" />
      <ellipse cx="68" cy="40" rx="7" ry="3.5" transform="rotate(35 68 40)" fill="#2F9E44" />
      <ellipse cx="76" cy="18" rx="6" ry="3" transform="rotate(15 76 18)" fill="#40C057" />
    </svg>
  );
}

export function CucumberSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Crisp Cucumber */}
      <rect x="25" y="32" width="50" height="28" rx="14" transform="rotate(-25 50 46)" fill="#2F9E44" stroke="#237032" strokeWidth="2" />
      {/* Slice */}
      <circle cx="65" cy="65" r="18" fill="#D3F9D8" stroke="#2F9E44" strokeWidth="3" />
      <circle cx="65" cy="65" r="14" fill="#EBFBEE" />
      <circle cx="65" cy="61" r="1.5" fill="#2B8A3E" />
      <circle cx="61" cy="66" r="1.5" fill="#2B8A3E" />
      <circle cx="69" cy="66" r="1.5" fill="#2B8A3E" />
    </svg>
  );
}

export function MicrogreensSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Coco-peat tray */}
      <path d="M20 70H80L74 88H26L20 70Z" fill="#495057" />
      <rect x="22" y="70" width="56" height="4" fill="#868E96" />
      {/* Tender young shoots */}
      <path d="M32 70V45C32 45 25 42 27 36C30 30 36 38 32 45" stroke="#74B816" strokeWidth="2.5" fill="#94D82D" strokeLinecap="round" />
      <path d="M44 70V35C44 35 37 32 39 26C42 20 49 28 44 35" stroke="#5C940D" strokeWidth="2.5" fill="#74B816" strokeLinecap="round" />
      <path d="M56 70V38C56 38 63 34 61 28C58 22 51 30 56 38" stroke="#5C940D" strokeWidth="2.5" fill="#74B816" strokeLinecap="round" />
      <path d="M68 70V48C68 48 75 44 73 38C70 32 64 40 68 48" stroke="#74B816" strokeWidth="2.5" fill="#94D82D" strokeLinecap="round" />
    </svg>
  );
}

export function LettuceSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <circle cx="50" cy="55" r="32" fill="#D3F9D8" />
      <path d="M30 65C20 50 30 30 50 32C70 30 80 50 70 65C60 78 40 78 30 65Z" fill="#8CE99A" />
      <path d="M38 58C32 45 40 38 50 40C60 38 68 45 62 58C56 68 44 68 38 58Z" fill="#51CF66" />
    </svg>
  );
}

export function BananaSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <path d="M30 30C40 35 60 55 70 75C68 76 65 77 60 74C45 60 32 48 24 35C24 32 26 29 30 30Z" fill="#FCC419" stroke="#E67700" strokeWidth="2" />
      <path d="M22 25C32 30 55 52 65 72" stroke="#FAB005" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 22L24 28" stroke="#5C3B00" strokeWidth="4" strokeLinecap="round" />
      <circle cx="70" cy="76" r="2" fill="#5C3B00" />
    </svg>
  );
}

export function PapayaSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Pear shaped tropical papaya */}
      <path d="M50 20C40 20 30 35 30 60C30 80 40 88 50 88C60 88 70 80 70 60C70 35 60 20 50 20Z" fill="#FD7E14" stroke="#D9480F" strokeWidth="2.5" />
      {/* Inner slice cut */}
      <ellipse cx="50" cy="62" rx="12" ry="18" fill="#FFF4E6" />
      {/* Seeds */}
      <circle cx="50" cy="56" r="2" fill="#212529" />
      <circle cx="48" cy="62" r="2" fill="#212529" />
      <circle cx="52" cy="62" r="2" fill="#212529" />
      <circle cx="50" cy="68" r="2" fill="#212529" />
    </svg>
  );
}

export function CorianderSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Root cluster */}
      <path d="M50 90L46 96M50 90L54 96M50 90V80" stroke="#CED4DA" strokeWidth="2" strokeLinecap="round" />
      {/* Stalks */}
      <path d="M50 80L38 48M50 80L50 42M50 80L62 48" stroke="#2F9E44" strokeWidth="2.5" strokeLinecap="round" />
      {/* Fan ruffled leaves */}
      <circle cx="34" cy="44" r="9" fill="#40C057" />
      <circle cx="50" cy="36" r="10" fill="#37B24D" />
      <circle cx="66" cy="44" r="9" fill="#40C057" />
    </svg>
  );
}

export function LemonSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      {/* Plump country lemon */}
      <ellipse cx="48" cy="50" rx="30" ry="24" transform="rotate(-20 48 50)" fill="#FFD43B" stroke="#FAB005" strokeWidth="2" />
      {/* Lemon tip */}
      <path d="M22 60L16 63L23 53" fill="#FAB005" />
      <path d="M72 40L78 37L71 47" fill="#FAB005" />
      <circle cx="44" cy="44" r="3" fill="#FFFFFF" opacity="0.4" />
    </svg>
  );
}

export function SpinachSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <path d="M50 88V35" stroke="#2B8A3E" strokeWidth="4" strokeLinecap="round" />
      <path d="M50 35C30 35 24 55 35 72C42 80 50 68 50 35Z" fill="#2B8A3E" />
      <path d="M50 35C70 35 76 55 65 72C58 80 50 68 50 35Z" fill="#2F9E44" />
      <path d="M50 35C45 18 55 18 50 35Z" fill="#37B24D" />
    </svg>
  );
}

export function GuavaSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <circle cx="50" cy="54" r="30" fill="#82C91E" stroke="#5C940D" strokeWidth="2" />
      <circle cx="50" cy="54" r="22" fill="#E9FAC8" />
      {/* Pink inner center */}
      <circle cx="50" cy="54" r="14" fill="#FFA8A8" opacity="0.85" />
      {/* Calyx at top */}
      <path d="M46 24C50 20 54 20 58 24" stroke="#5C3B00" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function DefaultProduceSvg({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" style={{ width: '100%', height: '100%' }}>
      <circle cx="50" cy="50" r="35" fill="#E8F5EC" stroke="#26A541" strokeWidth="2" />
      <path d="M50 28C50 28 42 42 36 50C30 58 32 68 40 72C48 76 58 72 62 64C66 56 62 48 50 28Z" fill="#26A541" />
      <path d="M50 38V68" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

import { getProducePhoto } from '../../data/produceImages';

// Produce Image Component that renders real photorealistic commercial PNGs
export function ProduceGraphic({ name = '', category = '', size = 80, className = '' }) {
  const photo = getProducePhoto(name, category);
  return (
    <div className={`qc-real-img-wrap ${className}`} style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <img
        src={photo}
        alt={name || 'Fresh Rooftop Produce'}
        className="qc-real-produce-img"
        loading="lazy"
      />
    </div>
  );
}
