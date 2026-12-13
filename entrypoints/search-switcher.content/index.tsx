import './style.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { SwitcherWidget } from './SwitcherWidget';

export default defineContentScript({
  matches: [
    '*://*.bing.com/*',
    '*://*.baidu.com/*',
    '*://*.google.com/*',
    '*://*.google.com.hk/*',
    '*://*.google.co.jp/*',
    '*://search.bilibili.com/*',
    '*://*.zhihu.com/*',
    '*://github.com/*',
  ],
  cssInjectionMode: 'ui',
  runAt: 'document_idle',

  async main(ctx) {
    // 防止在动态脚本重复匹配场景下二次挂载
    if (document.querySelector('puretab-search-switcher')) {
      return;
    }

    const ui = await createShadowRootUi(ctx, {
      name: 'puretab-search-switcher',
      position: 'inline',
      anchor: 'body',
      onMount(container) {
        const mountPoint = document.createElement('div');
        container.append(mountPoint);
        const root = ReactDOM.createRoot(mountPoint);
        root.render(<SwitcherWidget />);
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });

    ui.mount();
  },
});
