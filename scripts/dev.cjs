const fs=require('node:fs');
const path=require('node:path');
const {startServer}=require('./server.cjs');
const root=path.resolve(__dirname,'..');
let version=String(Date.now());
function rebuild(){try{delete require.cache[require.resolve('./build.cjs')];const {build}=require('./build.cjs');const result=build({root,includeAudio:true});version=String(Date.now());console.log(`[${new Date().toLocaleTimeString()}] 已生成 ${result.posts} 篇文章、${result.notes} 篇随笔`);}catch(error){console.error('构建失败，保留上次预览：'+error.message);}}
rebuild();
const server=startServer({root:path.join(root,'dist'),localAudio:true,version:()=>version});
let timer;
const watcher=fs.watch(path.join(root,'source'),{recursive:true},()=>{clearTimeout(timer);timer=setTimeout(rebuild,200);});
const buildWatcher=fs.watch(path.join(__dirname,'build.cjs'),()=>{clearTimeout(timer);timer=setTimeout(rebuild,200);});
process.on('SIGINT',()=>{clearTimeout(timer);watcher.close();buildWatcher.close();server.close();process.exit(0);});
console.log('监听 source/：保存 Markdown、图片或配置后自动生成并刷新浏览器。');
