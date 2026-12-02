const fs=require('node:fs'),path=require('node:path');
const args=process.argv.slice(2),title=args.find(arg=>!arg.startsWith('--'));
if(!title){console.error('用法：npm run new -- "文章标题" [--note] [--draft]');process.exit(1);}
const name=title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/[. ]+$/g,'').trim();
if(!name||name==='.'||name==='..'){console.error('文章标题不能用作文件名');process.exit(1);}
const root=path.resolve(__dirname,'..'),note=args.includes('--note');
const file=path.join(root,'source',note?'_notes':'_posts',name+'.md');
const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
const get=type=>parts.find(part=>part.type===type).value;
const values={title:JSON.stringify(title),date:`${get('year')}-${get('month')}-${get('day')}`,category:note?'想法':'数字 IC',tag:note?'随笔':'RTL',draft:String(args.includes('--draft'))};
const template=fs.readFileSync(path.join(root,'templates/post.md'),'utf8').replace(/^\uFEFF/,'').replace(/\{\{(\w+)\}\}/g,(_,key)=>values[key]);
fs.writeFileSync(file,template,{flag:'wx'});console.log('已创建：'+file);
