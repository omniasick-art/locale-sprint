import http from 'node:http';
import {handle} from './server.mjs';
const port=Number(process.env.PORT||8787);
http.createServer(async(req,res)=>{try{const r=await handle(new Request('http://localhost:'+port+req.url,{method:req.method,headers:req.headers}),process.env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch{res.writeHead(500);res.end('Internal error')}}).listen(port,()=>console.log('Locale Sprint http://localhost:'+port));
