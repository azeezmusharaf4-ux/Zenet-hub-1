import React from 'react';
import { detectPlatformIdentifier } from '../utils/category';

interface PlatformIconProps {
  category: string;
  title?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}

export interface PlatformConfig {
  key: string;
  label: string;
  bg: string;
  avatarBg: string;
  badge: string;
  accent: string;
  borderColor: string;
  iconSvg: React.ReactNode;
}

// Standalone Official TikTok Logo Component (with official chromatic cyan & magenta layers)
export const TikTokOfficialLogo: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    {/* Cyan offset layer */}
    <path
      d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .56.04.83.12V9.3a6.33 6.33 0 0 0-1-.08 6.26 6.26 0 1 0 6.26 6.26V9.05a8.21 8.21 0 0 0 5.02 1.74V7.33a4.84 4.84 0 0 1-1-.64z"
      fill="#00F2FE"
      transform="translate(-0.6, -0.6)"
    />
    {/* Magenta/Red offset layer */}
    <path
      d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .56.04.83.12V9.3a6.33 6.33 0 0 0-1-.08 6.26 6.26 0 1 0 6.26 6.26V9.05a8.21 8.21 0 0 0 5.02 1.74V7.33a4.84 4.84 0 0 1-1-.64z"
      fill="#FE2C55"
      transform="translate(0.6, 0.6)"
    />
    {/* Pure white core */}
    <path
      d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .56.04.83.12V9.3a6.33 6.33 0 0 0-1-.08 6.26 6.26 0 1 0 6.26 6.26V9.05a8.21 8.21 0 0 0 5.02 1.74V7.33a4.84 4.84 0 0 1-1-.64z"
      fill="#FFFFFF"
    />
  </svg>
);

const platformConfigCache = new Map<string, PlatformConfig>();

export const getPlatformConfig = (catStr: string, titleStr?: string): PlatformConfig => {
  const norm = detectPlatformIdentifier(catStr, titleStr);
  if (platformConfigCache.has(norm)) {
    return platformConfigCache.get(norm)!;
  }
  const config = computePlatformConfig(norm);
  platformConfigCache.set(norm, config);
  return config;
};

const computePlatformConfig = (norm: string): PlatformConfig => {
  switch (norm) {
    case 'Facebook':
      return {
        key: 'Facebook',
        label: 'Facebook',
        bg: 'bg-[#1877F2]',
        avatarBg: 'bg-[#1877F2]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#1877F2]',
        borderColor: 'border-blue-200',
        iconSvg: (
          <div className="w-full h-full bg-[#1877F2] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
          </div>
        )
      };

    case 'TikTok':
      return {
        key: 'TikTok',
        label: 'TikTok',
        bg: 'bg-black',
        avatarBg: 'bg-black',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-slate-900',
        borderColor: 'border-slate-800',
        iconSvg: (
          <div className="w-full h-full bg-black rounded-[inherit] flex items-center justify-center p-2 shadow-2xs border border-white/10">
            <TikTokOfficialLogo className="w-full h-full" />
          </div>
        )
      };

    case 'Instagram':
      return {
        key: 'Instagram',
        label: 'Instagram',
        bg: 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]',
        avatarBg: 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-pink-600',
        borderColor: 'border-pink-200',
        iconSvg: (
          <div className="w-full h-full bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
            </svg>
          </div>
        )
      };

    case 'YouTube':
      return {
        key: 'YouTube',
        label: 'YouTube',
        bg: 'bg-[#FF0000]',
        avatarBg: 'bg-[#FF0000]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#FF0000]',
        borderColor: 'border-red-200',
        iconSvg: (
          <div className="w-full h-full bg-[#FF0000] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
            </svg>
          </div>
        )
      };

    case 'Gmail':
      return {
        key: 'Gmail',
        label: 'Gmail',
        bg: 'bg-[#EA4335]',
        avatarBg: 'bg-[#EA4335]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#EA4335]',
        borderColor: 'border-red-200',
        iconSvg: (
          <div className="w-full h-full bg-[#EA4335] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
            </svg>
          </div>
        )
      };

    case 'Twitter/X':
      return {
        key: 'Twitter/X',
        label: 'Twitter / X',
        bg: 'bg-black',
        avatarBg: 'bg-black',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-slate-900',
        borderColor: 'border-slate-800',
        iconSvg: (
          <div className="w-full h-full bg-black rounded-[inherit] flex items-center justify-center p-2 shadow-2xs border border-white/10">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </div>
        )
      };

    case 'Telegram':
      return {
        key: 'Telegram',
        label: 'Telegram',
        bg: 'bg-[#229ED9]',
        avatarBg: 'bg-[#229ED9]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#229ED9]',
        borderColor: 'border-sky-200',
        iconSvg: (
          <div className="w-full h-full bg-[#229ED9] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.121l-6.871 4.326-2.962-.924c-.643-.204-.657-.643.136-.953l11.57-4.458c.536-.196 1.006.128.832.943z"/>
            </svg>
          </div>
        )
      };

    case 'WhatsApp':
      return {
        key: 'WhatsApp',
        label: 'WhatsApp',
        bg: 'bg-[#25D366]',
        avatarBg: 'bg-[#25D366]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#25D366]',
        borderColor: 'border-emerald-200',
        iconSvg: (
          <div className="w-full h-full bg-[#25D366] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
            </svg>
          </div>
        )
      };

    case 'Discord':
      return {
        key: 'Discord',
        label: 'Discord',
        bg: 'bg-[#5865F2]',
        avatarBg: 'bg-[#5865F2]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#5865F2]',
        borderColor: 'border-indigo-200',
        iconSvg: (
          <div className="w-full h-full bg-[#5865F2] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
            </svg>
          </div>
        )
      };

    case 'Reddit':
      return {
        key: 'Reddit',
        label: 'Reddit',
        bg: 'bg-[#FF4500]',
        avatarBg: 'bg-[#FF4500]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#FF4500]',
        borderColor: 'border-orange-200',
        iconSvg: (
          <div className="w-full h-full bg-[#FF4500] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.056 1.598.02.193.033.39.033.588 0 2.992-3.48 5.418-7.77 5.418s-7.77-2.426-7.77-5.418c0-.198.013-.395.033-.588A1.75 1.75 0 0 1 2.463 12a1.754 1.754 0 0 1 1.754-1.754c.477 0 .899.182 1.207.491 1.194-.856 2.85-1.418 4.674-1.488l.942-4.413 3.28.69a1.248 1.248 0 0 1 1.223-.782zM8.5 13.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm7 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm-5.476 4.126a.375.375 0 0 0-.256.64c.801.8 2.101.8 2.902 0a.375.375 0 0 0-.53-.53c-.51.51-1.332.51-1.842 0a.373.373 0 0 0-.274-.11z" />
            </svg>
          </div>
        )
      };

    case 'Snapchat':
      return {
        key: 'Snapchat',
        label: 'Snapchat',
        bg: 'bg-[#FFFC00]',
        avatarBg: 'bg-[#FFFC00]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-amber-600',
        borderColor: 'border-amber-200',
        iconSvg: (
          <div className="w-full h-full bg-[#FFFC00] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden="true">
              <path
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth="1.4"
                strokeLinejoin="round"
                d="M12 2.5c-3.3 0-5.4 2.2-5.4 5.5 0 .6.1 1.2.2 1.7-.5-.1-1 0-1.3.3-.4.4-.4 1.1 0 1.5.4.4 1 .5 1.5.7-.3 1.3-1.4 2.6-2.9 3.2-.4.2-.6.6-.4 1 .2.5.8.8 1.5.9.5.1.9.3 1.2.7.3.4.9.5 1.5.2.9-.4 2-.6 3.1-.6 1.1 0 2.2.2 3.1.6.6.3 1.2.2 1.5-.2.3-.4.7-.6 1.2-.7.7-.1 1.3-.4 1.5-.9.2-.4 0-.8-.4-1-1.5-.6-2.6-1.9-2.9-3.2.5-.2 1.1-.3 1.5-.7.4-.4.4-1.1 0-1.5-.3-.3-.8-.4-1.3-.3.1-.5.2-1.1.2-1.7 0-3.3-2.1-5.5-5.4-5.5z"
              />
            </svg>
          </div>
        )
      };

    case 'LinkedIn':
      return {
        key: 'LinkedIn',
        label: 'LinkedIn',
        bg: 'bg-[#0A66C2]',
        avatarBg: 'bg-[#0A66C2]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#0A66C2]',
        borderColor: 'border-blue-200',
        iconSvg: (
          <div className="w-full h-full bg-[#0A66C2] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
            </svg>
          </div>
        )
      };

    case 'Pinterest':
      return {
        key: 'Pinterest',
        label: 'Pinterest',
        bg: 'bg-[#E60023]',
        avatarBg: 'bg-[#E60023]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#E60023]',
        borderColor: 'border-red-200',
        iconSvg: (
          <div className="w-full h-full bg-[#E60023] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026h.032z" />
            </svg>
          </div>
        )
      };

    case 'Threads':
      return {
        key: 'Threads',
        label: 'Threads',
        bg: 'bg-black',
        avatarBg: 'bg-black',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-slate-900',
        borderColor: 'border-slate-800',
        iconSvg: (
          <div className="w-full h-full bg-black rounded-[inherit] flex items-center justify-center p-2 shadow-2xs border border-white/10">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12.186 24c-6.437 0-11.758-4.881-12.153-11.233C-.382 6.138 4.223.479 10.852.025c5.688-.39 10.871 3.225 12.38 8.636a1 1 0 0 1-1.928.528c-1.258-4.508-5.58-7.512-10.312-7.188C5.228 2.388 1.488 7.087 1.838 12.564c.328 5.281 4.747 9.345 10.098 9.345 4.341 0 8.016-2.639 9.362-6.666.257-.768.39-1.57.39-2.386 0-3.842-2.902-6.98-6.733-7.183-3.666-.194-6.868 2.502-7.16 6.09-.272 3.351 2.203 6.223 5.566 6.388 2.062.102 3.992-.796 5.053-2.388a1 1 0 1 1 1.644 1.14c-1.442 2.164-4.053 3.385-6.86 3.245-4.582-.228-7.942-4.148-7.57-8.723.398-4.887 4.757-8.558 9.756-8.293 5.105.27 8.971 4.453 8.971 9.58 0 1.082-.178 2.148-.521 3.172-1.782 5.334-6.657 8.835-12.428 8.835z" />
            </svg>
          </div>
        )
      };

    case 'Spotify':
      return {
        key: 'Spotify',
        label: 'Spotify',
        bg: 'bg-[#1DB954]',
        avatarBg: 'bg-[#1DB954]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#1DB954]',
        borderColor: 'border-emerald-200',
        iconSvg: (
          <div className="w-full h-full bg-[#1DB954] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
            </svg>
          </div>
        )
      };

    case 'Twitch':
      return {
        key: 'Twitch',
        label: 'Twitch',
        bg: 'bg-[#9146FF]',
        avatarBg: 'bg-[#9146FF]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#9146FF]',
        borderColor: 'border-purple-200',
        iconSvg: (
          <div className="w-full h-full bg-[#9146FF] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
            </svg>
          </div>
        )
      };

    case 'Netflix':
      return {
        key: 'Netflix',
        label: 'Netflix',
        bg: 'bg-[#E50914]',
        avatarBg: 'bg-[#E50914]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#E50914]',
        borderColor: 'border-red-200',
        iconSvg: (
          <div className="w-full h-full bg-[#E50914] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M5.398 0v.006c3.028 8.556 5.37 15.175 8.348 23.596 2.344.058 4.85.398 4.854.398-2.8-7.924-5.923-16.747-8.487-24zm8.489 0v9.63L18.6 22.951c-.043-7.86-.004-15.913.002-22.95zM5.398 1.05V24c1.873-.225 2.81-.312 4.715-.398v-9.22z" />
            </svg>
          </div>
        )
      };

    case 'Apple':
      return {
        key: 'Apple',
        label: 'Apple',
        bg: 'bg-slate-900',
        avatarBg: 'bg-slate-900',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-slate-900',
        borderColor: 'border-slate-800',
        iconSvg: (
          <div className="w-full h-full bg-slate-900 rounded-[inherit] flex items-center justify-center p-2 shadow-2xs border border-white/10">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
            </svg>
          </div>
        )
      };

    case 'PayPal':
      return {
        key: 'PayPal',
        label: 'PayPal',
        bg: 'bg-[#003087]',
        avatarBg: 'bg-[#003087]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#003087]',
        borderColor: 'border-blue-200',
        iconSvg: (
          <div className="w-full h-full bg-[#003087] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106zm14.146-14.42a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z" />
            </svg>
          </div>
        )
      };

    case 'GitHub':
      return {
        key: 'GitHub',
        label: 'GitHub',
        bg: 'bg-[#181717]',
        avatarBg: 'bg-[#181717]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-slate-900',
        borderColor: 'border-slate-800',
        iconSvg: (
          <div className="w-full h-full bg-[#181717] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs border border-white/10">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
          </div>
        )
      };

    case 'Steam':
      return {
        key: 'Steam',
        label: 'Steam',
        bg: 'bg-[#171A21]',
        avatarBg: 'bg-[#171A21]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-slate-900',
        borderColor: 'border-slate-800',
        iconSvg: (
          <div className="w-full h-full bg-[#171A21] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs border border-white/10">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z" />
            </svg>
          </div>
        )
      };

    case 'Yahoo':
      return {
        key: 'Yahoo',
        label: 'Yahoo',
        bg: 'bg-[#6001D2]',
        avatarBg: 'bg-[#6001D2]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#6001D2]',
        borderColor: 'border-purple-200',
        iconSvg: (
          <div className="w-full h-full bg-[#6001D2] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12.976 15.05v4.35h-2.9v-4.35L4.5 4.6h3.25l3.78 7.5 3.74-7.5h3.23l-5.524 10.45zm4.81-2.75a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5z" />
            </svg>
          </div>
        )
      };

    case 'Outlook':
      return {
        key: 'Outlook',
        label: 'Outlook',
        bg: 'bg-[#0078D4]',
        avatarBg: 'bg-[#0078D4]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#0078D4]',
        borderColor: 'border-blue-200',
        iconSvg: (
          <div className="w-full h-full bg-[#0078D4] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
            </svg>
          </div>
        )
      };

    case 'Signal':
      return {
        key: 'Signal',
        label: 'Signal',
        bg: 'bg-[#3A76F0]',
        avatarBg: 'bg-[#3A76F0]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#3A76F0]',
        borderColor: 'border-blue-200',
        iconSvg: (
          <div className="w-full h-full bg-[#3A76F0] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs">
            <svg viewBox="0 0 24 24" fill="#FFFFFF" className="w-full h-full" aria-hidden="true">
              <path fill="#FFFFFF" d="M12 2a10 10 0 0 0-8.66 15l-1.17 4.29 4.41-1.15A10 10 0 1 0 12 2zm0 17.8a7.8 7.8 0 0 1-3.97-1.08l-.29-.17-2.61.68.7-2.54-.19-.3A7.8 7.8 0 1 1 12 19.8z" />
            </svg>
          </div>
        )
      };

    default:
      return {
        key: 'Other',
        label: 'Verified Product',
        bg: 'bg-[#7C3AED]',
        avatarBg: 'bg-[#7C3AED]',
        badge: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
        accent: 'text-[#7C3AED]',
        borderColor: 'border-[#DDD6FE]',
        iconSvg: (
          <div className="w-full h-full bg-[#7C3AED] rounded-[inherit] flex items-center justify-center p-2 shadow-2xs text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" className="w-full h-full" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
          </div>
        )
      };
  }
};

export const PlatformIcon: React.FC<PlatformIconProps> = ({
  category,
  title,
  size = 'md',
  className = ''
}) => {
  const config = getPlatformConfig(category, title);

  const sizeClasses = {
    xs: 'w-4 h-4',
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-10 h-10',
    xl: 'w-12 h-12',
    '2xl': 'w-16 h-16'
  }[size];

  return (
    <div
      className={`rounded-xl flex items-center justify-center shrink-0 shadow-xs ${sizeClasses} ${className}`}
      title={`${config.label} Platform`}
    >
      {config.iconSvg}
    </div>
  );
};
