const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),yaml=require('js-yaml');
const {readFrontMatter}=require('./build.cjs');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function createCategoryAdmin({safe,walk,relative,backup,atomic,trash,onChange}){
 const fail=(status,message)=>{const error=Error(message);error.status=status;throw error;};
 function read(){
  const file=safe('_data/categories.yml'),raw=fs.readFileSync(file,'utf8'),configured=yaml.load(raw)||[];
  if(!Array.isArray(configured)||configured.some(c=>!c||typeof c.name!=='string'||!c.name.trim())||new Set(configured.map(c=>c.name)).size!==configured.length)fail(400,'栏目配置格式有误，请检查 categories.yml');
  const items=configured.map(c=>({...c})),documents=[];
  for(const directory of ['_posts','_notes'])for(const file of walk(safe(directory)).filter(file=>file.endsWith('.md'))){
   const key=relative(file),text=fs.readFileSync(safe(key),'utf8');let meta;
   try{meta=readFrontMatter(text,key).meta;}catch{fail(400,'无法读取分类引用，请先修复：'+key);}
   const names=[meta.category,...(Array.isArray(meta.categories)?meta.categories:[meta.categories])].filter(value=>typeof value==='string'&&value.trim());
   if(!names.length)names.push(directory==='_notes'?'想法':'未分类');
   for(const name of names)if(!items.some(c=>c.name===name))items.push({name,description:'',cover:'',implicit:true});
   documents.push({key,raw:text,meta,names:[...new Set(names)],kind:directory==='_notes'?'note':'post'});
  }
  return {raw,items,documents,revision:hash(raw+'\n'+documents.map(d=>d.key+':'+hash(d.raw)).join('\n'))};
 }
 function publicState(state=read()){
  return {revision:state.revision,categories:state.items.map(item=>({...item,postCount:state.documents.filter(d=>d.kind==='post'&&d.names.includes(item.name)).length,noteCount:state.documents.filter(d=>d.kind==='note'&&d.names.includes(item.name)).length}))};
 }
 function check(data){const state=read();if(data.revision!==state.revision)fail(409,'栏目或文章已在其他窗口修改，请刷新栏目后重试');return state;}
 function persist(state,items,changes=[]){
  const clean=items.map(({implicit,...item})=>item);
  const writes=[...changes,{key:'_data/categories.yml',raw:state.raw,next:yaml.dump(clean,{lineWidth:-1,noRefs:true})}];
  for(const entry of writes){if(fs.readFileSync(safe(entry.key),'utf8')!==entry.raw)fail(409,'文件已被修改，请刷新后重试：'+entry.key);backup(entry.key,entry.raw);}
  const completed=[];
  try{for(const entry of writes){atomic(safe(entry.key),entry.next);completed.push(entry);}}
  catch(error){for(const entry of completed.reverse())atomic(safe(entry.key),entry.raw);throw error;}
  onChange();return publicState();
 }
 function save(data){
  const state=check(data),name=String(data.name||'').trim(),original=String(data.originalName||'');
  if(!name||name.length>80||/[\x00-\x1f]/.test(name))fail(400,'栏目名称需为 1–80 个字符');
  const index=original?state.items.findIndex(c=>c.name===original):-1;
  if(original&&index<0)fail(404,'栏目不存在');
  if(state.items.some((c,i)=>c.name===name&&i!==index))fail(409,'已有同名栏目');
  const cover=String(data.cover||'').trim();
  if(cover){let decoded;try{decoded=decodeURI(cover);}catch{fail(400,'封面路径无效');}if(!/^\/assets\/images\/[^?#]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(decoded)||!fs.existsSync(safe(decoded.slice(1))))fail(400,'请选择图片库中存在的本地图片作为封面');}
  const entry={...(index>=0?state.items[index]:{}),name,description:String(data.description||'').trim(),cover};
  const changes=[];
  if(original&&original!==name)for(const document of state.documents.filter(d=>d.names.includes(original))){
   const meta={...document.meta};
   if(meta.category===original)meta.category=name;
   if(Array.isArray(meta.categories))meta.categories=meta.categories.map(c=>c===original?name:c);
   else if(meta.categories===original)meta.categories=name;
   if(!meta.category&&(!meta.categories||(Array.isArray(meta.categories)&&!meta.categories.length)))meta.categories=[name];
   const next=document.raw.replace(/^(?:\uFEFF)?---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/,()=>'---\n'+yaml.dump(meta,{lineWidth:-1,noRefs:true,quotingType:'"'})+'---');
   changes.push({key:document.key,raw:document.raw,next});
  }
  const items=state.items.slice();if(index<0)items.push(entry);else items[index]=entry;
  return {...persist(state,items,changes),renamedDocuments:changes.length};
 }
 function remove(data){const state=check(data),index=state.items.findIndex(c=>c.name===data.name);if(index<0)fail(404,'栏目不存在');if(state.documents.some(d=>d.names.includes(data.name)))fail(409,'栏目仍有关联文章或随笔（含草稿），请先修改这些内容的分类');const id=trash({kind:'category',category:state.items[index],index});const items=state.items.slice();items.splice(index,1);return {...persist(state,items),id};}
 function reorder(data){const state=check(data),names=data.names;if(!Array.isArray(names)||names.length!==state.items.length||new Set(names).size!==names.length||names.some(name=>!state.items.some(c=>c.name===name)))fail(400,'栏目顺序无效，请刷新后重试');return persist(state,names.map(name=>state.items.find(c=>c.name===name)));}
 function restore(record){const state=read();if(state.items.some(c=>c.name===record.category.name))fail(409,'已有同名栏目，未覆盖');const items=state.items.slice();items.splice(Math.min(record.index||0,items.length),0,record.category);persist(state,items);}
 return {publicState,save,remove,reorder,restore};
}
module.exports={createCategoryAdmin};
