export interface WallpaperPreset {
  id: string;
  name: string;
  subtitle: string;
  cssBackground: string;
  imageUrl?: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'ios-liquid-ribbon',
    name: '液态流光 · iOS',
    subtitle: '流体虹彩光学丝带',
    cssBackground:
      'radial-gradient(ellipse 78% 58% at 18% 22%, rgba(10, 132, 255, 0.58) 0%, transparent 58%), radial-gradient(ellipse 68% 56% at 84% 24%, rgba(94, 92, 230, 0.56) 0%, transparent 56%), radial-gradient(ellipse 75% 62% at 68% 84%, rgba(191, 90, 242, 0.42) 0%, transparent 60%), radial-gradient(ellipse 64% 52% at 24% 82%, rgba(48, 209, 88, 0.24) 0%, transparent 58%), linear-gradient(145deg, #050814 0%, #0b132b 46%, #120c24 100%)',
  },
  {
    id: 'aurora-night',
    name: '极光深空',
    subtitle: '静谧蓝紫流体渐变',
    cssBackground:
      'radial-gradient(ellipse at 20% 20%, #1e3a8a 0%, transparent 55%), radial-gradient(ellipse at 80% 15%, #0f766e 0%, transparent 50%), radial-gradient(ellipse at 50% 90%, #312e81 0%, transparent 60%), linear-gradient(135deg, #090d16 0%, #0f172a 55%, #090d16 100%)',
  },
  {
    id: 'misty-forest',
    name: '晨雾松林',
    subtitle: '自然温润暗调青绿',
    cssBackground:
      'radial-gradient(circle at 18% 28%, rgba(20, 83, 45, 0.72) 0%, transparent 52%), radial-gradient(circle at 82% 72%, rgba(15, 118, 110, 0.55) 0%, transparent 55%), linear-gradient(160deg, #071318 0%, #0d2329 48%, #0a1612 100%)',
  },
  {
    id: 'twilight-dune',
    name: '暮色沙丘',
    subtitle: '暖金琥珀与深灰暮云',
    cssBackground:
      'radial-gradient(circle at 75% 22%, rgba(180, 83, 9, 0.52) 0%, transparent 48%), radial-gradient(circle at 25% 78%, rgba(88, 28, 135, 0.48) 0%, transparent 55%), linear-gradient(145deg, #13111c 0%, #1f1926 52%, #121318 100%)',
  },
  {
    id: 'nordic-glacier',
    name: '北欧冰川',
    subtitle: '清透冰蓝冷峻极简',
    cssBackground:
      'radial-gradient(circle at 30% 15%, rgba(56, 189, 248, 0.35) 0%, transparent 50%), radial-gradient(circle at 78% 80%, rgba(99, 102, 241, 0.35) 0%, transparent 55%), linear-gradient(155deg, #0b132b 0%, #1c2541 50%, #0f172a 100%)',
  },
  {
    id: 'obsidian-minimal',
    name: '黑曜纯粹',
    subtitle: 'OLED 级极简深邃碳黑',
    cssBackground:
      'radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.07) 0%, transparent 55%), linear-gradient(180deg, #0a0a0c 0%, #121317 100%)',
  },
  {
    id: 'unsplash-mountain',
    name: '雪峰云海',
    subtitle: '精选高清自然风光',
    cssBackground: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
    imageUrl:
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=2400&q=85',
  },
];
