import http from 'node:http';
import { multiplayer } from './multiplayer.js';
const multi=multiplayer();
import { readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';
const root = resolve(import.meta.dirname);
http.createServer(async (req,res) => {
  try {
    if (await multi.api(req,res,new URL(req.url,'http://localhost'))) return;
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url,'http://localhost').pathname === '/' ? '/index.html' : new URL(req.url,'http://localhost').pathname));
    const file = relative(root, path);
    if (file.startsWith('..') || isAbsolute(file)) { res.writeHead(403).end(); return; }
    if (!['index.html','style.css','game.js','engine.js','network.js','characters.js','maps.js'].includes(file)) { res.writeHead(404).end('Not found'); return; }
    const data = await readFile(path);
    res.writeHead(200, {'Content-Type': ({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'})[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(Number(process.env.PORT || 3000),'0.0.0.0',()=>console.log('Bubble Bay running on port '+(process.env.PORT || 3000)));
