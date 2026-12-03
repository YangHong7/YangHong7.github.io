const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[character]));
const articleHref = post => '#article/' + encodeURIComponent(post.id);
const categoryHref = name => '#categories/' + encodeURIComponent(name);
const tagHref = name => '#tags/' + encodeURIComponent(name);
const formatDate = value => String(value ?? '').slice(0, 10).replaceAll('-', '.');
const categories = SITE_DATA.categories;
const allTags = [...new Set(POSTS.flatMap(post => post.tags))]
  .sort((first, second) => first.localeCompare(second, 'zh-CN'));
const photos = SITE_DATA.gallery.photos;

function tagLinks(tags) {
  return tags.map(tag => `<a class="tag" href="${tagHref(tag)}">${esc(tag)}</a>`).join('');
}

function postCard(post) {
  const textOnly = post.kind === "note";
  return `<article class="post-card${textOnly ? " text-only" : ""}">
    ${textOnly ? "" : `<a class="post-cover" href="${articleHref(post)}" aria-label="阅读：${esc(post.title)}">
      <img src="${esc(post.cover)}" alt="" loading="lazy">
    </a>`}
    <div class="post-copy">
      <div class="post-meta">
        <time datetime="${esc(post.date)}">${formatDate(post.date)}</time>
        <span>·</span><a href="${categoryHref(post.category)}">${esc(post.category)}</a>
      </div>
      <h2><a href="${articleHref(post)}">${esc(post.title)}</a></h2>
      <p class="post-description">${esc(post.description)}</p>
      <div class="post-bottom">
        <div class="post-tags">${tagLinks(post.tags.slice(0, 3))}</div>
        <a class="read-link" href="${articleHref(post)}">阅读全文</a>
      </div>
    </div>
  </article>`;
}

function profileCard() {
  return `<section class="panel profile-card">
    <img class="avatar" src="${esc(SITE_DATA.site.avatar)}" alt="yanghong 的头像">
    <h2>${esc(SITE_DATA.site.author)}</h2>
    <p>数字 IC · 学习与生活</p>
    <p class="profile-motto">${esc(SITE_DATA.site.motto)}</p>
    <div class="profile-stats">
      <a href="#notes"><strong>${POSTS.length}</strong><span>文章</span></a>
      <a href="#categories"><strong>${categories.length}</strong><span>分类</span></a>
      <a href="#tags"><strong>${allTags.length}</strong><span>标签</span></a>
    </div>
    <a class="profile-github" href="${esc(SITE_DATA.site.github)}" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.86c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.56 9.56 0 0 1 12 6.82c.85 0 1.71.11 2.51.34 1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>GitHub
    </a>
  </section>`;
}

function sidebar({ profileOnly = false } = {}) {
  if (profileOnly) return `<aside class="sidebar sidebar-compact">${profileCard()}</aside>`;
  return `<aside class="sidebar">
    ${profileCard()}
    <section class="panel side-panel">
      <h2>文章分类</h2>
      <div class="side-categories">${categories.map(category => `
        <a href="${categoryHref(category.name)}">
          <span>${esc(category.name)}</span>
          <span>${POSTS.filter(post => post.category === category.name).length}</span>
        </a>`).join('')}
      </div>
    </section>
    <section class="panel side-panel">
      <h2>标签</h2>
      <div class="tag-cloud small">${tagLinks(allTags.slice(0, 9))}</div>
      <a class="side-more" href="#tags">全部标签</a>
    </section>
  </aside>`;
}

function pageHeading(title, description = '') {
  return `<header class="page-heading"><h1>${esc(title)}</h1>${description ? `<p>${esc(description)}</p>` : ''}</header>`;
}

function blogLayout(main, options = {}) {
  return `<div class="blog-layout"><div class="main-column">${main}</div>${sidebar(options)}</div>`;
}

function home() {
  return `<section class="hero">
    <img class="hero-image" src="${esc(SITE_DATA.site.home_image)}" alt="首页背景">
    <div class="hero-overlay"></div>
    <div class="hero-copy">
      <h1>${esc(SITE_DATA.site.title)}</h1>
      <p class="hero-motto">${esc(SITE_DATA.site.motto)}</p>
      <p class="hero-subtitle">${esc(SITE_DATA.site.description)}</p>
      <div class="hero-actions">
        <a href="#recent" class="hero-button">开始阅读</a>
        <a href="${esc(SITE_DATA.site.github)}" class="hero-button secondary" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
    </div>
    <a href="#recent" class="scroll-cue" aria-label="向下阅读"><span></span></a>
  </section>
  <section class="home-content" id="recent">
    ${blogLayout(`<div class="panel list-heading">
      <h2>最新文章</h2>
      <div class="list-actions"><a href="#notes">全部文章 · ${POSTS.length} 篇</a></div>
    </div>
    <div class="post-list">${POSTS.slice(0, 3).map(postCard).join('')}</div>`)}
  </section>`;
}

function notes() {
  const filters = categories.map(category => `<a class="filter-chip" href="${categoryHref(category.name)}">
    ${esc(category.name)} <span>${POSTS.filter(post => post.category === category.name).length}</span>
  </a>`).join('');
  return `<div class="page-shell">
    ${blogLayout(`${pageHeading('文章', '记录学习中的理解、问题和实践。')}
      <div class="panel filter-panel" role="group" aria-label="文章分类">
        <a class="filter-chip active" href="#notes" aria-current="page">全部 <span>${POSTS.length}</span></a>
        ${filters}
      </div>
      <div class="post-list">${POSTS.map(postCard).join('')}</div>`, { profileOnly: true })}
  </div>`;
}

function categoryPage(selected) {
  if (selected) {
    const category = categories.find(item => item.name === selected);
    const posts = POSTS.filter(post => post.category === selected);
    const cover = category?.cover || '/assets/images/columns/digital-ic-sketch.jpg';
    const banner = `<header class="panel column-hero">
      <img src="${esc(cover)}" alt="${esc(selected)}专栏封面">
      <div class="column-shade"></div>
      <div class="column-copy">
        <a href="#categories" class="column-back">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h13"/></svg>全部分类
        </a>
        <h1>${esc(selected)}</h1>
        <p>${esc(category?.description || '文章分类')}</p>
        <span class="column-count">${posts.length} 篇文章</span>
      </div>
    </header>`;
    const list = posts.length
      ? `<div class="post-list">${posts.map(postCard).join('')}</div>`
      : `<section class="panel empty-state">
          <h2>这里还没有文章</h2>
          <p>之后的生活随笔可以放在这个分类里。</p>
          <a class="outline-button" href="#life">查看随笔排版示例</a>
        </section>`;
    return `<div class="page-shell category-detail">${blogLayout(banner + list, { profileOnly: true })}</div>`;
  }
  const cards = categories.map(category => `<a class="panel category-card" href="${categoryHref(category.name)}">
    <div class="category-cover"><img src="${esc(category.cover)}" alt="${esc(category.name)}专栏封面" loading="lazy"></div>
    <div class="category-copy">
      <h2>${esc(category.name)}<span>${POSTS.filter(post => post.category === category.name).length} 篇</span></h2>
      <p>${esc(category.description)}</p>
    </div>
  </a>`).join('');
  return `<div class="page-shell">
    ${blogLayout(pageHeading('分类', categories.length + ' 个分类，' + POSTS.length + ' 篇文章。') +
      `<div class="category-grid">${cards}</div>`, { profileOnly: true })}
  </div>`;
}

function tagsPage(selected) {
  const posts = selected ? POSTS.filter(post => post.tags.includes(selected)) : POSTS;
  const cloud = allTags.map(tag => `<a class="directory-tag${tag === selected ? ' selected' : ''}"
    href="${tagHref(tag)}" ${tag === selected ? 'aria-current="page"' : ''}>
    ${esc(tag)}<sup>${POSTS.filter(post => post.tags.includes(tag)).length}</sup>
  </a>`).join('');
  const heading = `<section class="tag-directory">
    <header>
      <h1><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 4h8l10 10-7 7L3 10V4Z"/><circle cx="7.5" cy="8" r="1"/></svg>文章标签</h1>
      <p>共 ${allTags.length} 个标签</p>
    </header>
    <div class="directory-cloud">${cloud}</div>
  </section>`;
  const rows = posts.map(post => `<article class="tag-timeline-row">
    <time datetime="${esc(post.date)}">${formatDate(post.date)}</time>
    <div>
      <h3><a href="${articleHref(post)}">${esc(post.title)}</a></h3>
      <div class="archive-meta">
        <a href="${categoryHref(post.category)}">${esc(post.category)}</a><span>·</span>
        ${post.tags.map(tag => `<a href="${tagHref(tag)}">${esc(tag)}</a>`).join(' ')}
      </div>
    </div>
  </article>`).join('');
  const archive = `<section class="panel tag-archive">
    <header>
      <h2>${selected ? '标签：' + esc(selected) : '全部文章'}</h2>
      <span>${posts.length} 篇</span>
      ${selected ? '<a href="#tags">清除筛选</a>' : ''}
    </header>
    <div class="tag-timeline">${rows || '<p class="empty-state">暂无相关文章。</p>'}</div>
  </section>`;
  return `<div class="page-shell tags-page">${blogLayout(heading + archive, { profileOnly: true })}</div>`;
}

function journalEntry(note) { return postCard(note); }

function life() {
  const feed = NOTES.length
    ? `<div class="journal-feed">${NOTES.map(journalEntry).join('')}</div>`
    : '<section class="panel empty-state">还没有随笔。</section>';
  return `<div class="page-shell journal-shell">
    ${blogLayout(pageHeading('随笔', '偶尔放下技术，写写生活。') + feed, { profileOnly: true })}
  </div>`;
}

function photoMeta(photo) {
  return [photo.date ? String(photo.date).slice(0, 10) : '', photo.location]
    .filter(Boolean).map(String).join(' · ');
}

function photoCard(photo, index) {
  const metadata = photoMeta(photo);
  return `<figure class="gallery-item">
    <button type="button" class="photo-tile" data-photo="${index}" aria-label="${esc(photo.title ? '查看照片：' + photo.title : '查看照片')}">
      <img src="${esc(photo.src)}" alt="${esc(photo.title)}" loading="lazy">
    </button>
    <figcaption class="photo-caption">
      ${photo.title ? `<strong>${esc(photo.title)}</strong>` : ''}
      ${photo.subtitle ? `<span>${esc(photo.subtitle)}</span>` : ''}
      ${metadata ? `<span class="photo-meta">${esc(metadata)}</span>` : ''}
    </figcaption>
  </figure>`;
}

let galleryScope=photos.map((_,index)=>index);
let galleryNotice=SITE_DATA.gallery.notice||'';
function photoSortTime(photo) {
  const explicit=Date.parse(photo.added||photo.date||'');
  if(Number.isFinite(explicit))return explicit;
  const upload=String(photo.src||'').match(/-(\d{13})-[a-f0-9]+\.[a-z]+$/i);
  return upload?Number(upload[1]):0;
}
function gallery(selected) {
  const albums=SITE_DATA.gallery.albums||[{id:'default',title:SITE_DATA.gallery.title,notice:SITE_DATA.gallery.notice}];
  if(!selected){
    const albumCard=album=>{
      const entries=photos.filter(photo=>photo.album===album.id);
      const cover=album.cover||entries[0]?.src;
      return '<a class="panel album-card" href="#gallery/'+encodeURIComponent(album.id)+'">'+(cover?'<img src="'+esc(cover)+'" alt="'+esc(album.title)+'" loading="lazy">':'<div class="album-placeholder">暂无照片</div>')+'<div class="album-copy"><h2>'+esc(album.title)+'</h2><span>'+entries.length+' 张</span></div></a>';
    };
    const firstAlbums=albums.slice(0,3).map(albumCard).join('');
    const moreAlbums=albums.length>3?'<button class="album-more" id="album-more" type="button" aria-expanded="false" aria-controls="album-overflow">&gt;&gt; 更多 <span>'+ (albums.length-3) +'</span></button>':'';
    const overflow=albums.length>3?'<div class="album-strip album-overflow" id="album-overflow" hidden>'+albums.slice(3).map(albumCard).join('')+'</div>':'';
    galleryScope=photos.map((photo,index)=>({index,time:photoSortTime(photo)})).sort((a,b)=>b.time-a.time||b.index-a.index).map(entry=>entry.index);
    galleryNotice=SITE_DATA.gallery.notice||'';
    const latest=galleryScope.map(index=>photoCard(photos[index],index)).join('');
    return '<div class="page-shell gallery-shell gallery-home">'+pageHeading('相册','一些想留下的风景。')+'<section class="album-topics" aria-label="主题相册"><div class="album-directory"><h2>主题相册</h2><span>'+albums.length+' 个相册</span></div><div class="album-strip">'+(firstAlbums||'<p class="empty-state">还没有相册，可以在本地面板中创建。</p>')+moreAlbums+'</div>'+overflow+'</section><section class="panel gallery-panel latest-gallery"><div class="gallery-heading"><h2>最新照片</h2><span>'+photos.length+' 张照片 · 点击放大</span></div><div class="gallery-grid">'+latest+'</div>'+(!photos.length?'<p class="empty-state">还没有照片。</p>':'')+'<p class="sample-note">'+esc(galleryNotice)+'</p></section></div>';
  }
  const album=selected==='all'?null:albums.find(item=>item.id===selected);
  if(selected!=='all'&&!album)return '<div class="page-shell">'+pageHeading('没有找到这个相册')+'<a href="#gallery">返回全部相册</a></div>';
  galleryScope=photos.map((photo,index)=>({photo,index})).filter(entry=>!album||entry.photo.album===album.id).map(entry=>entry.index);
  galleryNotice=album?.notice||SITE_DATA.gallery.notice||'';
  return '<div class="page-shell gallery-shell"><a class="album-back" href="#gallery">全部相册</a>'+pageHeading(album?.title||'全部照片',album?.description||'')+'<section class="panel gallery-panel"><div class="gallery-heading"><h2>'+esc(album?.title||'全部照片')+'</h2><span>'+galleryScope.length+' 张照片 · 点击放大</span></div><div class="gallery-grid">'+galleryScope.map(index=>photoCard(photos[index],index)).join('')+'</div>'+(!galleryScope.length?'<p class="empty-state">这个相册暂时没有照片。</p>':'')+'<p class="sample-note">'+esc(galleryNotice)+'</p></section></div>';
}

function about() {
  const page = PAGES.about;
  const [intro, ...sections] = page.sections;
  const introduction = intro
    ? `<h2>${esc(intro.title)}</h2><div class="prose">${intro.html}</div>`
    : `<div class="prose">${page.html}</div>`;
  const details = sections.map(section => `<section class="about-card${section.title === '联系方式' ? ' about-contact' : ''}">
    <h2>${esc(section.title)}</h2><div class="prose">${section.html}</div>
  </section>`).join('');
  return `<div class="page-shell about-page">
    ${pageHeading(page.title)}
    <section class="panel about-intro">
      <div class="about-identity">
        <img class="avatar about-avatar" src="${esc(SITE_DATA.site.avatar)}" alt="${esc(SITE_DATA.site.author)} 的头像">
        <p class="about-name">${esc(SITE_DATA.site.author)}</p>
      </div>
      <div class="about-intro-content">${introduction}</div>
    </section>
    <div class="about-details-grid">${details}</div>
  </div>`;
}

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
  return `<div class="article-shell" data-article-id="${esc(post.id)}">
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

function render() {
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
  $('#app').innerHTML = routes[route.page]();
  const post = route.page === 'article'
    ? [...POSTS, ...NOTES].find(item => item.id === route.selected)
    : null;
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
  if (route.page === 'article') requestArticleSection(route);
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
