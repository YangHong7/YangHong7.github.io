/* 只在配置的正式站点加载第三方统计，本地预览不请求计数服务。 */
(() => {
  const counters = document.getElementById('site-stats');
  if (!counters) return;
  let official;
  try { official = new URL(window.SITE_DATA.site.url); } catch { counters.hidden = true; return; }
  if (window.SITE_DATA.site.visit_statistics === false) { counters.hidden = true; return; }
  if (!['http:', 'https:'].includes(location.protocol) || location.hostname !== official.hostname || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    counters.title = '本地预览不计数，发布到正式网站后显示';
    return;
  }
  const script = document.createElement('script');
  script.src = 'https://events.vercount.one/js';
  script.async = true;
  script.onerror = () => { counters.title = '访问统计暂不可用'; };
  document.head.append(script);
})();
