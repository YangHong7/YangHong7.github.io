(() => {
  'use strict';
  if (window.__articleReadingInstalled) return;
  window.__articleReadingInstalled = true;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrowScreen = window.matchMedia('(max-width: 1100px)');
  const copyTimers = new WeakMap();
  let current = null;
  let scrollFrame = 0;
  let jumpFrame = 0;
  let noticeTimer = 0;
  let previewSource = null;
  let imageDialog = null;
  let previewImage = null;
  let previewCaption = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const notice = element('div', 'reading-notice');
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  notice.setAttribute('aria-atomic', 'true');
  document.body.append(notice);

  function announce(message) {
    clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.classList.add('is-visible');
    noticeTimer = window.setTimeout(() => {
      notice.classList.remove('is-visible');
      notice.textContent = '';
    }, 2500);
  }

  function articleLocation() {
    const hash = location.hash.slice(1);
    const queryIndex = hash.indexOf('?');
    const route = queryIndex < 0 ? hash : hash.slice(0, queryIndex);
    if (!route.startsWith('article/')) return null;
    try {
      const id = decodeURIComponent(route.slice(8));
      const params = new URLSearchParams(queryIndex < 0 ? '' : hash.slice(queryIndex + 1));
      return { id, section: params.get('section') || '' };
    } catch {
      return null;
    }
  }

  function sectionHash(id) {
    return '#article/' + encodeURIComponent(current.articleId) + '?section=' + encodeURIComponent(id);
  }

  function sectionURL(id) {
    const url = new URL(location.href);
    url.hash = sectionHash(id);
    return url.href;
  }

  function headerOffset() {
    const header = document.querySelector('.site-header');
    const height = header ? header.getBoundingClientRect().height : 76;
    return Math.ceil(height) + 20;
  }

  function normalized(value) {
    return value.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');
  }

  function updateCurrentSection() {
    scrollFrame = 0;
    if (!current || !current.tocHeadings.length) return;
    const offset = headerOffset() + 12;
    let active = current.tocHeadings[0];
    for (const heading of current.tocHeadings) {
      if (heading.getBoundingClientRect().top <= offset) active = heading;
      else break;
    }
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3) {
      active = current.tocHeadings[current.tocHeadings.length - 1];
    }
    if (current.activeId === active.id) return;
    current.activeId = active.id;
    for (const link of current.links) {
      const selected = link.dataset.readingSection === active.id;
      link.classList.toggle('is-current', selected);
      if (selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    for (const group of current.groups || []) {
      const activeGroup = group.headings.includes(active.id);
      group.item.classList.toggle('is-active', activeGroup);
      if (group.toggle) {
        const open = activeGroup || group.pinned;
        group.children.hidden = !open;
        group.toggle.setAttribute('aria-expanded', String(open));
        group.toggle.setAttribute('aria-label', (open ? '收起' : '展开') + '子目录：' + group.label);
      }
    }
    const activeLink = current.links.find(link => link.dataset.readingSection === active.id);
    const list = current.tocList;
    if (activeLink && list && current.details.open) {
      const linkBox = activeLink.getBoundingClientRect();
      const listBox = list.getBoundingClientRect();
      if (linkBox.top < listBox.top) list.scrollTop -= listBox.top - linkBox.top + 8;
      else if (linkBox.bottom > listBox.bottom) list.scrollTop += linkBox.bottom - listBox.bottom + 8;
    }
  }

  function scheduleSectionUpdate() {
    if (current && !scrollFrame) scrollFrame = requestAnimationFrame(updateCurrentSection);
  }

  function findHeading(id, label) {
    if (!current) return null;
    const exact = current.allHeadings.find(heading => heading.id === id)
      || current.allHeadings.find(heading => normalized(current.labels.get(heading)) === normalized(id))
      || (label ? current.allHeadings.find(heading => current.labels.get(heading) === label.trim()) : null);
    if (exact) return exact;

    // Old Markdown contents lists may retain a longer title or a generic ending.
    // Resolve only an unambiguous, substantial prefix; never guess from short labels.
    const prefixKey = value => normalized(value).replace(/[-_]+/g, '-').replace(/-?(?:示例|详解)$/u, '');
    const needles = [id, label].filter(Boolean).map(prefixKey).filter(value => [...value].length >= 8);
    const matches = current.allHeadings.filter(heading => {
      const candidates = [heading.id, current.labels.get(heading)].map(prefixKey);
      return needles.some(needle => candidates.some(candidate =>
        [...candidate].length >= 8 && (needle.startsWith(candidate) || candidate.startsWith(needle))
      ));
    });
    return matches.length === 1 ? matches[0] : null;
  }

  function isAppLink(href) {
    return /^#(?:home|recent|notes|categories|tags|life|gallery|about|article)(?:[/?]|$)/.test(href);
  }

  function scrollToSection(id, smooth = false, focus = false) {
    cancelAnimationFrame(jumpFrame);
    jumpFrame = requestAnimationFrame(() => {
      jumpFrame = 0;
      const heading = findHeading(id);
      if (!heading) return;
      if (focus) heading.focus({ preventScroll: true });
      const top = Math.max(0, window.scrollY + heading.getBoundingClientRect().top - headerOffset());
      window.scrollTo({ top, behavior: smooth && !reducedMotion.matches ? 'smooth' : 'instant' });
      scheduleSectionUpdate();
    });
  }

  function selectSection(heading, smooth = true) {
    if (!current || !heading) return;
    try {
      history.replaceState(history.state, '', sectionHash(heading.id));
    } catch {
      location.hash = sectionHash(heading.id);
    }
    scrollToSection(heading.id, smooth, true);
  }

  function placeTOC() {
    if (!current) return;
    current.shell.style.setProperty('--reading-top', headerOffset() + 'px');
    if (!current.toc) return;
    const narrow = narrowScreen.matches;
    if (current.narrow !== narrow) {
      current.details.open = !narrow;
      current.narrow = narrow;
    }
    if (narrow) current.card.insertBefore(current.toc, current.prose);
    else current.shell.append(current.toc);
    scheduleSectionUpdate();
  }

  function createTOC() {
    if (!current.tocHeadings.length) return;
    const toc = element('aside', 'article-toc');
    toc.setAttribute('aria-label', '文章目录');
    const details = element('details', 'reading-toc-panel');
    const summary = element('summary', 'reading-toc-summary');
    const chapters = current.tocHeadings.filter(heading => heading.tagName === 'H2').length;
    summary.append(element('span', '', '文章目录'), element('span', 'reading-toc-count', chapters ? chapters + ' 章' : current.tocHeadings.length + ' 节'));
    const nav = element('nav', 'reading-toc-list');
    nav.setAttribute('aria-label', '文章章节');
    const list = element('ol', 'reading-toc-items');
    current.groups = [];
    let group = null;
    for (const heading of current.tocHeadings) {
      const label = current.labels.get(heading);
      const link = element('a', 'reading-toc-link', label);
      link.href = sectionHash(heading.id);
      link.title = label;
      link.dataset.readingSection = heading.id;
      if (heading.tagName === 'H2') {
        const item = element('li', 'reading-toc-group');
        const row = element('div', 'reading-toc-row');
        const children = element('ol', 'reading-toc-children');
        children.hidden = true;
        row.append(link);
        item.append(row, children);
        list.append(item);
        group = {item, row, children, headings:[heading.id], pinned:false, toggle:null, label};
        current.groups.push(group);
      } else {
        const item = element('li', 'reading-toc-subsection');
        item.append(link);
        if (group) {
          group.children.append(item);
          group.headings.push(heading.id);
        } else list.append(item);
      }
      current.links.push(link);
    }
    for (const entry of current.groups) {
      if (!entry.children.children.length) { entry.children.remove(); continue; }
      const toggle = element('button', 'reading-toc-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', '展开子目录：' + entry.label);
      toggle.addEventListener('click', () => {
        entry.pinned = entry.children.hidden;
        entry.children.hidden = !entry.pinned;
        toggle.setAttribute('aria-expanded', String(entry.pinned));
        toggle.setAttribute('aria-label', (entry.pinned ? '收起' : '展开') + '子目录：' + entry.label);
      });
      entry.toggle = toggle;
      entry.row.append(toggle);
    }
    nav.append(list);
    details.append(summary, nav);
    toc.append(details);
    current.toc = toc;
    current.details = details;
    current.tocList = nav;
  }

  function enhanceHeadings() {
    const headingSet = new Set(current.allHeadings);
    const usedIds = new Set([...document.querySelectorAll('[id]')].filter(node => !headingSet.has(node)).map(node => node.id));
    current.allHeadings.forEach((heading, index) => {
      const label = heading.textContent.trim();
      current.labels.set(heading, label);
      const base = heading.id || normalized(label) || 'section-' + (index + 1);
      let id = base;
      let suffix = 2;
      while (usedIds.has(id)) id = base + '-' + suffix++;
      usedIds.add(id);
      heading.id = id;
      heading.tabIndex = -1;
      heading.classList.add('reading-heading');
      const button = element('button', 'reading-heading-link');
      button.type = 'button';
      button.dataset.readingPermalink = id;
      button.setAttribute('aria-label', '复制章节链接：' + label);
      button.title = '复制此章节的永久链接';
      heading.append(button);
    });
  }

  function codeLanguage(code, pre) {
    const className = [...code.classList, ...pre.classList].find(name => /^(?:language|lang)-/i.test(name));
    const language = code.dataset.language || pre.dataset.language || (className ? className.replace(/^(?:language|lang)-/i, '') : '');
    const names = { js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', cpp: 'C++', c: 'C', cs: 'C#', csharp: 'C#', py: 'Python', python: 'Python', sh: 'Shell', bash: 'Bash', powershell: 'PowerShell', ps1: 'PowerShell', verilog: 'Verilog', systemverilog: 'SystemVerilog', sv: 'SystemVerilog', html: 'HTML', css: 'CSS', json: 'JSON', yaml: 'YAML', yml: 'YAML', md: 'Markdown', markdown: 'Markdown', text: '纯文本', plaintext: '纯文本' };
    return names[language.toLowerCase()] || language || '代码';
  }

  function enhanceCode() {
    for (const code of current.prose.querySelectorAll('pre > code')) {
      const pre = code.parentElement;
      if (pre.parentElement.classList.contains('reading-code-block')) continue;
      const wrapper = element('div', 'reading-code-block');
      const toolbar = element('div', 'reading-code-tools');
      const label = element('span', 'reading-code-language', codeLanguage(code, pre));
      const button = element('button', 'reading-code-copy', '复制代码');
      button.type = 'button';
      button.dataset.readingCopy = '';
      button.setAttribute('aria-label', '复制代码');
      toolbar.append(label, button);
      pre.before(wrapper);
      wrapper.append(toolbar, pre);
    }
  }

  function createImageDialog() {
    if (imageDialog || typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
    imageDialog = element('dialog', 'reading-image-dialog');
    imageDialog.setAttribute('aria-label', '正文图片预览');
    const close = element('button', 'reading-image-close', '关闭');
    close.type = 'button';
    close.autofocus = true;
    close.setAttribute('aria-label', '关闭图片预览');
    const figure = element('figure', 'reading-image-figure');
    previewImage = element('img', 'reading-image-full');
    previewCaption = element('figcaption', 'reading-image-caption');
    figure.append(previewImage, previewCaption);
    imageDialog.append(close, figure);
    document.body.append(imageDialog);
    close.addEventListener('click', () => imageDialog.close());
    imageDialog.addEventListener('click', event => {
      if (event.target === imageDialog) imageDialog.close();
    });
    imageDialog.addEventListener('close', () => {
      previewImage.removeAttribute('src');
      if (previewSource?.isConnected) previewSource.focus({ preventScroll: true });
      previewSource = null;
    });
  }

  function enhanceImages() {
    createImageDialog();
    if (!imageDialog) return;
    for (const image of current.prose.querySelectorAll('img')) {
      if (image.closest('a')) continue;
      image.classList.add('reading-zoomable');
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      image.setAttribute('aria-label', '放大图片：' + (image.alt || '正文图片'));
      image.title = '点击放大图片';
    }
  }

  function openImage(image) {
    if (!imageDialog || imageDialog.open || !image) return;
    previewSource = image;
    previewImage.src = image.currentSrc || image.src;
    previewImage.alt = image.alt || '';
    previewCaption.textContent = image.alt || '';
    previewCaption.hidden = !image.alt;
    imageDialog.showModal();
    imageDialog.scrollTop = 0;
  }

  async function copyText(value) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Local files and denied clipboard permissions may still allow a user-initiated copy.
    }
    const field = element('textarea', 'reading-copy-buffer');
    field.value = value;
    field.readOnly = true;
    field.setAttribute('aria-label', '待复制的文本');
    const active = document.activeElement;
    const selection = window.getSelection();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange()) : [];
    document.body.append(field);
    let copied = false;
    try {
      field.focus({ preventScroll: true });
      field.select();
      copied = document.execCommand('copy') === true;
    } catch {
      copied = false;
    } finally {
      field.remove();
      if (active?.isConnected && typeof active.focus === 'function') active.focus({ preventScroll: true });
      if (selection) {
        selection.removeAllRanges();
        for (const range of ranges) selection.addRange(range);
      }
    }
    return copied;
  }

  async function copyWithFeedback(button, value, isCode) {
    if (button.disabled) return;
    clearTimeout(copyTimers.get(button));
    button.disabled = true;
    const copied = await copyText(value);
    button.disabled = false;
    const message = copied ? (isCode ? '代码已复制' : '章节链接已复制') : '复制失败，请手动选择后复制';
    announce(message);
    if (isCode) button.textContent = copied ? '已复制' : '复制失败';
    button.classList.toggle('copy-failed', !copied);
    button.classList.toggle('copy-done', copied);
    copyTimers.set(button, window.setTimeout(() => {
      if (isCode) button.textContent = '复制代码';
      button.classList.remove('copy-done', 'copy-failed');
    }, 2000));
  }

  function enhanceArticle() {
    cancelAnimationFrame(jumpFrame);
    cancelAnimationFrame(scrollFrame);
    jumpFrame = scrollFrame = 0;
    if (imageDialog?.open) imageDialog.close();
    const shell = document.querySelector('.article-shell');
    const card = shell?.querySelector('.article-card');
    const prose = card?.querySelector('article.prose');
    const route = articleLocation();
    if (!shell || !card || !prose || !route || document.body.dataset.page !== 'article') {
      current = null;
      return;
    }
    if (current?.prose === prose) {
      placeTOC();
      if (route.section) scrollToSection(route.section);
      return;
    }
    current = { shell, card, prose, articleId: route.id, allHeadings: [...prose.querySelectorAll('h1,h2,h3,h4,h5,h6')], tocHeadings: [...prose.querySelectorAll('h2,h3')], labels: new Map(), links: [], toc: null, details: null, tocList: null, activeId: '', narrow: null };
    shell.classList.add('reading-enhanced');
    shell.classList.toggle('reading-without-toc', !current.tocHeadings.length);
    enhanceHeadings();
    createTOC();
    enhanceCode();
    enhanceImages();
    placeTOC();
    scheduleSectionUpdate();
    if (route.section) scrollToSection(route.section);
  }

  document.addEventListener('click', event => {
    if (!current || !(event.target instanceof Element)) return;
    const target = event.target;
    const copyButton = target.closest('[data-reading-copy]');
    if (copyButton && current.prose.contains(copyButton)) {
      const code = copyButton.closest('.reading-code-block').querySelector('pre > code');
      if (code) copyWithFeedback(copyButton, code.textContent, true);
      return;
    }
    const permalink = target.closest('[data-reading-permalink]');
    if (permalink && current.prose.contains(permalink)) {
      const heading = findHeading(permalink.dataset.readingPermalink);
      if (heading) {
        selectSection(heading, false);
        copyWithFeedback(permalink, sectionURL(heading.id), false);
      }
      return;
    }
    const summary = target.closest('.reading-toc-summary');
    if (summary && current.toc?.contains(summary) && !narrowScreen.matches) {
      event.preventDefault();
      return;
    }
    const tocLink = target.closest('a[data-reading-section]');
    if (tocLink && current.toc?.contains(tocLink) && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      event.preventDefault();
      selectSection(findHeading(tocLink.dataset.readingSection));
      return;
    }
    const anchor = target.closest('a[href^="#"]');
    if (anchor && current.prose.contains(anchor) && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      const href = anchor.getAttribute('href');
      if (isAppLink(href)) return;
      event.preventDefault();
      event.stopPropagation();
      let id;
      try { id = decodeURIComponent(href.slice(1)); } catch {
        announce('未找到对应章节');
        return;
      }
      const heading = findHeading(id, anchor.textContent);
      if (heading) selectSection(heading);
      else announce('未找到对应章节');
      return;
    }
    const image = target.closest('img.reading-zoomable');
    if (image && current.prose.contains(image)) openImage(image);
  }, true);

  document.addEventListener('keydown', event => {
    if (!current || !(event.target instanceof Element)) return;
    const image = event.target.closest('img.reading-zoomable');
    if (image && current.prose.contains(image) && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openImage(image);
    }
  });
  document.addEventListener('page-rendered', enhanceArticle);
  document.addEventListener('article-section-requested', event => {
    if (current && typeof event.detail?.id === 'string' && event.detail.id) scrollToSection(event.detail.id);
  });
  document.addEventListener('load', event => {
    if (current && event.target instanceof HTMLImageElement && current.prose.contains(event.target)) scheduleSectionUpdate();
  }, true);
  window.addEventListener('scroll', scheduleSectionUpdate, { passive: true });
  window.addEventListener('resize', () => { placeTOC(); scheduleSectionUpdate(); }, { passive: true });
  narrowScreen.addEventListener('change', placeTOC);
  enhanceArticle();
})();
