const fs=require('node:fs');
const path=require('node:path');
const {startServer}=require('./server.cjs');
const root=path.resolve(__dirname,'../dist');
if(!fs.existsSync(path.join(root,'index.html'))){console.error('尚无构建产物，请先运行 npm run build。');process.exit(1);}
startServer({root});
