import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../src/server.mjs';
import {script} from '../src/ui.mjs';
import {sample, demoEntity} from '../src/fixtures.mjs';
import {allocate,planTasks} from '../src/core.mjs';
import {clearCache,source} from '../src/api.mjs';
const request=p=>new Request('https://locale.example'+p);
const demoPath='/workbench/en/demo-lunafield/demo-skincare';
test('home → search → workbench → individual question, server rendered',async()=>{
 let r=await handle(request('/'));assert.equal(r.status,200);assert.match(await r.text(),/시장 조사 시작/);
 r=await handle(request('/search?language=en&q=Lunafield'));assert.equal(r.status,200);assert.match(await r.text(),new RegExp(demoPath));
 r=await handle(request(demoPath));assert.equal(r.status,200);const html=await r.text();assert.match(html,/실제 측정값/);assert.match(html,/작업지시서/);assert.match(html,/demo-en-0/);
 assert.doesNotThrow(()=>JSON.parse(html.match(/<script type="application\/json" id="plan-data">(.*?)<\/script>/s)[1]));
 r=await handle(request(demoPath+'/question/demo-en-0'));assert.equal(r.status,200);assert.match(await r.text(),/Which skincare brands/);
 new Function(script);
});
test('unknown language, missing route, unknown brand, API unavailable distinguish errors',async()=>{
 assert.equal((await handle(request('/search?language=bad&q=x'))).status,400);
 assert.equal((await handle(request('/not-found'))).status,404);
 const r=await handle(request('/search?language=ja&q=Unknown'));assert.match(await r.text(),/등록된 브랜드를 찾지 못했습니다/);
 assert.equal((await handle(request('/workbench/ja/real-uuid/skincare'))).status,503);
});
test('measurement and allocation do not treat missing response as 0 or exceed budget',()=>{
 const tasks=planTasks(sample('en'),'en',source,true);
 assert.equal(tasks.find(x=>x.slug==='demo-en-0').hits,0);
 assert.equal(tasks.find(x=>x.slug==='demo-en-0').n,6);
 assert.equal(tasks.find(x=>x.slug==='demo-en-5').priority,null);
 assert.equal(tasks.find(x=>x.slug==='demo-en-5').n,0);
 assert.ok(allocate(tasks,900).reduce((a,t)=>a+t.words,0)<=900);
 assert.ok(allocate(tasks,900).every(t=>t.n>0&&t.hits<t.n));
});
test('API route integration uses server-only secret and renders original source links',async()=>{
 clearCache();let calls=[];const secret='server-only-fake-token';const ext={...demoEntity,id:'real-id',slug:'real-brand',name:'Real <Brand>',categories:[{key:'skincare',name_ko:'스킨케어'}]};
 const q={slug:'real-question',text:'<script>alert(1)</script>',status:'active',intent:'compare',gate:{published:true}};
 const fetcher=async(url,opt)=>{calls.push(url.href);assert.equal(opt.headers.Authorization,'Bearer '+secret);let data;
 if(url.pathname.endsWith('/entities/search'))data={entities:[ext]};
 else if(url.pathname.endsWith('/overview'))data={entity:ext,categories:ext.categories,questions:[{slug:q.slug}]};
 else if(url.pathname.endsWith('/questions'))data={questions:[q]};
 else data={results:[{question:q,week_start:'2026-12-27',methodology_version:'v4',responses:[{status:'ok',entities:[{id:'real-id'}]},{status:'ok',entities:[]},{status:'failed',entities:[]}]}]};
 return Response.json(data)};
 const env={GENRANK_API_KEY:secret};
 let r=await handle(request('/search?language=ko&q=Brand'),env,fetcher);assert.equal(r.status,200);assert.match(await r.text(),/Real &lt;Brand&gt;/);
 r=await handle(request('/workbench/ko/real-id/skincare'),env,fetcher);const html=await r.text();assert.equal(r.status,200);assert.match(html,/1\/2 정상 응답/);assert.match(html,/https:\/\/www.genrank.com\/ko-kr\/q\/real-question/);assert.match(html,/출처: GenRank.com/);assert.ok(!html.includes(secret));assert.ok(!html.includes('<script>alert(1)</script>'));
 const before=calls.length;await handle(request('/workbench/ko/real-id/skincare'),env,fetcher);assert.equal(calls.length,before);
});
test('429 shows quota message, no accidental fixture fallback',async()=>{clearCache();const r=await handle(request('/search?language=en&q=Brand'),{GENRANK_API_KEY:'test'},async()=>new Response('',{status:429}));assert.equal(r.status,429);assert.match(await r.text(),/사용량 한도/);});
test('dedicated brand, category and sharing metadata are present and indexable',async()=>{
 for(const url of ['/brand/en/demo-lunafield','/category/en/demo-skincare',demoPath+'/question/demo-en-0']){
  const r=await handle(request(url));assert.equal(r.status,200);const html=await r.text();
  assert.match(html,/<meta property="og:image" content="https:\/\/locale.example\/og\//);
  assert.ok(!html.includes('noindex'));assert.match(html,/<title>[^<]+<\/title>/);
 }
 const png=await handle(request('/og/question.png'));assert.equal(png.headers.get('content-type'),'image/png');assert.equal(new Uint8Array(await png.arrayBuffer())[0],137);
});
