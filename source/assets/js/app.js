function readSessionObject(key) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function writeSessionObject(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Navigation remains usable when browser storage is unavailable.
  }
}

const scrollStorageKey = 'yanghong-page-scroll';
const referrerStorageKey = 'yanghong-article-referrers';
const pageScrollPositions = readSessionObject(scrollStorageKey);
const articleReferrers = readSessionObject(referrerStorageKey);
const routeNames = new Set(['home', 'recent', 'notes', 'categories', 'tags', 'life', 'gallery', 'about', 'article']);
let currentRoute = null;

function parseRoute(hash = location.hash) {
  const fullHash = hash || '#home';
  const raw = fullHash.replace(/^#/, '');
  const question = raw.indexOf('?');
  const pathname = question < 0 ? raw : raw.slice(0, question);
  const query = new URLSearchParams(question < 0 ? '' : raw.slice(question + 1));
  const [name = 'home', ...parts] = pathname.split('/');
  let selected = '';
  try {
    selected = decodeURIComponent(parts.join('/'));
  } catch {
    // Malformed links fall through to the existing empty/not-found states.
  }
  const page = routeNames.has(name) ? (name === 'recent' ? 'home' : name) : 'home';
  return { hash: fullHash, name, page, selected, section: query.get('section') || '' };
}

function isAppHash(hash) {
  return hash.startsWith('#') && routeNames.has(hash.slice(1).split(/[/?]/, 1)[0]);
}

function rememberCurrentScroll() {
  if (!currentRoute || currentRoute.page === 'article') return;
  pageScrollPositions[currentRoute.hash] = { x: scrollX, y: scrollY };
  writeSessionObject(scrollStorageKey, pageScrollPositions);
}

function articleReferrer(post) {
  const saved = articleReferrers[post.id];
  if (typeof saved === 'string' && isAppHash(saved) && parseRoute(saved).page !== 'article') return saved;
  return post.kind === 'note' ? '#life' : '#notes';
}

function article(id) {
  const post = [...POSTS, ...NOTES].find(item => item.id === id);
  if (!post) return `<div class="page-shell">
    ${pageHeading('没有找到这篇文章')}<a href="#notes" class="article-back" data-article-back>返回文章列表</a>
  </div>`;
  const backHref = articleReferrer(post);
  const backLabel = post.kind === 'note' ? '返回随笔' : '返回文章列表';
  const updated = post.updated && String(post.updated).slice(0, 10) !== String(post.date).slice(0, 10)
    ? `<span>·</span><time datetime="${esc(post.updated)}">更新于 ${formatDate(post.updated)}</time>`
    : '';
  return `<div class="article-shell${post.kind === 'note' ? ' journal-article' : ''}" data-article-id="${esc(post.id)}">
    <div class="article-breadcrumb">
      <a href="${esc(backHref)}" class="article-back" data-article-back>${post.kind === 'note' ? '随笔' : '文章'}</a>
      <span>/</span><a href="${categoryHref(post.category)}">${esc(post.category)}</a>
    </div>
    <div class="panel article-card">
      <header class="article-heading">
        <h1>${esc(post.title)}</h1>
        <div class="post-meta">
          <time datetime="${esc(post.date)}">发表于 ${formatDate(post.date)}</time>
          ${updated}<span>·</span><a href="${categoryHref(post.category)}">${esc(post.category)}</a>
        </div>
        <div class="article-tags">${tagLinks(post.tags)}</div>
      </header>
      <article class="prose">${post.html}</article>
      <footer class="article-end">
        <a href="${categoryHref(post.category)}">分类：${esc(post.category)}</a>
        <a href="${esc(backHref)}" class="article-back" data-article-back>${backLabel}</a>
      </footer>
    </div>
  </div>`;
}

function updateHeader() {
  $('.site-header').classList.toggle('scrolled', scrollY > 40);
}

function requestArticleSection(route) {
  if (!route.section) return;
  requestAnimationFrame(() => {
    if (currentRoute?.page === 'article' && currentRoute.selected === route.selected) {
      document.dispatchEvent(new CustomEvent('article-section-requested', {
        detail: { id: route.section }
      }));
    }
  });
}

function restoreRouteScroll(route) {
  const saved = route.page === 'article' ? null : pageScrollPositions[route.hash];
  if (saved && Number.isFinite(saved.y)) {
    const restore = () => {
      if (currentRoute?.hash !== route.hash) return;
      window.scrollTo({ left: Number.isFinite(saved.x) ? saved.x : 0, top: saved.y, behavior: 'instant' });
      updateHeader();
    };
    restore();
    requestAnimationFrame(restore);
  } else if (route.name === 'recent') {
    $('#recent')?.scrollIntoView({ behavior: 'smooth' });
  } else {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
}

const noteFontStyles = new Set();
function prepareNoteFont(post) {
  if (!post?.bodyFontCss || noteFontStyles.has(post.bodyFontCss)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = post.bodyFontCss;
  link.onerror = () => noteFontStyles.delete(post.bodyFontCss);
  document.head.append(link);
  noteFontStyles.add(post.bodyFontCss);
}
let renderVersion = 0;
const articleRequests = new Map();
async function loadArticleBody(post) {
  if (typeof post.html === 'string' || !post.bodyUrl) return;
  if (!articleRequests.has(post.bodyUrl)) {
    const request = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(post.bodyUrl, { signal: controller.signal });
        if (!response.ok) throw new Error('Article request failed');
        const data = await response.json();
        if (data.id !== post.id || typeof data.html !== 'string') throw new Error('Invalid article body');
        return data.html;
      } finally { clearTimeout(timer); }
    })();
    articleRequests.set(post.bodyUrl, request);
    request.catch(() => articleRequests.delete(post.bodyUrl));
  }
  post.html = await articleRequests.get(post.bodyUrl);
}
function articleLoading(post, failed = false) {
  return '<div class="article-shell' + (post.kind === 'note' ? ' journal-article' : '') + '"><section class="panel article-card"><header class="article-heading"><h1>' + esc(post.title) + '</h1></header><p role="status">' + (failed ? '正文暂时未能加载，请重试。' : '正在加载正文…') + '</p>' + (failed ? '<button class="outline-button" data-retry-article>重新加载</button>' : '') + '</section></div>';
}

async function render() {
  const route = parseRoute();
  const previousRoute = currentRoute;
  rememberCurrentScroll();
  if (previousRoute?.page === 'article' && route.page === 'article' &&
      previousRoute.selected === route.selected) {
    currentRoute = route;
    requestArticleSection(route);
    return;
  }
  if (route.page === 'article' && previousRoute && previousRoute.page !== 'article') {
    articleReferrers[route.selected] = previousRoute.hash;
    writeSessionObject(referrerStorageKey, articleReferrers);
  }
  currentRoute = route;
  const version = ++renderVersion;
  const routes = {
    home,
    notes,
    life,
    gallery: () => gallery(route.selected),
    about,
    categories: () => categoryPage(route.selected),
    tags: () => tagsPage(route.selected),
    article: () => article(route.selected)
  };
  document.body.dataset.page = route.page;
  const post = route.page === 'article'
    ? [...POSTS, ...NOTES].find(item => item.id === route.selected)
    : null;
  prepareNoteFont(post);
  const app = $('#app');
  const prerendered = !previousRoute && route.page === 'home' && app.dataset.prerendered === 'home';
  if (post && typeof post.html !== 'string' && post.bodyUrl) {
    app.removeAttribute('data-prerendered');
    app.innerHTML = articleLoading(post);
    window.scrollTo({ top: 0, behavior: 'instant' });
    try { await loadArticleBody(post); }
    catch {
      if (version !== renderVersion) return;
      app.innerHTML = articleLoading(post, true);
      return;
    }
    if (version !== renderVersion) return;
  }
  if (!prerendered) app.innerHTML = routes[route.page]();
  app.removeAttribute('data-prerendered');
  if (post?.kind === 'note' && post.bodyFontFamily) app.querySelector('.journal-article')?.style.setProperty('--journal-body-font', post.bodyFontFamily);
  const activePage = route.page === 'article' ? (post?.kind === 'note' ? 'life' : 'notes') : route.page;
  document.querySelectorAll('[data-nav]').forEach(link => {
    const active = link.dataset.nav === activePage;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const pageTitles = { home: '首页', notes: '文章', categories: '分类', tags: '标签', life: '随笔', gallery: '相册', about: '关于' };
  document.title = (route.page === 'article' ? post?.title || '文章' : pageTitles[route.page]) + ' · ' + SITE_DATA.site.title;
  restoreRouteScroll(route);
  updateHeader();
  document.dispatchEvent(new Event('page-rendered'));
  if (route.page === 'article') requestArticleSection(currentRoute);
}

try {
  history.scrollRestoration = 'manual';
} catch {
  // Scroll restoration still works without this optional browser setting.
}
window.addEventListener('hashchange', render);
window.addEventListener('scroll', updateHeader, { passive: true });
window.addEventListener('pagehide', rememberCurrentScroll);

document.addEventListener('click', event => {
  const target = event.target.closest ? event.target : event.target.parentElement;
  if (!target) return;
  if (target.closest('[data-retry-article]')) { currentRoute = null; render(); return; }
  const link = target.closest('a[href^="#"]');
  if (link && isAppHash(link.getAttribute('href'))) rememberCurrentScroll();

  // Article section links are handled by reading.js, which also updates shareable URLs.
  const anchor = target.closest('.prose a[href^="#"]');
  if (anchor && !anchor.closest('.article-card') && !isAppHash(anchor.getAttribute('href'))) {
    event.preventDefault();
    let slug;
    try {
      slug = decodeURIComponent(anchor.getAttribute('href').slice(1));
    } catch {
      return;
    }
    const normalize = text => text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');
    const headings = [...anchor.closest('.prose').querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const heading = headings.find(item => item.id === slug || normalize(item.textContent) === slug ||
      item.textContent.trim() === anchor.textContent.trim());
    heading?.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  const moreAlbums=target.closest('#album-more');
  if(moreAlbums){
    const overflow=$('#album-overflow');
    if(overflow){
      const expanded=moreAlbums.getAttribute('aria-expanded')==='true';
      overflow.hidden=expanded;
      moreAlbums.setAttribute('aria-expanded',String(!expanded));
      moreAlbums.textContent=expanded?'>> 更多':'<< 收起';
    }
    return;
  }
  const photo = target.closest('[data-photo]');
  if (photo) openPhoto(Number(photo.dataset.photo));
  if (target.closest('#search-results a')) $('#search-dialog').close();
  const recent = target.closest('a[href="#recent"]');
  if (recent && location.hash === '#recent') {
    event.preventDefault();
    $('#recent').scrollIntoView({ behavior: 'smooth' });
  }
});

const savedTheme = localStorage.getItem('yanghong-theme');
if (savedTheme) document.documentElement.dataset.theme = savedTheme;

function updateThemeButton() {
  $('#theme-button').setAttribute('aria-label',
    document.documentElement.dataset.theme === 'dark' ? '切换浅色模式' : '切换深色模式');
}

updateThemeButton();
$('#theme-button').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('yanghong-theme', next);
  updateThemeButton();
});

function search() {
  const query = $('#search-input').value.trim().toLowerCase();
  const posts = POSTS.filter(post =>
    [post.title, post.description, ...post.tags, post.category].join(' ').toLowerCase().includes(query));
  $('#search-results').innerHTML = posts.length
    ? posts.map(post => `<a class="search-result" href="${articleHref(post)}">
        <span class="post-meta">${esc(post.category)} · ${formatDate(post.date)}</span>
        <strong>${esc(post.title)}</strong>
      </a>`).join('')
    : '<p class="empty-results">没有找到相关文章，试试「FIFO」或「量化」。</p>';
}

$('#search-button').addEventListener('click', () => {
  $('#search-dialog').showModal();
  search();
  $('#search-input').focus();
});
$('#search-input').addEventListener('input', search);

let photoIndex = 0;

function showPhoto() {
  const photo = photos[photoIndex];
  if (!photo) return;
  $('#large-photo').src = photo.src;
  $('#large-photo').alt = photo.title || '';
  const photoNotice=SITE_DATA.gallery.albums?.find(album=>album.id===photo.album)?.notice||galleryNotice;
  const metadata = [`${galleryScope.indexOf(photoIndex) + 1} / ${galleryScope.length}`, photoMeta(photo)].filter(Boolean).join(' · ');
  $('#photo-caption').innerHTML = `${photo.title ? `<strong>${esc(photo.title)}</strong>` : ''}
    ${photo.subtitle ? `<span>${esc(photo.subtitle)}</span>` : ''}
    <span>${esc(metadata)}</span>
    ${photoNotice ? `<small class="photo-source-note">${esc(photoNotice)}</small>` : ''}`;
}

function openPhoto(index) {
  if (!photos[index]) return;
  photoIndex = index;
  showPhoto();
  $('#photo-dialog').showModal();
}

$('.photo-close').addEventListener('click', () => $('#photo-dialog').close());
$('.photo-prev').addEventListener('click', () => {
  photoIndex = galleryScope[(galleryScope.indexOf(photoIndex) + galleryScope.length - 1) % galleryScope.length];
  showPhoto();
});
$('.photo-next').addEventListener('click', () => {
  photoIndex = galleryScope[(galleryScope.indexOf(photoIndex) + 1) % galleryScope.length];
  showPhoto();
});
document.addEventListener('keydown', event => {
  if (!$('#photo-dialog').open) return;
  if (event.key === 'ArrowLeft') $('.photo-prev').click();
  if (event.key === 'ArrowRight') $('.photo-next').click();
});
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
}));

render();
