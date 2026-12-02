const path=require('node:path');
const {spawn}=require('node:child_process');
const url='http://127.0.0.1:4173/__admin/';
function open(){
 console.log('内容管理：'+url);
 if(process.platform==='win32'){const child=spawn('cmd.exe',['/d','/s','/c','start "" "'+url+'"'],{stdio:'ignore',windowsHide:true});child.on('error',()=>console.log('请在浏览器中打开以上地址。'));child.unref();}
}
async function status(){
 try{const response=await fetch(url+'api/bootstrap',{signal:AbortSignal.timeout(1200)});const data=await response.json().catch(()=>null);return data?.token&&Array.isArray(data.documents)?'ready':'occupied';}catch(error){return error.name==='TimeoutError'?'occupied':'offline';}
}
(async()=>{
 const initial=await status();
 if(initial==='ready'){console.log('本地预览已在运行。');open();return;}
 if(initial==='occupied')throw new Error('4173 端口已有其他服务。请关闭该服务，或在运行新版 npm run dev 后重新打开面板。');
 const child=spawn(process.execPath,[path.join(__dirname,'dev.cjs')],{stdio:'inherit',windowsHide:true});
 let exited=false;child.on('exit',code=>{exited=true;process.exitCode=code||0;});
 child.on('error',error=>{console.error(error.message);process.exitCode=1;});
 process.on('SIGINT',()=>{if(!exited)child.kill('SIGINT');});
 for(let i=0;i<50&&!exited;i++){if(await status()==='ready'){open();console.log('保持本窗口运行；关闭后本地预览会停止。');return;}await new Promise(resolve=>setTimeout(resolve,200));}
 if(!exited){console.error('启动较慢，请稍后打开 '+url);}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
