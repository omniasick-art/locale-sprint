import {readFile,writeFile,mkdir} from 'node:fs/promises';
const core=(await readFile(new URL('../dist/worker.mjs',import.meta.url),'utf8')).replace('export default {fetch(request,env)','const coreWorker={fetch(request,env)');
if(!core.includes('const coreWorker='))throw Error('Core wrapper not found');
const vault=await readFile(new URL('vault.mjs',import.meta.url),'utf8');
const final=await readFile(new URL('final.mjs',import.meta.url),'utf8');
await mkdir(new URL('../dist/hosting/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/hosting/index.js',import.meta.url),[core,vault,final,'export default {fetch(request,env){return siteFetch(request,env)}};'].join('\n'));
