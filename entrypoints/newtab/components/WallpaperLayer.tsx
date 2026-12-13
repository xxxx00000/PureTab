import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import type { WallpaperSettings } from '@/lib/types';
import { WALLPAPER_PRESETS } from '@/lib/wallpapers';

interface WallpaperLayerProps {
  settings: WallpaperSettings;
  isBookmarkView: boolean;
}

export const WallpaperLayer: React.FC<WallpaperLayerProps> = ({
  settings,
  isBookmarkView,
}) => {
  const customWallpaper = useLiveQuery(
    () => db.wallpapers.get('active-custom-wallpaper'),
    [],
  );

  const activePreset =
    WALLPAPER_PRESETS.find((p) => p.id === settings.presetId) ?? WALLPAPER_PRESETS[0];

  const backgroundImageUrl =
    settings.mode === 'custom' && customWallpaper?.dataUrl
      ? customWallpaper.dataUrl
      : activePreset.imageUrl;

  // 进入书签分屏时略微提升暗度与景深毛玻璃，保证密集书签文字极佳可读性
  const effectiveBlur = isBookmarkView
    ? Math.max(settings.blurPx, 10)
    : settings.blurPx;
  const effectiveOverlay = isBookmarkView
    ? Math.min(0.82, Math.max(settings.overlayOpacity + 0.22, 0.45))
    : settings.overlayOpacity;

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none">
      <div
        className="absolute inset-0 transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]"
        style={{
          background: activePreset.cssBackground,
          transform: isBookmarkView ? 'scale(1.045)' : 'scale(1.01)',
        }}
      />

      {backgroundImageUrl && (
        <img
          src={backgroundImageUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]"
          style={{
            transform: isBookmarkView ? 'scale(1.055)' : 'scale(1.01)',
          }}
        />
      )}

      <div
        className="absolute inset-0 transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
        style={{
          backgroundColor: `rgba(6, 10, 20, ${effectiveOverlay})`,
          WebkitBackdropFilter:
            effectiveBlur > 0 ? `blur(${effectiveBlur}px)` : undefined,
          backdropFilter: effectiveBlur > 0 ? `blur(${effectiveBlur}px)` : undefined,
        }}
      />
    </div>
  );
};
