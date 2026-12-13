import { defineConfig, type WxtViteConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss() as unknown as NonNullable<WxtViteConfig['plugins']>[number]],
  }),
  manifest: {
    name: 'PureTab · 纯净搜索与分屏书签主页',
    short_name: 'PureTab',
    description: '纯净壁纸多引擎搜索主页，支持结果页左下角免重输跨平台切换与滚轮触底多屏书签沙盒管理',
    permissions: ['bookmarks', 'tabs', 'storage', 'favicon', 'scripting'],
    host_permissions: [
      '*://*.bing.com/*',
      '*://*.baidu.com/*',
      '*://*.google.com/*',
      '*://*.google.com.hk/*',
      '*://*.google.co.jp/*',
      '*://search.bilibili.com/*',
      '*://*.zhihu.com/*',
      '*://github.com/*',
    ],
    optional_host_permissions: ['*://*/*'],
    web_accessible_resources: [
      {
        resources: ['content-scripts/*.css', 'icon/*.png'],
        matches: ['*://*/*'],
      },
    ],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
  },
});
