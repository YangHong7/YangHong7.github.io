const fs=require('node:fs');
const {createFont,woff2}=require('fonteditor-core');
(async()=>{
 const request=JSON.parse(fs.readFileSync(0,'utf8'));
 await woff2.init();
 const subset=[...new Set([...request.text].map(c=>c.codePointAt(0)))];
 const font=createFont(fs.readFileSync(request.source),{type:'ttf',subset,hinting:false,compound2simple:true});
 fs.writeFileSync(request.output,font.write({type:'woff2',hinting:false}));
 console.log(JSON.stringify({characters:subset.length,bytes:fs.statSync(request.output).size}));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
