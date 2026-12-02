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
  write('assets/js/app.js','const cover="/assets/images/a.jpg";');write('index.html','<title>{{site.title}}</title><script src="/assets/data/posts.js"></script>');
  write('_posts/new.md','---\ntitle: 新文章\ndate: 2026-12-01\nupdated: 2026-12-02\ncover: /assets/images/cover.jpg\ncategories: [新分类]\ntags: [新标签]\n---\n## 标题\n\n新增正文');
  write('_posts/draft.md','---\ntitle: 草稿\ndate: 2026-12-01\ndraft: true\n---\n草稿正文');
  write('_notes/example.md','---\ntitle: 示例\ndate: 2026-12-01\ndemo: true\n---\n随笔示例');
  const result=build({root});assert.equal(result.posts,1);assert.equal(result.notes,1);
  const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/posts.js'),'utf8'),ctx);
  assert.equal(ctx.window.POSTS[0].title,'新文章');assert.equal(ctx.window.POSTS[0].updated,'2026-12-02');assert.equal(ctx.window.POSTS[0].explicitCover,true);assert.equal(ctx.window.NOTES[0].explicitCover,false);assert.equal(ctx.window.POSTS[0].category,'新分类');assert.equal(ctx.window.POSTS[0].tags[0],'新标签');assert.match(ctx.window.POSTS[0].html,/id="标题"/);
  assert.match(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/\/demo\/assets\/data\/posts.js/);
  assert.match(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/<title>Test<\/title>/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),/\{\{site\./);
  vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/site.js'),'utf8'),ctx);assert.equal(ctx.window.SITE_DATA.categories[0].name,'新分类');
  fs.unlinkSync(path.join(root,'source/_posts/new.md'));build({root});vm.runInNewContext(fs.readFileSync(path.join(root,'dist/assets/data/posts.js'),'utf8'),ctx);assert.equal(ctx.window.POSTS.length,0);
 }finally{if(path.dirname(root)!==os.tmpdir()||!path.basename(root).startsWith('yanghong-build-test-'))throw Error('Unexpected cleanup path');fs.rmSync(root,{recursive:true,force:true});}
});
