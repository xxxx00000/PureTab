import React, { useState } from 'react';
import { getFaviconUrl, getInitialBadgeText } from '@/lib/favicon';
import type { SearchEngine } from '@/lib/types';

interface EngineIconProps {
  engine?: SearchEngine;
  size?: 'sm' | 'md' | 'lg';
}

export const EngineIcon: React.FC<EngineIconProps> = ({
  engine,
  size = 'md',
}) => {
  const [imgError, setImgError] = useState(false);

  const boxClass =
    size === 'sm'
      ? 'h-5 w-5 rounded-[26%] shadow-[0_2px_5px_rgba(0,0,0,0.22),inset_0_1px_0.5px_rgba(255,255,255,0.35)]'
      : size === 'lg'
        ? 'h-8 w-8 rounded-[26%] shadow-[0_3px_8px_rgba(0,0,0,0.26),inset_0_1px_0.5px_rgba(255,255,255,0.38)]'
        : 'h-7 w-7 rounded-[26%] shadow-[0_2.5px_7px_rgba(0,0,0,0.24),inset_0_1px_0.5px_rgba(255,255,255,0.36)]';

  const svgSize = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  if (!engine) {
    return (
      <span className={`inline-flex items-center justify-center bg-sky-500 text-white font-bold text-xs ${boxClass}`}>
        S
      </span>
    );
  }

  if (engine.id === 'google') {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center bg-white ${boxClass}`}>
        <svg viewBox="0 0 24 24" className={svgSize}>
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
      </span>
    );
  }

  if (engine.id === 'bing') {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${boxClass}`}
        style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)' }}
      >
        <svg viewBox="0 0 24 24" className={`${svgSize} text-white`} fill="currentColor">
          <path d="M5.2 3v14.8L9.6 21l9.2-5.3v-4.2l-6.4-2.3 1.3 3.4 2.5.9-6.6 3.7V4.6L5.2 3z" />
        </svg>
      </span>
    );
  }

  if (engine.id === 'baidu') {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${boxClass}`}
        style={{ background: 'linear-gradient(135deg, #3b82f6 0%, #2932e1 100%)' }}
      >
        <svg viewBox="0 0 24 24" className={`${svgSize} text-white`} fill="currentColor">
          <circle cx="7.2" cy="8.2" r="2.1" />
          <circle cx="11.2" cy="6" r="2.1" />
          <circle cx="15.8" cy="6.6" r="2.1" />
          <circle cx="18.2" cy="10.5" r="2" />
          <path d="M12.3 10.6c-2.6 0-4.9 2.2-5.4 4.4-.5 2.3 1.1 4 3.4 4 1.2 0 2.1-.4 3.1-.4s1.7.4 2.9.4c2.1 0 3.5-1.6 3.1-3.7-.4-2.3-4.1-4.7-7.1-4.7z" />
        </svg>
      </span>
    );
  }

  if (engine.id === 'bilibili') {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${boxClass}`}
        style={{ background: 'linear-gradient(135deg, #fb7299 0%, #f43f5e 100%)' }}
      >
        <svg viewBox="0 0 24 24" className={`${svgSize} text-white`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="7" width="18" height="13" rx="3.5" />
          <path d="M8 3l3 4M16 3l-3 4" />
          <path d="M9 12v2M15 12v2" />
        </svg>
      </span>
    );
  }

  if (engine.id === 'github') {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center bg-slate-800 border border-white/15 ${boxClass}`}>
        <svg viewBox="0 0 24 24" className={`${svgSize} text-white`} fill="currentColor">
          <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0112 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.81 0 .27.18.59.69.49A10.27 10.27 0 0022 12.26C22 6.58 17.52 2 12 2z" />
        </svg>
      </span>
    );
  }

  if (engine.id === 'zhihu') {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center text-white font-bold text-xs ${boxClass}`}
        style={{ background: 'linear-gradient(135deg, #0066ff 0%, #2563eb 100%)' }}
      >
        知
      </span>
    );
  }

  const faviconSrc = engine.customIcon || getFaviconUrl(engine.homepageUrl, 64);
  if (faviconSrc && !imgError) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center bg-white/15 border border-white/15 overflow-hidden ${boxClass}`}>
        <img
          src={faviconSrc}
          alt=""
          className={svgSize}
          onError={() => setImgError(true)}
          draggable={false}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center text-white font-bold text-xs ${boxClass}`}
      style={{
        backgroundColor: engine.iconColor || '#0284c7',
        backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 56%)',
      }}
    >
      {getInitialBadgeText(engine.name)}
    </span>
  );
};
