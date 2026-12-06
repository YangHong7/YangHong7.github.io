(() => {
'use strict';
const $=selector=>document.querySelector(selector),form=$('#editor-form');
const state={page:'post',documents:[],categories:[],images:[],current:null,dirty:false,token:'',selection:null,picker:null,replaceImage:null,albums:[],managedCategories:[],categoryRevision:'',imageGrade:'C',imageScope:null,imageTreeOpen:new Set(),unlocked:new Set()};
let statusTimer;
let previewTimer, previewGeneration=0, previewMode='split';
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function message(text,error=false){clearTimeout(statusTimer);const el=$('#status');el.textContent=text;el.className='visible'+(error?' error':'');if(!error)statusTimer=setTimeout(()=>el.className='',6500);}
async function api(route,data){const response=await fetch('/__admin/api/'+route,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json','X-Admin-Token':state.token},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});let value;try{value=await response.json();}catch{throw Error('服务没有返回有效数据，请确认 npm run dev 仍在运行');}if(!response.ok)throw Error(value.error||'操作失败');return value;}
function dirty(value=true){state.dirty=value;$('#dirty-state').textContent=value?'有未保存的修改':'未修改';if(value)queuePreview();}
function canLeave(){return !state.dirty||confirm('当前正文尚未保存，确定放弃这些修改吗？');}
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function field(name){return form.elements.namedItem(name);}
function fillDocument(doc){state.selection=null;state.current=doc;$('#document-information').open=!doc.key;$('#editor-empty').hidden=true;form.hidden=false;for(const name of ['title','date','updated','category','description','cover'])field(name).value=doc.fields[name]||'';field('tags').value=(doc.fields.tags||[]).join(', ');for(const name of ['draft','katex','demo'])field(name).checked=!!doc.fields[name];field('body').value=doc.body||'';$('#file-path').textContent=doc.key?'source/'+doc.key:'保存后会创建 Markdown 文件';$('#editor-heading').textContent=doc.key?'编辑'+(doc.kind==='note'?'随笔':'文章'):'新建'+(doc.kind==='note'?'随笔':'文章');$('#delete-document').hidden=!doc.key;$('#open-document').hidden=!doc.key||doc.fields.draft;const id=doc.slug||doc.key?.split('/').pop()?.replace(/\.md$/,'');if(id)$('#open-document').href='/#article/'+encodeURIComponent(id);dirty(false);$('.workbench').classList.add('has-document');$('.workbench').classList.remove('show-list');$('#toggle-documents').hidden=false;updateListButton();setEditorMode(previewMode);queuePreview(0);renderDocuments();}
async function bootstrap(){
 const data=await api('bootstrap');state.token=data.token;state.documents=data.documents;state.categories=data.categories||[];state.albums=data.gallery.albums||[];
 $('#post-count').textContent=state.documents.filter(d=>d.kind==='post').length;$('#note-count').textContent=state.documents.filter(d=>d.kind==='note').length;
 $('#category-options').replaceChildren(...state.categories.map(c=>{const option=node('option');option.value=c.name;return option;}));
 refreshAlbumControls();renderDocuments();
}
function refreshAlbumControls(){
 for(const id of ['upload-album','image-album-filter','photo-album']){
  const select=$('#'+id),previous=select.value;select.replaceChildren();
  const add=(value,text)=>{const option=node('option','',text);option.value=value;select.append(option);};
  if(id==='image-album-filter'){add('all','全部相册');add('none','尚未加入相册');}
  state.albums.forEach(album=>add(album.id,album.title));
  if([...select.options].some(o=>o.value===previous))select.value=previous;
 }
 updateUploadControls();
}
function updateUploadControls(){$('#upload-album-wrap').hidden=$('#upload-grade').value!=='C';}
function renderDocuments(){const query=$('#search').value.trim().toLowerCase();const docs=state.documents.filter(d=>d.kind===state.page&&[d.title,...(d.tags||[])].join(' ').toLowerCase().includes(query));$('#documents').replaceChildren();for(const doc of docs){const button=node('button','doc-row'+(doc.key===state.current?.key?' active':''));button.type='button';const title=node('strong','',doc.title);if(doc.draft)title.append(node('span','badge','草稿'));if(doc.demo)title.append(node('span','badge','示例'));button.append(title,node('small','',doc.error||[doc.date,doc.category].filter(Boolean).join(' · ')));button.addEventListener('click',async()=>{if(!canLeave())return;try{const selected=await api('document?key='+encodeURIComponent(doc.key));fillDocument(selected);}catch(e){message(e.message,true);}});$('#documents').append(button);}if(!docs.length)$('#documents').append(node('div','empty','还没有内容，可以先新建一篇。'));}
async function showPage(page,{keep=false}={}){
 if(!keep&&state.dirty&&!canLeave())return;
 if(!keep&&['post','note'].includes(page)&&state.current?.kind!==page){state.current=null;form.hidden=true;$('#editor-empty').hidden=false;$('.workbench').classList.remove('has-document');$('#toggle-documents').hidden=true;dirty(false);}
 state.page=page;$('#toggle-documents').hidden=!['post','note'].includes(page)||!state.current;
 document.querySelectorAll('[data-page]').forEach(button=>button.classList.toggle('active',button.dataset.page===page));
 $('#documents-view').hidden=!['post','note'].includes(page);$('#images-view').hidden=page!=='images';$('#albums-view').hidden=page!=='albums';$('#trash-view').hidden=page!=='trash';$('#categories-view').hidden=page!=='categories';$('#cancel-category-cover').hidden=!(page==='images'&&state.picker==='category-cover');
 const titles={post:['文章','整理笔记，保存每一次理解。'],note:['随笔','标题和摘要展示，点击后阅读完整随笔。'],images:['图片库','按用途管理图片，固定资源默认锁定。'],albums:['相册管理','自由创建相册，整理不同主题和出行的照片。'],categories:['栏目管理','整理栏目封面与介绍，调整网站分类展示顺序。'],trash:['回收站','误删的内容可以在这里找回来。']};
 $('#page-title').textContent=titles[page][0];$('#page-description').textContent=state.picker&&page==='images'?'选一张图片，插入正文或设为封面。':titles[page][1];$('#new-document').textContent=page==='note'?'新建随笔':'新建文章';
 if(page==='categories')await loadCategories();else if(page==='images')await loadImages();else if(page==='albums')await loadAlbums();else if(page==='trash')await loadTrash();else renderDocuments();
}
function collect(){return {key:state.current.key,kind:state.current.kind,revision:state.current.revision,title:field('title').value,date:field('date').value,updated:field('updated').value,category:field('category').value,tags:field('tags').value.split(/[,，;；\n]/).map(x=>x.trim()).filter(Boolean),description:field('description').value,cover:field('cover').value,katex:field('katex').checked,draft:field('draft').checked,demo:field('demo').checked,body:field('body').value};}
function insert(text){const area=field('body'),selection=state.selection||{start:area.selectionStart,end:area.selectionEnd};area.setRangeText(text,selection.start,selection.end,'end');state.selection={start:area.selectionStart,end:area.selectionEnd};dirty();area.focus();}
function button(label,action,cls='quiet'){const el=node('button',cls,label);el.type='button';el.addEventListener('click',()=>Promise.resolve(action()).catch(e=>message(e.message,true)));return el;}
function confirmAction(title,text,confirmLabel='移入回收站'){return new Promise(resolve=>{$('#confirm-yes').textContent=confirmLabel;$('#confirm-title').textContent=title;$('#confirm-message').textContent=text;const dialog=$('#confirm-dialog');function finish(value){dialog.close();resolve(value);}$('#confirm-cancel').onclick=()=>finish(false);$('#confirm-yes').onclick=()=>finish(true);dialog.oncancel=event=>{event.preventDefault();finish(false);};dialog.showModal();});}
const gradeNames={S:'固定资源 · 慎重修改',A:'文章插图',B:'随笔图片',C:'相册照片'};
const gradeDescriptions={all:'同一张图片可用于多个位置；用作封面的图片始终保留 S 级保护。',S:'首页图、头像、栏目图、文章首图等固定资源。替换和删除默认锁定，需明确解锁。',A:'文章正文中使用的插图。封面兼用图仍显示 S 级保护标识。',B:'随笔中的配图。随笔封面仍显示 S 级保护标识。',C:'按相册筛选照片；上传时选择目标相册，也可以编辑照片信息来移动相册。'};
function matchesGrade(image,grade){return grade==='all'||image.grade===grade||image.roles?.includes(grade)||(grade==='C'&&image.photo);}
async function loadImages(){state.images=await api('images');renderImages();}
// 分类来自实际引用：同一张图可出现在多篇文章中，不复制或移动源文件。
function imageGroups(){
 const root={id:'root',label:'当前用途的全部图片',keys:new Set(),children:new Map()};
 function add(image,path){let parent=root;parent.keys.add(image.key);for(const [id,label] of path){if(!parent.children.has(id))parent.children.set(id,{id:parent.id+'/'+encodeURIComponent(id),label,keys:new Set(),children:new Map()});parent=parent.children.get(id);parent.keys.add(image.key);}}
 const docs=(image,prefix,placement)=>{for(const category of placement.categories||['未分类'])add(image,[...prefix,['category:'+category,category],['doc:'+placement.documentKey,placement.title]]);};
 for(const image of state.images.filter(i=>matchesGrade(i,state.imageGrade))){
  const grades=state.imageGrade==='all'?['S','A','B','C'].filter(g=>matchesGrade(image,g)):[state.imageGrade];
  for(const grade of grades){const prefix=state.imageGrade==='all'?[[grade,grade+' · '+gradeNames[grade]]]:[];let found=false;
   if(grade==='C'&&image.photo){const album=state.albums.find(a=>a.id===image.photo.album);add(image,[...prefix,['album:'+image.photo.album,album?.title||'未命名相册']]);found=true;}
   for(const placement of (image.placements||[]).filter(p=>p.grade===grade)){
    found=true;
    if(placement.documentKey)docs(image,grade==='S'?[...prefix,[placement.kind,placement.label]]:prefix,placement);
    else if(placement.kind==='column')add(image,[...prefix,['column','栏目封面'],['category:'+placement.category,placement.category]]);
    else add(image,[...prefix,[placement.kind,'首页与网站信息'],[placement.label,placement.label]]);
   }
   if(!found)add(image,[...prefix,['unassigned',grade==='S'?'其他固定资源 / 尚未引用':grade==='C'?'尚未加入相册':'尚未关联内容']]);
  }
 }
 return root;
}
function renderImageTree(root){
 const nodes=new Map();const collect=n=>{nodes.set(n.id,n);n.children.forEach(collect);};collect(root);
 if(!nodes.has(state.imageScope))state.imageScope=null;
 const selected=nodes.get(state.imageScope)||root;
 const container=$('#image-tree');container.replaceChildren();
 const selectButton=n=>{const b=button(n.label,()=>{state.imageScope=n.id;$('#image-album-filter').value='all';renderImages();},'image-tree-select');b.title=n.label;b.setAttribute('aria-current',String(n===selected));b.append(node('span','',String(n.keys.size)));return b;};
 container.append(selectButton(root));
 function draw(n,parent){if(!n.children.size){parent.append(selectButton(n));return;}const branch=node('details','image-tree-branch');branch.open=state.imageTreeOpen.has(n.id)||selected.id.startsWith(n.id+'/');const summary=node('summary');summary.append(node('span','',n.label),node('small','',String(n.keys.size)));branch.append(summary);branch.addEventListener('toggle',()=>{if(branch.open)state.imageTreeOpen.add(n.id);else state.imageTreeOpen.delete(n.id);});const content=node('div','image-tree-children');content.append(selectButton(n));n.children.forEach(child=>draw(child,content));branch.append(content);parent.append(branch);}
 root.children.forEach(n=>draw(n,container));
 const crumbs=[];function trace(n){if(selected.id===n.id||selected.id.startsWith(n.id+'/')){if(n!==root)crumbs.push(n.label);n.children.forEach(trace);}}trace(root);
 $('#image-scope').textContent=crumbs.length?crumbs.join(' / '):'全部 · '+(gradeNames[state.imageGrade]||'所有用途');
 return selected.keys;
}
function renderImages(){
 const scopeKeys=renderImageTree(imageGroups());
 const query=$('#image-search').value.trim().toLowerCase(),albumFilter=$('#image-album-filter').value;
 const images=state.images.filter(image=>matchesGrade(image,state.imageGrade)&&scopeKeys.has(image.key)&&[image.name,...(image.placements||[]).flatMap(p=>[p.title,p.category,...(p.categories||[])]),image.photo?.title,image.photo?.subtitle,image.photo?.location].filter(Boolean).join(' ').toLowerCase().includes(query)&&((!['C','all'].includes(state.imageGrade))||albumFilter==='all'||(albumFilter==='none'?!image.photo:image.photo?.album===albumFilter)));
 document.querySelectorAll('[data-grade]').forEach(tab=>{tab.classList.toggle('active',tab.dataset.grade===state.imageGrade);tab.setAttribute('aria-pressed',String(tab.dataset.grade===state.imageGrade));tab.querySelector('span').textContent=state.images.filter(image=>matchesGrade(image,tab.dataset.grade)).length;});
 $('#grade-description').textContent=gradeDescriptions[state.imageGrade];$('#album-filter-wrap').hidden=!['C','all'].includes(state.imageGrade);$('#image-count').textContent=images.length+' 张图片';$('#images').replaceChildren();
 for(const image of images){
  const card=node('article','panel image-card');const img=node('img');img.src='/__admin/image?key='+encodeURIComponent(image.key);img.alt=image.name;img.loading='lazy';
  const badges=node('div','image-badges');badges.append(node('span','grade-badge grade-'+image.grade,image.grade+' · '+gradeNames[image.grade]));if(image.photo)badges.append(node('span','image-album',state.albums.find(a=>a.id===image.photo.album)?.title||'相册'));
  const automaticTitle=image.photo?.title===image.name.replace(/\.[^.]+$/,'');const displayTitle=automaticTitle?(image.photo.subtitle||image.photo.location||image.photo.title):(image.photo?.title||image.name);
  card.append(img,badges,node('h3','',displayTitle),node('p','image-filename',image.name+' · '+Math.round(image.size/1024)+' KB'));
  if(image.photo?.subtitle&&image.photo.subtitle!==displayTitle)card.append(node('p','',image.photo.subtitle));
  const unlocked=state.unlocked.has(image.key),editable=!image.protected||unlocked;
  const actions=node('div','actions');
  if(state.picker==='category-cover'){actions.append(button('用作栏目封面',()=>useImage(image,'category-cover')));}
  else if(state.picker){actions.append(button('插入正文',()=>useImage(image,'body')),button('设为封面',()=>useImage(image,'cover')));}
  else if(state.imageGrade==='C'||image.photo){actions.append(button(image.photo?'编辑照片 / 移动':'加入相册',()=>editPhoto(image)));}
  else if(state.current){actions.append(button('插入正文',()=>useImage(image,'body')),button('设为封面',()=>useImage(image,'cover')));}
  if(image.protected&&!unlocked)actions.append(button('解锁修改',async()=>{if(await confirmAction('解锁 S 级固定资源？','替换此图可能同时影响首页、栏目或文章封面。请核对下方引用位置后再操作。','解锁本次修改')){state.unlocked.add(image.key);renderImages();}}));
  card.append(actions);
  const more=node('details','image-tools');more.append(node('summary','','更多操作'));const tools=node('div','actions');
  const replace=button('替换图片',()=>{state.replaceImage=image;$('#upload-files').multiple=false;$('#upload-files').click();});replace.disabled=!editable;tools.append(replace);
  if(!state.picker){tools.append(button('插入正文',()=>useImage(image,'body')),button('设为封面',()=>useImage(image,'cover')));}
  if(state.imageGrade!=='C'&&!image.photo)tools.append(button('加入相册',()=>editPhoto(image)));
  tools.append(button('复制路径',async()=>{await navigator.clipboard.writeText(image.url);message('已复制图片路径');}));
  if(image.photo)tools.append(button('移出相册',async()=>{if(!await confirmAction('移出相册？','只移除相册条目，图片文件仍保留，可在回收站恢复。'))return;await api('gallery-delete',{src:image.photo.src});await loadImages();message('已移出相册');},'danger'));
  const remove=button('删除图片',async()=>{if(image.refs.length){message('图片仍被引用，请先处理引用：'+image.refs.join('、'),true);return;}if(!await confirmAction('删除图片？',image.name+' 将移入回收站。'))return;await api('delete',{kind:'image',key:image.key,confirmS:unlocked});await loadImages();message('已移入回收站');},'danger');remove.disabled=!editable;tools.append(remove);more.append(tools);
  const gradeLabel=node('label','grade-control','用途分级');const gradeSelect=node('select');gradeSelect.setAttribute('aria-label','图片分级：'+image.name);for(const grade of ['S','A','B','C']){const option=node('option','',grade+' · '+gradeNames[grade]);option.value=grade;gradeSelect.append(option);}gradeSelect.value=image.grade;gradeSelect.disabled=image.fixed||!editable;gradeSelect.addEventListener('change',async()=>{try{await api('image-grade',{key:image.key,grade:gradeSelect.value,confirmS:unlocked});await loadImages();message('用途分级已更新');}catch(e){gradeSelect.value=image.grade;message(e.message,true);}});gradeLabel.append(gradeSelect);more.append(gradeLabel);card.append(more);
  if(image.refs.length||image.reasons?.length){const refs=node('details');refs.append(node('summary','','用途与引用位置'),node('p','',[...(image.reasons||[]),...image.refs.map(ref=>'source/'+ref)].join('\n')));card.append(refs);}
  $('#images').append(card);
 }
 if(!images.length)$('#images').append(node('div','panel empty','这个分类下暂时没有图片，可以上传或调整筛选。'));
}
function editPhoto(image){
 if(!state.albums.length){message('请先在相册管理中新建一个相册。',true);return;}
 const photo=image.photo||{src:image.url,title:'',album:$('#image-album-filter').value};
 const photoForm=$('#photo-form');for(const name of ['src','title','subtitle','date','location'])photoForm.elements.namedItem(name).value=photo[name]?String(photo[name]).slice(0,name==='date'?10:Infinity):'';
 $('#photo-album').value=state.albums.some(a=>a.id===photo.album)?photo.album:state.albums[0].id;
 $('#photo-thumbnail').src='/__admin/image?key='+encodeURIComponent(image.key);$('#photo-editor').showModal();
}
async function loadAlbums(){await bootstrap();const images=await api('images');$('#albums').replaceChildren();for(const album of state.albums){
 const photos=images.filter(image=>image.photo?.album===album.id),card=node('article','panel admin-album-card');
 if(photos[0]){const cover=node('img');cover.src='/__admin/image?key='+encodeURIComponent(photos[0].key);cover.alt=album.title;card.append(cover);}else card.append(node('div','admin-album-empty','暂时没有照片'));
 const copy=node('div','admin-album-copy');copy.append(node('h2','',album.title),node('p','',photos.length+' 张照片'));if(album.description)copy.append(node('p','',album.description));
 const actions=node('div','actions');actions.append(button('查看照片',async()=>{state.imageGrade='C';state.imageScope=null;$('#image-album-filter').value=album.id;$('#upload-grade').value='C';$('#upload-album').value=album.id;updateUploadControls();await showPage('images',{keep:true});}),button('编辑相册',()=>editAlbum(album)),button('删除空相册',async()=>{if(photos.length){message('请先移动或移出相册中的照片，再删除空相册。',true);return;}if(!await confirmAction('删除空相册？',album.title+' 将移入回收站，不会删除图片文件。'))return;await api('album-delete',{id:album.id});await loadAlbums();message('空相册已移入回收站');},'danger'));copy.append(actions);card.append(copy);$('#albums').append(card);
 }if(!state.albums.length)$('#albums').append(node('div','panel empty','还没有相册，点击“新建相册”开始。'));
}
function editAlbum(album={}){const albumForm=$('#album-form');for(const name of ['id','title','description','notice'])albumForm.elements.namedItem(name).value=album[name]||'';$('#album-editor-title').textContent=album.id?'编辑相册':'新建相册';$('#album-editor').showModal();}
async function useImage(image,mode){if(mode==='category-cover'){const form=$('#category-form');form.elements.namedItem('cover').value=image.url;state.picker=null;await showPage('categories',{keep:true});updateCategoryCover();$('#category-editor').showModal();message('封面已选择，保存栏目后生效。');return;}if(!state.current){message('请先选择或新建文章/随笔，再选择配图。',true);return;}await showPage(state.current.kind,{keep:true});if(mode==='cover')field('cover').value=image.url;else insert('!['+image.name.replace(/[\[\]]/g,'')+']('+image.displayUrl+')\n');state.picker=null;dirty();message(mode==='cover'?'封面已选择，记得保存文章。':'图片已插入，记得保存文章。');}
function editPhoto(image){const photo=image.photo||{src:image.url,title:''};const photoForm=$('#photo-form');for(const name of ['src','title','subtitle','date','location'])photoForm.elements.namedItem(name).value=photo[name]?String(photo[name]).slice(0,name==='date'?10:Infinity):'';$('#photo-thumbnail').src='/__admin/image?key='+encodeURIComponent(image.key);$('#photo-editor').showModal();}
async function loadTrash(){const items=await api('trash');$('#trash-list').replaceChildren();for(const item of items){const row=node('div','trash-row'),text=node('div');text.append(node('strong','',item.title),node('small','',(item.kind==='category'?'栏目':item.kind==='album'?'相册':item.kind==='gallery'?'相册照片':'文件')+' · '+new Date(item.at).toLocaleString('zh-CN')));row.append(text,button('恢复',async()=>{await api('restore',{id:item.id});await bootstrap();await loadTrash();message('内容已恢复');}));$('#trash-list').append(row);}if(!items.length)$('#trash-list').append(node('div','empty','回收站是空的。'));}
document.querySelectorAll('[data-page]').forEach(el=>el.addEventListener('click',()=>showPage(el.dataset.page,{keep:['images','albums','categories','trash'].includes(el.dataset.page)}).catch(e=>message(e.message,true))));
$('#search').addEventListener('input',renderDocuments);$('#image-search').addEventListener('input',renderImages);$('#image-album-filter').addEventListener('change',()=>{state.imageScope=null;if(state.albums.some(a=>a.id===$('#image-album-filter').value))$('#upload-album').value=$('#image-album-filter').value;renderImages();});
document.querySelectorAll('[data-grade]').forEach(tab=>tab.addEventListener('click',()=>{state.imageGrade=tab.dataset.grade;state.imageScope=null;$('#image-album-filter').value='all';if(state.imageGrade!=='all')$('#upload-grade').value=state.imageGrade;updateUploadControls();renderImages();}));
$('#upload-grade').addEventListener('change',updateUploadControls);
$('#new-album').addEventListener('click',()=>editAlbum());
$('#close-album').addEventListener('click',()=>$('#album-editor').close());
$('#refresh').addEventListener('click',async()=>{try{await bootstrap();if(state.page==='images')await loadImages();if(state.page==='trash')await loadTrash();if(state.page==='albums')await loadAlbums();if(state.page==='categories')await loadCategories();message('列表已刷新');}catch(e){message(e.message,true);}});
$('#new-document').addEventListener('click',()=>{if(!canLeave())return;fillDocument({key:null,kind:state.page,body:'',fields:{title:'',date:today(),category:state.page==='note'?'想法':'数字 IC',tags:[],draft:false,katex:false,demo:false}});field('title').focus();});
form.addEventListener('input',()=>dirty());
field('body').addEventListener('blur',()=>state.selection={start:field('body').selectionStart,end:field('body').selectionEnd});
form.addEventListener('submit',async event=>{event.preventDefault();const save=$('#save');save.disabled=true;try{const doc=await api('document',collect());fillDocument(doc);await bootstrap();message('已保存到 source/'+doc.key+'，网站预览会自动更新。');}catch(e){message(e.message,true);}finally{save.disabled=false;}});
$('#delete-document').addEventListener('click',async()=>{try{if(!await confirmAction('删除这篇内容？','“'+field('title').value+'”将移入回收站。'))return;await api('delete',{kind:'document',key:state.current.key,revision:state.current.revision});state.current=null;form.hidden=true;$('#editor-empty').hidden=false;$('.workbench').classList.remove('has-document');$('#toggle-documents').hidden=true;dirty(false);await bootstrap();message('已移入回收站');}catch(e){message(e.message,true);}});
$('#choose-cover').addEventListener('click',()=>{state.picker='cover';showPage('images',{keep:true}).catch(e=>message(e.message,true));});
$('#insert-image').addEventListener('click',()=>{state.picker='body';showPage('images',{keep:true}).catch(e=>message(e.message,true));});
$('#insert-heading').addEventListener('click',()=>insert('\n## 小标题\n'));
$('#insert-bold').addEventListener('click',()=>{const area=field('body');const s=state.selection||{start:area.selectionStart,end:area.selectionEnd};insert('**'+(area.value.slice(s.start,s.end)||'加粗文字')+'**');});
function updateListButton() {
  const open=$('.workbench').classList.contains('show-list');
  $('#toggle-documents').textContent=open?'收起内容列表':'显示内容列表';
  $('#toggle-documents').setAttribute('aria-expanded',String(open));
}
$('#toggle-documents').addEventListener('click',()=>{$('.workbench').classList.toggle('show-list');updateListButton();});
function setEditorMode(mode) {
  previewMode=mode;
  $('#body-workspace').dataset.mode=mode;
  document.querySelectorAll('[data-editor-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.editorMode===mode)));
  if(mode!=='edit')queuePreview(0);
}
document.querySelectorAll('[data-editor-mode]').forEach(button=>button.addEventListener('click',()=>setEditorMode(button.dataset.editorMode)));
function queuePreview(delay=350) {
  clearTimeout(previewTimer);
  const generation=++previewGeneration;
  if(!state.current||previewMode==='edit')return;
  $('#preview-state').textContent='正在更新…';
  previewTimer=setTimeout(()=>renderLivePreview(generation),delay);
}
async function renderLivePreview(generation) {
  const frame=$('#markdown-preview');
  try {
    const body=field('body').value;
    const katex=field('katex').checked;
    const {html}=await api('preview',{body,katex});
    if(generation!==previewGeneration)return;
    let scrollTop=0;
    try{scrollTop=frame.contentDocument?.scrollingElement?.scrollTop||0;}catch{}
    frame.onload=()=>{
      if(generation!==previewGeneration)return;
      try{frame.contentWindow.scrollTo(0,scrollTop);}catch{}
      $('#preview-state').textContent='已更新 · 未保存也可预览';
      $('#preview-state').classList.remove('is-error');
    };
    frame.srcdoc='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; script-src &#39;none&#39;; form-action &#39;none&#39;; img-src '+location.origin+' data:; style-src '+location.origin+'; font-src '+location.origin+';"><link rel="stylesheet" href="/assets/css/site.css"><link rel="stylesheet" href="/assets/vendor/katex/katex.min.css"><link rel="stylesheet" href="/__admin/preview.css"></head><body><main class="article-shell"><article class="panel article-card"><div class="prose">'+html+'</div></article></main></body></html>';
  }catch(error){
    if(generation!==previewGeneration)return;
    $('#preview-state').textContent='预览暂未更新：'+error.message.slice(0,100);
    $('#preview-state').classList.add('is-error');
  }
}
$('#upload-button').addEventListener('click',()=>{state.replaceImage=null;if($('#upload-grade').value==='C'&&!$('#upload-album').value){message('请先新建相册。',true);return;}$('#upload-files').multiple=true;$('#upload-files').click();});
$('#upload-files').addEventListener('change',async event=>{const files=[...event.target.files];$('#upload-button').disabled=true;let count=0;try{for(const file of files){if(file.size>12*1024*1024)throw Error(file.name+' 超过 12 MB');message('正在上传 '+file.name+'…');const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});await api('upload',{name:file.name,data,grade:$('#upload-grade').value,album:$('#upload-grade').value==='C'?$('#upload-album').value:undefined,replaceKey:state.replaceImage?.key,revision:state.replaceImage?.revision,confirmS:state.replaceImage?state.unlocked.has(state.replaceImage.key):false});count++;}message(state.replaceImage?'图片已替换，原有正文和封面引用保持有效。':'已上传 '+count+' 张图片。');}catch(e){message((count?'已上传 '+count+' 张；':'')+e.message,true);}finally{event.target.value='';state.replaceImage=null;$('#upload-button').disabled=false;await loadImages();}});
$('#photo-form').addEventListener('submit',async event=>{event.preventDefault();try{await api('gallery',Object.fromEntries(new FormData(event.target)));$('#photo-editor').close();await loadImages();message('照片信息和所属相册已保存');}catch(e){message(e.message,true);}});
$('#close-photo').addEventListener('click',()=>$('#photo-editor').close());
$('#album-form').addEventListener('submit',async event=>{event.preventDefault();try{await api('album-save',Object.fromEntries(new FormData(event.target)));$('#album-editor').close();await loadAlbums();message('相册已保存，网站会自动更新。');}catch(e){message(e.message,true);}});

async function loadCategories(){
 const result=await api('categories');state.managedCategories=result.categories;state.categoryRevision=result.revision;
 $('#categories-list').replaceChildren();
 result.categories.forEach((category,index)=>{
  const card=node('article','panel admin-album-card category-management-card');
  if(category.cover){const image=node('img');image.src='/__admin/image?key='+encodeURIComponent(category.cover.slice(1));image.alt=category.name+'栏目封面';image.loading='lazy';card.append(image);}else card.append(node('div','admin-album-empty','默认封面'));
  const copy=node('div','admin-album-copy');copy.append(node('h2','',category.name),node('p','',category.description||'还没有栏目介绍'),node('p','',category.postCount+' 篇文章 · '+category.noteCount+' 篇随笔'));
  if(category.implicit)copy.append(node('p','category-implicit','从内容分类中识别，保存后加入栏目配置。'));
  const actions=node('div','actions');
  actions.append(button('编辑栏目',()=>editCategory(category)));
  const move=async offset=>{const names=state.managedCategories.map(c=>c.name);[names[index],names[index+offset]]=[names[index+offset],names[index]];await api('category-reorder',{names,revision:state.categoryRevision});await loadCategories();message('栏目顺序已保存');};
  const up=button('上移',()=>move(-1)),down=button('下移',()=>move(1));up.disabled=index===0;down.disabled=index===result.categories.length-1;
  up.setAttribute('aria-label','上移栏目：'+category.name);down.setAttribute('aria-label','下移栏目：'+category.name);actions.append(up,down);
  actions.append(button('删除栏目',async()=>{
   if(category.postCount+category.noteCount){message('栏目仍有文章或随笔，请先修改这些内容的分类后再删除。',true);return;}
   if(!await confirmAction('删除空栏目？','“'+category.name+'”将移入回收站，封面图片保留。'))return;
   await api('category-delete',{name:category.name,revision:state.categoryRevision});await bootstrap();await loadCategories();message('栏目已移入回收站');
  },'danger'));
  const preview=node('a','category-preview-link','查看网站栏目 ↗');preview.href='/#categories/'+encodeURIComponent(category.name);preview.target='_blank';preview.rel='noopener';copy.append(actions,preview);card.append(copy);$('#categories-list').append(card);
 });
 if(!result.categories.length)$('#categories-list').append(node('div','panel empty','还没有栏目，点击“新建栏目”开始。'));
}
function updateCategoryCover(){const value=$('#category-form').elements.namedItem('cover').value.trim();const image=$('#category-cover-preview');image.hidden=!value.startsWith('/assets/images/');if(!image.hidden)image.src='/__admin/image?key='+encodeURIComponent(value.slice(1));}
function editCategory(category={}){
 const form=$('#category-form');form.reset();form.elements.namedItem('originalName').value=category.name||'';form.elements.namedItem('revision').value=state.categoryRevision;
 for(const name of ['name','description','cover'])form.elements.namedItem(name).value=category[name]||'';
 $('#category-editor-title').textContent=category.name?'编辑栏目':'新建栏目';updateCategoryCover();$('#category-editor').showModal();
}
$('#new-category').addEventListener('click',()=>editCategory());
$('#close-category').addEventListener('click',()=>$('#category-editor').close());
$('#category-form').elements.namedItem('cover').addEventListener('input',updateCategoryCover);
$('#choose-category-cover').addEventListener('click',()=>{state.picker='category-cover';state.imageGrade='S';state.imageScope=null;$('#category-editor').close();showPage('images',{keep:true}).catch(e=>message(e.message,true));});
$('#cancel-category-cover').addEventListener('click',async()=>{state.picker=null;try{await showPage('categories',{keep:true});$('#category-editor').showModal();}catch(e){message(e.message,true);}});
$('#category-form').addEventListener('submit',async event=>{
 event.preventDefault();const data=Object.fromEntries(new FormData(event.target));
 if(state.dirty&&data.originalName&&data.originalName!==data.name){message('请先保存正在编辑的文章或随笔，再修改栏目名称。',true);return;}
 const submit=event.target.querySelector('[type=submit]');submit.disabled=true;
 try{const result=await api('category-save',data);$('#category-editor').close();await bootstrap();if(state.current?.key&&!state.dirty)fillDocument(await api('document?key='+encodeURIComponent(state.current.key)));await loadCategories();message('栏目已保存'+(result.renamedDocuments?'，同步更新 '+result.renamedDocuments+' 篇内容的分类':'')+'。网站预览会自动更新。');}
 catch(e){message(e.message,true);}finally{submit.disabled=false;}
});

window.addEventListener('beforeunload',event=>{if(state.dirty){event.preventDefault();event.returnValue='';}});
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&state.current){event.preventDefault();form.requestSubmit();}});
bootstrap().catch(e=>message('无法加载面板：'+e.message,true));
})();