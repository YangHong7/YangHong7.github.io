const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
function startServer({root=path.resolve(__dirname,'../dist'),localAudio=false,version=()=>'',port=4173}={}) {
const audioRoot=path.resolve(__dirname,'../source/assets/audio');
const admin=localAudio?require('./admin.cjs').createAdmin({root:path.dirname(root)}):null;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.flac': 'audio/flac',
  '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg'
};
const server = http.createServer((req, res) => {
  if(admin && /^\/__admin(?:[/?]|$)/.test(req.url)){admin.handle(req,res);return;}
  if(localAudio && req.url==='/__dev_version'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end(version());}
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
  let file;
  try { file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
  catch { res.writeHead(400); return res.end(); }
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  if (file === root) file = path.join(root, 'index.html');
  if(localAudio && file.startsWith(path.join(root,'assets/audio')+path.sep)){file=path.join(audioRoot,path.relative(path.join(root,'assets/audio'),file));}
  if(localAudio && file===path.join(root,'index.html')){
    const html=fs.readFileSync(file,'utf8').replace('</body>',`<script>let buildVersion;setInterval(async()=>{try{const next=await(await fetch('/__dev_version',{cache:'no-store'})).text();if(buildVersion!==undefined&&next!==buildVersion)location.reload();buildVersion=next;}catch{}},800);</script></body>`);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(req.method==='HEAD'?undefined:html);
  }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const headers = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
    let start = 0, end = stat.size - 1, status = 200;
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (match && (match[1] || match[2])) {
        if (!match[1]) start = Math.max(0, stat.size - Number(match[2]));
        else { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
      }
      if (!match || !(match[1] || match[2]) || start > end || start >= stat.size || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end();
      }
      status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = end - start + 1;
    res.writeHead(status, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
});
server.listen(port,'127.0.0.1',()=>{console.log('Local: http://127.0.0.1:'+port+'/');if(localAudio)console.log('管理面板: http://127.0.0.1:'+port+'/__admin/');});
return server;
}
module.exports={startServer};
