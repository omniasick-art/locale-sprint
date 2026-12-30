/* Small, deterministic concatenation of this repository's dependency-free ES modules. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const order=['fixtures','api','core','ui','og','server','worker'];
let output='// Locale Sprint — generated from src/*.mjs. Do not put credentials in this file.\n';
for(const name of order){let code=await readFile(new URL('../src/'+name+'.mjs',import.meta.url),'utf8');
code=code.replace(/^import .*?;$/gm,'').replace(/^export (?!default )/gm,'');
output+='\n// ---- '+name+' ----\n'+code;}
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/worker.mjs',import.meta.url),output);
console.log('dist/worker.mjs generated');
