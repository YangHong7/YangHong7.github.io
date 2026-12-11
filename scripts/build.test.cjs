const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {build,renderMarkdown}=require('./build.cjs');
test('数学公式只在启用时渲染，代码中的美元符号保持原样',()=>{
 const html=renderMarkdown('行内 $x+1$。\n\n$$\nx^2\n$$\n\n`$keep$`\n\n```text\n$also_keep$\n```',true);
 assert.match(html,/class="katex"/);assert.match(html,/class="math-block"/);assert.match(html,/<code>\$keep\$<\/code>/);assert.match(html,/\$also_keep\$/);
 assert.doesNotMatch(renderMarkdown('$x+1$',false),/class="katex"/);
});
test('新增 Markdown 自动进入文章、分类与标签，草稿和示例不混入正式文章',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'yanghong-build-test-'));
 const write=(name,text)=>{const file=path.join(root,'source',name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);};
 try{
  write('_data/site.yml','title: Test\nbase: /demo/');write('_data/categories.yml','[]');write('_data/gallery.yml','photos: []');write('_data/music.yml','tracks: []');
  write('assets/js/app.js','const cover="/assets/images/a.jpg";');write('index.html','<head><title>{{site.title}}</title></head><main id="app"></main><script defer src="/assets/data/posts.js"></script>');
  write('assets/js/views.js',fs.readFileSync(path.join(__dirname,'../source/assets/js/views.js'),'utf8'));
  write('_posts/new.md','---\ntitle: 新文章\ndate: 2026-12-01\nupdated: 2026-12-02\ncover: /assets/images/cover.jpg\ncategories: [新分类]\ntags: [新标签]\n---\n## 标题\n\n新增正文');
  write('_posts/draft.md','---\ntitle: 草稿\ndate: 2026-12-01\ndraft: true\n---\n草稿正文');
  write('_notes/example.md','---\ntitle: 示例\ndate: 2026-12-01\ndemo: true\n---\n随笔示例');
  const result=build({root});assert.equal(result.posts,1);assert.equal(result.notes,1);
  const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/posts.js'),'utf8'),ctx);
  assert.equal(ctx.window.POSTS[0].title,'新文章');assert.equal(ctx.window.POSTS[0].updated,'2026-12-02');assert.equal(ctx.window.POSTS[0].explicitCover,true);assert.equal(ctx.window.NOTES[0].explicitCover,false);assert.equal(ctx.window.POSTS[0].category,'新分类');assert.equal(ctx.window.POSTS[0].tags[0],'新标签');assert.equal(ctx.window.POSTS[0].html,undefined);
  const entry=ctx.window.POSTS[0];
  const body=JSON.parse(fs.readFileSync(path.join(root,'dist',entry.bodyUrl.replace('/demo/','')),'utf8'));
  assert.equal(body.id,entry.id);assert.match(body.html,/id="标题"/);assert.match(body.html,/新增正文/);
  const homepage=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
  assert.match(homepage,/data-prerendered="home"/);assert.match(homepage,/<h1>Test<\/h1>/);assert.match(homepage,/新文章/);assert.doesNotMatch(homepage,/id="标题"/);
  assert.match(homepage,/posts\.js\?v=[a-f0-9]+/);
  assert.match(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/\/demo\/assets\/data\/posts.js/);
  assert.match(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/<title>Test<\/title>/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/\{\{site\./);
  vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/site.js'),'utf8'),ctx);assert.equal(ctx.window.SITE_DATA.categories[0].name,'新分类');
  const markdown=path.join(root,'source/_posts/new.md');
  fs.writeFileSync(markdown,fs.readFileSync(markdown,'utf8').replace('新增正文','更新后的正文'));build({root});
  vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/posts.js'),'utf8'),ctx);
  assert.notEqual(ctx.window.POSTS[0].bodyUrl,entry.bodyUrl);
  fs.unlinkSync(path.join(root,'source/_posts/new.md'));build({root});vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/posts.js'),'utf8'),ctx);assert.equal(ctx.window.POSTS.length,0);
 }finally{if(path.dirname(root)!==os.tmpdir()||!path.basename(root).startsWith('yanghong-build-test-'))throw Error('Unexpected cleanup path');fs.rmSync(root,{recursive:true,force:true});}
});

test('文章正文请求合并、复用缓存，失败后可重试',async()=>{
 const app=fs.readFileSync(path.join(__dirname,'../source/assets/js/app.js'),'utf8');
 const loader=app.slice(app.indexOf('let renderVersion = 0;'),app.indexOf('async function render()'));
 let requests=0,fail=false;
 const context=vm.createContext({AbortController,setTimeout,clearTimeout,fetch:async()=>{
  requests++;if(fail)throw Error('offline');return {ok:true,json:async()=>({id:'sample',html:'<p>正文</p>'})};
 }});
 vm.runInContext(loader,context);
 const load=vm.runInContext('loadArticleBody',context);
 const first={id:'sample',bodyUrl:'/assets/data/articles/first.json'},second={...first};
 await Promise.all([load(first),load(second)]);assert.equal(requests,1);assert.equal(first.html,second.html);
 await load(first);assert.equal(requests,1);
 fail=true;const retry={id:'sample',bodyUrl:'/assets/data/articles/retry.json'};
 await assert.rejects(load(retry));fail=false;await load(retry);assert.equal(retry.html,'<p>正文</p>');assert.equal(requests,3);
});

test('随笔印刷字体只发布字形子集，新增标题自动更新',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'yanghong-font-test-'));
 const write=(name,text)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);};
 try{
  write('source/_data/site.yml','title: Test\nbase: /demo/');write('source/_data/categories.yml','[]');write('source/_data/gallery.yml','photos: []');write('source/_data/music.yml','tracks: []');
  write('source/assets/js/app.js','');write('source/index.html','<head></head><main id="app"></main>');
  for(const name of ['source.ttf','LICENSE.txt','NOTICE.txt']){const target=path.join(root,'scripts/fonts/huiwen-mincho',name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(__dirname,'fonts/huiwen-mincho',name),target);}
  const note=title=>'---\ntitle: '+title+'\ndate: 2026-12-05\n---\n正文';
  write('source/_notes/note.md',note('人生'));build({root});
  const generated=path.join(root,'dist/assets/generated');
  const first=fs.readdirSync(generated).find(name=>name.startsWith('journal-letterpress-')&&name.endsWith('.woff2'));
  const bytes=fs.readFileSync(path.join(generated,first));assert.equal(bytes.toString('ascii',0,4),'wOF2');assert.ok(bytes.length<100000);
  assert.equal(fs.existsSync(path.join(generated,'source.ttf')),false);
  assert.match(fs.readFileSync(path.join(generated,'journal-font.css'),'utf8'),/\/demo\/assets\/generated\/journal-letterpress-/);
  assert.match(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/journal-font\.css\?v=/);
  const readIndex=()=>{const c={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/posts.js'),'utf8'),c);return c.window.NOTES[0];};
  const firstNote=readIndex();assert.ok(firstNote.bodyFontFamily.startsWith('JournalNote_'));
  assert.match(firstNote.bodyFontCss,/^\/demo\/assets\/generated\/journal-body-/);
  const indexHtml=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');assert.ok(!indexHtml.includes(firstNote.bodyFontCss));
  write('source/_notes/note.md',note('人生')+'\n新的想法');build({root});
  const updatedNote=readIndex();assert.notEqual(updatedNote.bodyFontCss,firstNote.bodyFontCss);
  assert.ok(fs.readdirSync(generated).includes(first));
  write('source/_notes/note.md',note('月亮'));build({root});
  const next=fs.readdirSync(generated).find(name=>name.endsWith('.woff2'));assert.notEqual(first,next);
 }finally{if(path.dirname(root)!==os.tmpdir()||!path.basename(root).startsWith('yanghong-font-test-'))throw Error('Unexpected cleanup path');fs.rmSync(root,{recursive:true,force:true});}
});


test('发布音频开关同时控制歌单与二进制文件复制',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'yanghong-audio-test-'));
 const write=(name,text)=>{const file=path.join(root,'source',name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);};
 const audio=Buffer.from([0,255,128,13,10,1]);
 try{
  write('_data/site.yml','title: Test\nbase: /demo/');write('_data/categories.yml','[]');write('_data/gallery.yml','photos: []');
  write('assets/js/app.js','');write('index.html','<head></head><main id="app"></main>');write('assets/audio/sample.mp3',audio);
  const config='tracks:\n  - id: sample\n    status: audio\n    src: /assets/audio/sample.mp3\n';
  const readTracks=()=>{const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/music.js'),'utf8'),ctx);return ctx.window.MUSIC_CONFIG.tracks;};
  write('_data/music.yml','publishAudio: true\n'+config);build({root});
  assert.equal(readTracks().length,1);assert.equal(readTracks()[0].src,'/demo/assets/audio/sample.mp3');
  assert.deepEqual(fs.readFileSync(path.join(root,'dist/assets/audio/sample.mp3')),audio);
  write('_data/music.yml','publishAudio: false\n'+config);build({root});
  assert.equal(readTracks().length,0);assert.equal(fs.existsSync(path.join(root,'dist/assets/audio/sample.mp3')),false);
  build({root,includeAudio:true});assert.equal(readTracks().length,1);assert.deepEqual(fs.readFileSync(path.join(root,'dist/assets/audio/sample.mp3')),audio);
 }finally{if(path.dirname(root)!==os.tmpdir()||!path.basename(root).startsWith('yanghong-audio-test-'))throw Error('Unexpected cleanup path');fs.rmSync(root,{recursive:true,force:true});}
});
