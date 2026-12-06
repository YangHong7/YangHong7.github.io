const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const yaml=require('js-yaml');
const {readFrontMatter,renderMarkdown}=require('./build.cjs');
const {normalizeGallery}=require('./gallery-model.cjs');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const date=value=>value instanceof Date?value.toISOString().slice(0,10):String(value||'').slice(0,10);
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e;};
const imageTypes={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.avif':'image/avif'};
function createAdmin({root,onChange=()=>{}}){
 root=path.resolve(root);
 const source=path.join(root,'source'),local=path.join(root,'.local-admin');
 const token=crypto.randomBytes(32).toString('hex');
 function safe(relative){
  if(typeof relative!=='string'||relative.includes('\\')||relative.includes('\0')||relative.split('/').some(p=>p==='..'||p==='.'||!p))fail(400,'文件路径无效');
  const target=path.resolve(source,relative);
  if(!target.startsWith(source+path.sep))fail(400,'文件路径越界');
  let current=source;
  if(fs.lstatSync(source).isSymbolicLink())fail(400,'不支持符号链接');
  for(const part of relative.split('/')){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())fail(400,'不支持符号链接');}
  return target;
 }
 function documentPath(key){if(!/^_(posts|notes)\/.+\.md$/.test(key))fail(400,'只能管理文章和随笔 Markdown');return safe(key);}
 function imagePath(key){if(!key.startsWith('assets/images/')||!imageTypes[path.extname(key).toLowerCase()])fail(400,'图片路径或格式无效');return safe(key);}
 function localDir(name){const dir=path.join(local,name);for(const p of [local,dir]){if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())fail(400,'本地备份目录不能是符号链接');fs.mkdirSync(p,{recursive:true});}return dir;}
 function atomic(file,data,exclusive=false){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  if(exclusive&&fs.existsSync(file))fail(409,'同名文件已存在，请换一个标题');
  const temporary=file+'.admin-'+crypto.randomUUID()+'.tmp';
  try{fs.writeFileSync(temporary,data,{flag:'wx'});fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
 }
 function walk(dir){if(!fs.existsSync(dir))return [];return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{if(entry.isSymbolicLink())return [];const file=path.join(dir,entry.name);return entry.isDirectory()?walk(file):[file];});}
 const relative=file=>path.relative(source,file).split(path.sep).join('/');
 const urlFor=key=>'/'+key.split('/').map(encodeURIComponent).join('/');
 function backup(key,data){const id=Date.now()+'-'+crypto.randomUUID();atomic(path.join(localDir('history'),id+'.json'),JSON.stringify({key,at:new Date().toISOString(),data:Buffer.from(data).toString('base64')}));}
 function trash(record){const id=crypto.randomUUID();atomic(path.join(localDir('trash'),id+'.json'),JSON.stringify({...record,id,at:new Date().toISOString()}));return id;}
 function readDoc(key){const file=documentPath(key);if(!fs.existsSync(file))fail(404,'文件不存在');const raw=fs.readFileSync(file,'utf8');const {meta,body}=readFrontMatter(raw,key);return {key,slug:String(meta.slug||''),kind:key.startsWith('_notes/')?'note':'post',raw,body,revision:hash(raw),fields:{title:String(meta.title||''),date:date(meta.date),updated:date(meta.updated),category:String(meta.category||(Array.isArray(meta.categories)?meta.categories[0]:meta.categories)||''),tags:Array.isArray(meta.tags)?meta.tags:meta.tags?[meta.tags]:[],description:String(meta.description||''),cover:String(meta.cover||''),katex:meta.katex===true,draft:meta.draft===true,demo:meta.demo===true}};}
 function listDocs(){return ['_posts','_notes'].flatMap(dir=>walk(path.join(source,dir)).filter(f=>f.endsWith('.md')).map(file=>{const key=relative(file);try{const doc=readDoc(key);return {key,kind:doc.kind,...doc.fields};}catch(e){return {key,kind:dir==='_notes'?'note':'post',title:path.basename(key),error:e.message};}})).sort((a,b)=>String(b.date||'').localeCompare(a.date||''));}
 function validDocument(raw,key){
  const {meta,body}=readFrontMatter(raw,key);
  if(!meta||typeof meta!=='object'||Array.isArray(meta))fail(400,'文章头必须为 YAML 对象');
  if(!String(meta.title||'').trim())fail(400,'请填写标题');
  for(const field of ['date','updated'])if(field==='date'||meta[field]){const value=date(meta[field]);if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)fail(400,field+' 日期格式应为 YYYY-MM-DD');}
  if(meta.tags&&!Array.isArray(meta.tags)&&typeof meta.tags!=='string')fail(400,'标签应为列表或文字');
  if(meta.katex===true)renderMarkdown(body,true);
  if(!meta.draft){const id=String(meta.slug||path.basename(key,'.md'));for(const item of listDocs()){if(item.key===key||item.error||item.draft)continue;const other=readFrontMatter(fs.readFileSync(documentPath(item.key),'utf8'),item.key).meta;if(String(other.slug||path.basename(item.key,'.md'))===id)fail(409,'另一篇内容已使用同样的文件标识，请换一个标题或 slug');}}
  return {meta,body};
 }
 function saveDoc(data){
  let key=data.key;
  let old=null,meta={};
  if(key){old=readDoc(key);if(data.revision!==old.revision)fail(409,'文件已在其他窗口修改，请重新打开后再保存');meta=readFrontMatter(old.raw,key).meta;}
  else{
   if(!['post','note'].includes(data.kind))fail(400,'内容类型无效');
   const name=String(data.title||'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/[. ]+$/g,'').trim().slice(0,100);
   if(!name||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))fail(400,'标题不能用作文件名');
   key=(data.kind==='note'?'_notes/':'_posts/')+name+'.md';
  }
  let raw;
  if(typeof data.raw==='string')raw=data.raw;
  else{
   meta={...meta,title:String(data.title||'').trim(),date:String(data.date||''),tags:Array.isArray(data.tags)?data.tags.map(String).map(x=>x.trim()).filter(Boolean):[],katex:!!data.katex,draft:!!data.draft};
   const category=String(data.category||'').trim();
   const previous=meta.category||(Array.isArray(meta.categories)?meta.categories[0]:meta.categories)||'';
   if(!old||category!==String(previous)){delete meta.category;meta.categories=[category|| (key.startsWith('_notes/')?'想法':'数字 IC')];}
   for(const field of ['updated','description','cover']){if(String(data[field]||'').trim())meta[field]=String(data[field]).trim();else delete meta[field];}
   if(data.demo)meta.demo=true;else delete meta.demo;
   raw='---\n'+yaml.dump(meta,{lineWidth:-1,noRefs:true,quotingType:'"'})+'---\n\n'+String(data.body||'');
  }
  validDocument(raw,key);
  if(old)backup(key,Buffer.from(old.raw));
  atomic(documentPath(key),raw,!old);onChange();return readDoc(key);
 }
 function gallery(){const result=yaml.load(fs.readFileSync(safe('_data/gallery.yml'),'utf8'));if(!result||typeof result!=='object'||!Array.isArray(result.photos))fail(400,'相册配置格式无效');return normalizeGallery(result);}
 function writeGallery(value){const file=safe('_data/gallery.yml');backup('_data/gallery.yml',fs.readFileSync(file));atomic(file,yaml.dump(value,{lineWidth:-1,noRefs:true}));onChange();}
 function refs(key){const plain='/'+key,encoded=urlFor(key);return walk(source).filter(f=>/\.(md|yml)$/i.test(f)&&relative(f)!=='_data/media.yml').filter(f=>{const text=fs.readFileSync(f,'utf8');return text.includes(plain)||text.includes(encoded);}).map(relative);}
 function media(){const file=safe('_data/media.yml');return fs.existsSync(file)?yaml.load(fs.readFileSync(file,'utf8'))||{images:{}}:{images:{}};}
 function markGrade(key,grade){if(!['S','A','B','C'].includes(grade))fail(400,'图片等级无效');const value=media();value.images=value.images||{};value.images[key]={...(value.images[key]||{}),grade};const file=safe('_data/media.yml');if(fs.existsSync(file))backup('_data/media.yml',fs.readFileSync(file));atomic(file,yaml.dump(value,{lineWidth:-1,noRefs:true}));}
 function hasImage(text,key){try{text=decodeURI(text);}catch{}return text.includes('/'+key);}
 function classification(key){
  const roles=new Set(),reasons=[],placements=[];
  const place=(grade,kind,label,extra={})=>placements.push({grade,kind,label,...extra});
  const siteFile=safe('_data/site.yml');const site=fs.existsSync(siteFile)?yaml.load(fs.readFileSync(siteFile,'utf8')):{};
  const categories=yaml.load(fs.readFileSync(safe('_data/categories.yml'),'utf8'))||[];
  if([site?.avatar,site?.home_image,...categories.map(c=>c.cover)].some(value=>value&&hasImage(String(value),key))||key.startsWith('assets/images/columns/')||/^assets\/images\/(?:avatar|home)\./.test(key)){roles.add('S');reasons.push('首页 / 头像 / 栏目等固定资源');}
  if(site?.home_image&&hasImage(String(site.home_image),key))place('S','site','首页背景');
  if(site?.avatar&&hasImage(String(site.avatar),key))place('S','site','网站头像');
  for(const category of categories)if(category.cover&&hasImage(String(category.cover),key))place('S','column','栏目封面',{category:category.name});
  for(const dir of ['_posts','_notes'])for(const file of walk(path.join(source,dir)).filter(f=>f.endsWith('.md'))){
   try{const {meta,body}=readFrontMatter(fs.readFileSync(file,'utf8'),relative(file));
    const doc={documentKey:relative(file),title:String(meta.title||path.basename(file,'.md')),categories:[...new Set([meta.category,...(Array.isArray(meta.categories)?meta.categories:[meta.categories])].filter(Boolean).map(String))]};
    if(!doc.categories.length)doc.categories=[dir==='_notes'?'想法':'未分类'];
    if(meta.cover&&hasImage(String(meta.cover),key)){roles.add('S');place('S',dir==='_notes'?'note-cover':'post-cover',dir==='_notes'?'随笔封面':'文章首图',doc);reasons.push('《'+meta.title+'》封面');}
    if(hasImage(body,key)){const grade=dir==='_notes'?'B':'A';roles.add(grade);place(grade,'document',grade==='B'?'随笔配图':'文章插图',doc);reasons.push('《'+meta.title+'》'+(grade==='B'?'随笔配图':'文章插图'));}
   }catch{}
  }
  const value=gallery(),photo=value.photos.find(p=>p.src==='/'+key);if(photo){roles.add('C');reasons.push('相册：'+(value.albums.find(a=>a.id===photo.album)?.title||'未归类'));}
  const manual=media().images?.[key]?.grade;
  const fixed=roles.has('S');
  const fallback=key.startsWith('assets/images/gallery/')?'C':key.startsWith('assets/images/notes/')?'B':key.startsWith('assets/images/posts/')?'A':'S';
  const grade=fixed?'S':manual||['A','B','C'].find(g=>roles.has(g))||fallback;
  return {grade,fixed,protected:grade==='S',roles:[...roles],reasons,placements};
 }
 function listImages(){const album=gallery();return walk(path.join(source,'assets/images')).filter(f=>imageTypes[path.extname(f).toLowerCase()]).map(file=>{const key=relative(file),url='/'+key;return {key,url,displayUrl:urlFor(key),name:path.basename(file),size:fs.statSync(file).size,revision:hash(fs.readFileSync(file)),refs:refs(key),photo:album.photos.find(p=>p.src===url)||null,...classification(key)};});}
 function upload(data){
  const ext=path.extname(String(data.name||'')).toLowerCase();
  if(!['.jpg','.jpeg','.png','.webp','.gif'].includes(ext))fail(400,'请上传 JPG、PNG、WebP 或 GIF 图片');
  if(typeof data.data!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(data.data))fail(400,'图片数据无效');
  const bytes=Buffer.from(data.data,'base64');if(!bytes.length||bytes.length>12*1024*1024)fail(400,'单张图片限 12 MB');
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const gif=['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString());
  const webp=bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(!((['.jpg','.jpeg'].includes(ext)&&jpeg)||(ext==='.png'&&png)||(ext==='.gif'&&gif)||(ext==='.webp'&&webp)))fail(400,'图片内容和文件格式不一致');
  if(data.replaceKey){if(classification(data.replaceKey).protected&&!data.confirmS)fail(409,'S 级固定资源需先解锁本次修改');const file=imagePath(data.replaceKey);if(!fs.existsSync(file))fail(404,'原图片已不存在');if(imageTypes[path.extname(file).toLowerCase()]!==imageTypes[ext])fail(400,'替换图片需要与原图格式一致；不同格式请上传为新图片');const old=fs.readFileSync(file);if(data.revision!==hash(old))fail(409,'图片已被修改，请刷新图片库后再替换');backup(data.replaceKey,old);atomic(file,bytes);onChange();return {key:data.replaceKey,url:'/'+data.replaceKey,displayUrl:urlFor(data.replaceKey)};}
  const stem=path.basename(data.name,ext).replace(/[^\p{L}\p{N}_-]/gu,'-').slice(0,55)||'photo';
  const grade=['S','A','B','C'].includes(data.grade)?data.grade:(data.folder==='gallery'?'C':'A');
  if(grade==='C'&&data.album&&!gallery().albums.some(a=>a.id===data.album))fail(400,'目标相册不存在');
  const folder=grade==='C'?'gallery':grade==='B'?'notes':grade==='S'?'fixed':'posts';
  const key='assets/images/'+folder+'/'+stem+'-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex')+ext;
  atomic(imagePath(key),bytes,true);markGrade(key,grade);if(grade==='C'&&data.album){const value=gallery();value.photos.push({src:'/'+key,title:'',album:data.album});writeGallery(value);}onChange();return {key,url:'/'+key,displayUrl:urlFor(key)};
 }
 const categoryAdmin=require('./category-admin.cjs').createCategoryAdmin({safe,walk,relative,backup,atomic,trash,onChange});
 async function body(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>18*1024*1024)fail(413,'上传内容太大');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'请求数据无效');}}
 function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
 async function handle(req,res){
  try{
   const host=req.headers.host||'';
   if(!/^127\.0\.0\.1:\d+$/.test(host)||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!=='http://'+host))fail(403,'管理面板仅允许本机同源访问');
   const url=new URL(req.url,'http://'+host),route=url.pathname;
   if(req.method==='GET'&&['/__admin','/__admin/','/__admin/admin.css','/__admin/preview.css','/__admin/admin.js'].includes(route)){
    const name=route.endsWith('/preview.css')?'preview.css':route.endsWith('.css')?'admin.css':route.endsWith('.js')?'admin.js':'index.html';
    const mime=name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':'text/html';
    res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; frame-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"});return res.end(fs.readFileSync(path.join(__dirname,'admin',name)));
   }
   if(req.method==='GET'&&route==='/__admin/image'){
    const file=imagePath(url.searchParams.get('key')||'');if(!fs.existsSync(file))fail(404,'图片不存在');
    res.writeHead(200,{'Content-Type':imageTypes[path.extname(file).toLowerCase()],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});return fs.createReadStream(file).pipe(res);
   }
   if(req.method==='GET'&&route==='/__admin/api/bootstrap')return json(res,200,{token,categories:yaml.load(fs.readFileSync(safe('_data/categories.yml'),'utf8')),gallery:gallery(),documents:listDocs()});
   if(req.method==='GET'&&route==='/__admin/api/categories')return json(res,200,categoryAdmin.publicState());
   if(req.method==='GET'&&route==='/__admin/api/document')return json(res,200,readDoc(url.searchParams.get('key')||''));
   if(req.method==='GET'&&route==='/__admin/api/images')return json(res,200,listImages());
   if(req.method==='GET'&&route==='/__admin/api/trash')return json(res,200,walk(localDir('trash')).filter(f=>f.endsWith('.json')).map(f=>{const {id,at,key,kind,photo,album,category}=JSON.parse(fs.readFileSync(f));return {id,at,key,kind,title:category?.name||album?.title||photo?.title||key};}).sort((a,b)=>b.at.localeCompare(a.at)));
   if(req.method!=='POST')fail(404,'接口不存在');
   if(req.headers['x-admin-token']!==token||!String(req.headers['content-type']||'').startsWith('application/json'))fail(403,'管理会话已过期，请刷新面板');
   const data=await body(req);
   if(route==='/__admin/api/category-save')return json(res,200,categoryAdmin.save(data));
   if(route==='/__admin/api/category-delete')return json(res,200,categoryAdmin.remove(data));
   if(route==='/__admin/api/category-reorder')return json(res,200,categoryAdmin.reorder(data));
   if(route==='/__admin/api/document')return json(res,200,saveDoc(data));
   if(route==='/__admin/api/preview')return json(res,200,{html:renderMarkdown(String(data.body||''),!!data.katex)});
   if(route==='/__admin/api/upload')return json(res,200,upload(data));
   if(route==='/__admin/api/delete'){
    const key=data.key;let file;
    if(data.kind==='image'){file=imagePath(key);if(classification(key).protected&&!data.confirmS)fail(409,'S 级固定资源需先解锁本次修改');const used=refs(key);if(used.length)fail(409,'图片仍被引用，请先移除引用：'+used.join('、'));}
    else{file=documentPath(key);const doc=readDoc(key);if(doc.revision!==data.revision)fail(409,'文件已修改，请重新打开后再删除');}
    if(!fs.existsSync(file))fail(404,'文件不存在');
    const id=trash({kind:'file',key,data:fs.readFileSync(file).toString('base64')});fs.unlinkSync(file);onChange();return json(res,200,{id});
   }
   if(route==='/__admin/api/gallery'){
    const value=gallery(),src=String(data.src||'');imagePath(src.replace(/^\//,''));if(!fs.existsSync(imagePath(src.slice(1))))fail(400,'请先上传照片');
    const album=data.album||value.photos.find(p=>p.src===src)?.album||value.albums[0]?.id;if(!value.albums.some(a=>a.id===album))fail(400,'请选择有效相册');
    const index=value.photos.findIndex(p=>p.src===src),photo={...(index>=0?value.photos[index]:{}),src,album,title:String(data.title||'').trim()};
    for(const field of ['subtitle','date','location']){if(String(data[field]||'').trim())photo[field]=String(data[field]).trim();else delete photo[field];}
    if(index<0)value.photos.push(photo);else value.photos[index]=photo;writeGallery(value);return json(res,200,{photo});
   }
   if(route==='/__admin/api/gallery-delete'){
    const value=gallery(),index=value.photos.findIndex(p=>p.src===data.src);if(index<0)fail(404,'照片不在相册中');
    const id=trash({kind:'gallery',photo:value.photos[index],index});value.photos.splice(index,1);writeGallery(value);return json(res,200,{id});
   }
   if(route==='/__admin/api/image-grade'){
    imagePath(data.key);if(!fs.existsSync(imagePath(data.key)))fail(404,'图片不存在');const info=classification(data.key);
    if(info.fixed&&data.grade!=='S')fail(409,'图片正在作为首页、栏目或文章封面使用，不能降低 S 级');
    if(info.protected&&!data.confirmS)fail(409,'S 级资源需先解锁本次修改');markGrade(data.key,data.grade);onChange();return json(res,200,{saved:true});
   }
   if(route==='/__admin/api/album-save'){
    const value=gallery();if(!String(data.title||'').trim())fail(400,'请填写相册名称');
    let album=data.id?value.albums.find(a=>a.id===data.id):null;if(data.id&&!album)fail(404,'相册不存在');
    if(!album){album={id:'album-'+crypto.randomBytes(5).toString('hex')};value.albums.push(album);}
    album.title=String(data.title).trim();album.description=String(data.description||'');album.notice=String(data.notice||'');
    writeGallery(value);return json(res,200,{album,gallery:value});
   }
   if(route==='/__admin/api/album-delete'){
    const value=gallery(),index=value.albums.findIndex(a=>a.id===data.id);if(index<0)fail(404,'相册不存在');
    if(value.photos.some(p=>p.album===data.id))fail(409,'相册中还有照片，请先移动或移出照片，再删除空相册');
    const id=trash({kind:'album',album:value.albums[index]});value.albums.splice(index,1);writeGallery(value);return json(res,200,{id});
   }
   if(route==='/__admin/api/album'){
    const value=gallery();value.title=String(data.title||'').trim();value.notice=String(data.notice||'');if(value.albums[0]){value.albums[0].title=value.title;value.albums[0].notice=value.notice;}writeGallery(value);return json(res,200,{gallery:value});
   }
   if(route==='/__admin/api/restore'){
    if(!/^[a-f0-9-]{36}$/.test(data.id))fail(400,'回收记录无效');
    const recordFile=path.join(localDir('trash'),data.id+'.json');if(!fs.existsSync(recordFile))fail(404,'回收记录不存在');
    const record=JSON.parse(fs.readFileSync(recordFile));
    if(record.kind==='category'){categoryAdmin.restore(record);}
    else if(record.kind==='album'){const value=gallery();if(value.albums.some(a=>a.id===record.album.id))fail(409,'相册已存在');value.albums.push(record.album);writeGallery(value);}
    else if(record.kind==='gallery'){if(!record.photo.src.startsWith('/')||!fs.existsSync(imagePath(record.photo.src.slice(1))))fail(409,'图片文件已删除，请先恢复图片文件，再恢复相册条目');const value=gallery();record.photo.album=record.photo.album||value.albums[0]?.id;if(!value.albums.some(a=>a.id===record.photo.album))fail(409,'请先恢复所属相册');if(value.photos.some(p=>p.src===record.photo.src))fail(409,'相册中已存在这张照片');value.photos.splice(Math.min(record.index,value.photos.length),0,record.photo);writeGallery(value);}
    else{const file=record.key.startsWith('assets/images/')?imagePath(record.key):documentPath(record.key);if(fs.existsSync(file))fail(409,'原位置已有文件，未覆盖；请先处理同名内容');const bytes=Buffer.from(record.data,'base64');if(record.key.endsWith('.md'))validDocument(bytes.toString('utf8'),record.key);atomic(file,bytes,true);onChange();}
    fs.unlinkSync(recordFile);return json(res,200,{restored:true});
   }
   fail(404,'接口不存在');
  }catch(error){if(!res.headersSent)json(res,error.status||400,{error:error.message});else res.destroy();}
 }
 return {handle};
}
module.exports={createAdmin};
