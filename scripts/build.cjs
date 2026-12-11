const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');
const katex = require('katex');
const { Marked } = require('marked');

function readFrontMatter(text, filename) {
  const match = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`${filename}: 缺少 YAML 文章头（---）`);
  return { meta: yaml.load(match[1]) || {}, body: match[2] };
}

function renderMarkdown(body, math = false) {
  const renderer = new Marked({ gfm: true });
  const ids = new Map();
  renderer.use({ renderer: { heading(token) {
    const plain = token.text.replace(/<[^>]*>/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s+/g, '-');
    const count = ids.get(plain) || 0; ids.set(plain, count + 1);
    return `<h${token.depth} id="${plain}${count ? '-'+count : ''}">${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
  }}});
  if (math) renderer.use({ extensions: [
    { name: 'displayMath', level: 'block', start: src => src.indexOf('$$'),
      tokenizer(src) { const m = /^\$\$[ \t]*\r?\n([\s\S]+?)\r?\n[ \t]*\$\$(?:\r?\n|$)/.exec(src); if(m) return {type:'displayMath',raw:m[0],text:m[1]}; },
      renderer(token) { return '<div class="math-block">'+katex.renderToString(token.text,{displayMode:true,throwOnError:true,strict:'warn'})+'</div>\n'; } },
    { name: 'inlineMath', level: 'inline', start: src => src.indexOf('$'),
      tokenizer(src) { const m = /^\$(?!\$)((?:\\.|[^\\$\n])+?)\$(?!\$)/.exec(src); if(m)return {type:'inlineMath',raw:m[0],text:m[1]}; },
      renderer(token) { return katex.renderToString(token.text,{throwOnError:true,strict:'warn'}); } }
  ]});
  return renderer.parse(body);
}

function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry => {
    const file=path.join(dir,entry.name);
    if(entry.isSymbolicLink())throw new Error('源码中不支持符号链接：'+file);
    return entry.isDirectory()?markdownFiles(file):entry.name.endsWith('.md')?[file]:[];
  }).sort();
}
function build({root=path.resolve(__dirname,'..'),includeAudio=false}={}) {
  const source=path.join(root,'source'),output=path.resolve(root,'dist');
  if(path.dirname(output)!==path.resolve(root)||path.basename(output)!=='dist'||(fs.existsSync(output)&&fs.lstatSync(output).isSymbolicLink()))throw new Error('拒绝清理非项目 dist 目录');
  const data=name=>yaml.load(fs.readFileSync(path.join(source,'_data',name+'.yml'),'utf8').replace(/^\uFEFF/,''));
  const site={...data('site')},categories=data('categories')||[],gallery=require('./gallery-model.cjs').normalizeGallery(data('gallery')||{photos:[]}),music=data('music')||{tracks:[]};
  const base=site.base||'/';
  if(!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base))throw new Error('site.yml 的 base 必须是 / 或 /仓库名/');
  const used=new Set();
  const readPosts=(directory,kind)=>markdownFiles(path.join(source,directory)).flatMap(file=>{
    const {meta,body}=readFrontMatter(fs.readFileSync(file,'utf8'),file);
    if(meta.draft===true)return [];
    if(!meta.title||!meta.date)throw new Error(`${file}: title 和 date 必填`);
    const date=meta.date instanceof Date?meta.date.toISOString().slice(0,10):String(meta.date).slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date)))throw new Error(`${file}: 日期应为 YYYY-MM-DD`);
    const updated=meta.updated?(meta.updated instanceof Date?meta.updated.toISOString().slice(0,10):String(meta.updated).slice(0,10)):null;
    if(updated&&(!/^\d{4}-\d{2}-\d{2}$/.test(updated)||Number.isNaN(Date.parse(updated))))throw new Error(`${file}: updated 应为 YYYY-MM-DD`);
    const id=String(meta.slug||path.basename(file,'.md'));
    if(used.has(id))throw new Error('重复文章标识：'+id);used.add(id);
    const category=meta.category||(Array.isArray(meta.categories)?meta.categories[0]:meta.categories)||(kind==='note'?'想法':'未分类');
    if(!categories.some(item=>item.name===category))categories.push({name:category,description:'',cover:'/assets/images/columns/digital-ic-sketch.jpg'});
    const html=renderMarkdown(body,meta.katex===true);
    const description=meta.description||body.replace(/<!--.*?-->/gs,'').replace(/[#*`>$]/g,'').trim().slice(0,100);
    return [{id,title:String(meta.title),date,updated,category,tags:meta.tags?(Array.isArray(meta.tags)?meta.tags:[meta.tags]):[],description,cover:meta.cover||'/assets/images/home.jpg',explicitCover:typeof meta.cover==='string'&&meta.cover.trim().length>0,html,demo:meta.demo===true,kind}];
  });
  const regular=readPosts('_posts','post'),notes=readPosts('_notes','note');
  const sort=(a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id);
  const posts=[...regular,...notes].filter(post=>!post.demo).sort(sort);
  notes.sort(sort);
  const pages={};
  for(const file of markdownFiles(path.join(source,'_pages'))){const {meta,body}=readFrontMatter(fs.readFileSync(file,'utf8'),file);const sections=body.split(/^## +/m).slice(1).map(section=>{const newline=section.indexOf('\n');return {title:section.slice(0,newline).trim(),html:renderMarkdown(section.slice(newline+1),meta.katex===true)};});pages[path.basename(file,'.md')]={title:meta.title||'',html:renderMarkdown(body,meta.katex===true),sections};}
  // 发布开关与文件复制使用同一规则，防止有歌单却没有音频。
  includeAudio = includeAudio || music.publishAudio === true;
  const tracks=(music.tracks||[]).filter(track=>!String(track.src||'').startsWith('/assets/audio/')||includeAudio);
  fs.rmSync(output,{recursive:true,force:true});
  fs.mkdirSync(path.join(output,'assets/data'),{recursive:true});
  fs.cpSync(path.join(source,'assets'),path.join(output,'assets'),{recursive:true,filter:src=>(includeAudio||!path.relative(path.join(source,'assets'),src).split(path.sep).includes('audio'))&&!fs.lstatSync(src).isSymbolicLink()});
  const write=(file,text)=>fs.writeFileSync(path.join(output,file),text.replaceAll('/assets/',base+'assets/'));
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const digest = value => createHash('sha256').update(value).digest('hex').slice(0,16);
  // 保留原图，只为浏览器生成较小的展示版本。
  if (/^\/assets\/images\/[^?#]+\.(?:jpe?g|png|webp)$/i.test(site.home_image || '')) {
    const original = path.resolve(source, '.' + site.home_image);
    if (original.startsWith(path.resolve(source) + path.sep) && fs.existsSync(original)) {
      const imageUrl = '/assets/generated/home-' + digest(fs.readFileSync(original)) + '.webp';
      const imageOutput = path.join(output, imageUrl.slice(1));
      fs.mkdirSync(path.dirname(imageOutput), {recursive:true});
      const result = spawnSync(process.execPath, [path.join(__dirname,'optimize-image.cjs'), original, imageOutput], {encoding:'utf8'});
      if (result.error || result.status !== 0) throw new Error('背景图压缩失败：' + (result.error?.message || result.stderr));
      site.home_image = imageUrl;
    }
  }
  const bodies = new Map();
  const indexPost = post => {
    const {html, ...entry} = post;
    const key = digest(post.id + '\n' + html);
    const file = 'assets/data/articles/' + key + '.json';
    if (!bodies.has(key)) {
      fs.mkdirSync(path.join(output,'assets/data/articles'),{recursive:true});
      write(file, JSON.stringify({id:post.id,html}));
      bodies.set(key,true);
    }
    return {...entry, cover: !post.explicitCover ? site.home_image || post.cover : post.cover, bodyUrl:'/' + file};
  };
  const postIndex = posts.map(indexPost), noteIndex = notes.map(indexPost);
  let indexHtml = fs.readFileSync(path.join(source,'index.html'),'utf8').replace(/\{\{site\.(\w+)\}\}/g,(_,key)=>escape(site[key]));
  const viewsFile = path.join(source,'assets/js/views.js');
  if (fs.existsSync(viewsFile)) {
    const homeHtml = vm.runInNewContext(fs.readFileSync(viewsFile,'utf8') + '\nhome();', {
      POSTS:postIndex, NOTES:noteIndex, PAGES:pages, SITE_DATA:{site,categories,gallery}
    }, {timeout:5000});
    indexHtml = indexHtml.replace('<main id="app"></main>', '<main id="app" data-prerendered="home">' + homeHtml + '</main>');
  }
  if (site.home_image) indexHtml = indexHtml.replace('</head>', '<link rel="preload" as="image" href="' + escape(site.home_image) + '" fetchpriority="high"></head>');

  // 标题字体为全站小子集；随笔正文按篇生成，只在打开该篇时加载。
  const journalFontSource=path.join(root,'scripts/fonts/huiwen-mincho/source.ttf');
  if (fs.existsSync(journalFontSource)) {
    const sourceBytes=fs.readFileSync(journalFontSource), generated=new Map();
    const subsetFont = (content, prefix) => {
      const text=[...new Set([...content])].sort().join('');
      const stamp=digest(Buffer.concat([sourceBytes,Buffer.from(text)]));
      const url='/assets/generated/'+prefix+'-'+stamp+'.woff2';
      if (!generated.has(url)) {
        const fontOutput=path.join(output,url.slice(1));
        fs.mkdirSync(path.dirname(fontOutput),{recursive:true});
        const result=spawnSync(process.execPath,[path.join(__dirname,'subset-journal-font.cjs')],{input:JSON.stringify({source:journalFontSource,output:fontOutput,text}),encoding:'utf8',timeout:60000});
        if(result.error||result.status!==0)throw Error('随笔字体生成失败：'+(result.error?.message||result.stderr));
        generated.set(url,true);
      }
      return {url,stamp};
    };
    const characters='随笔0123456789./-ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const titleFont=subsetFont(characters+notes.map(note=>note.title).join(''),'journal-letterpress');
    write('assets/generated/journal-font.css','@font-face{font-family:JournalLetterpress;src:url("'+titleFont.url+'") format("woff2");font-weight:400;font-style:normal;font-display:swap}');
    for(const note of notes){
      const bodyFont=subsetFont(characters+note.title+note.description+note.html.replace(/<[^>]*>/g,''),'journal-body');
      const family='JournalNote_'+bodyFont.stamp;
      const cssUrl='/assets/generated/journal-body-'+bodyFont.stamp+'.css';
      write(cssUrl.slice(1),'@font-face{font-family:'+family+';src:url("'+bodyFont.url+'") format("woff2");font-weight:400;font-style:normal;font-display:swap}');
      for(const entry of [...postIndex,...noteIndex].filter(entry=>entry.id===note.id)){
        entry.bodyFontFamily=family;entry.bodyFontCss=cssUrl;entry.bodyFontUrl=bodyFont.url;
      }
    }
    for(const name of ['LICENSE.txt','NOTICE.txt'])fs.copyFileSync(path.join(path.dirname(journalFontSource),name),path.join(output,'assets/generated/journal-font-'+name));
    indexHtml=indexHtml.replace('</head>','<link rel="stylesheet" href="/assets/generated/journal-font.css"></head>');
  }
  write('assets/data/posts.js','// 自动生成：请编辑 source/_posts 或 source/_notes 中的 Markdown。\nwindow.POSTS = '+JSON.stringify(postIndex)+';\nwindow.NOTES = '+JSON.stringify(noteIndex)+';\nwindow.PAGES = '+JSON.stringify(pages,null,2)+';\n');
  write('assets/data/site.js','// 自动生成：请编辑 source/_data 中的 YAML。\nwindow.SITE_DATA = '+JSON.stringify({site,categories,gallery},null,2)+';\n');
  write('assets/data/music.js','// 自动生成：请编辑 source/_data/music.yml。\nwindow.MUSIC_CONFIG = '+JSON.stringify({...music,tracks},null,2)+';\n');
  for(const file of fs.readdirSync(path.join(output,'assets/js'))){const target=path.join(output,'assets/js',file);fs.writeFileSync(target,fs.readFileSync(target,'utf8').replaceAll('/assets/',base+'assets/'));}
  // 内容变化时使用新地址，避免缓存中的脚本与新数据混用。
  indexHtml = indexHtml.replace(/(src|href)="(\/assets\/[^"?]+\.(?:js|css))"/g, (match,attr,url) => {
    const file=path.join(output,url.slice(1));
    return fs.existsSync(file) ? attr + '="' + url + '?v=' + digest(fs.readFileSync(file)) + '"' : match;
  });
  write('index.html', indexHtml);
  fs.writeFileSync(path.join(output,'.nojekyll'),'');
  return {posts:posts.length,notes:notes.length,output};
}
if(require.main===module){try{const result=build({includeAudio:process.argv.includes('--local-audio')});console.log(`已生成 ${result.posts} 篇文章、${result.notes} 篇随笔 → ${result.output}`);}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={build,readFrontMatter,renderMarkdown};
