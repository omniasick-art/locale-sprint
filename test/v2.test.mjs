import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseQuestions,getReport,api,clearCache,source} from '../src/api.mjs';
import {planTasks} from '../src/core.mjs';
const category={key:'products-electronics-tvs',name_en:'TVs & Displays'};
const entity={id:'sample-s90f',slug:'sample-s90f',name:'Samsung S90F',categories:[category]};
const q=(slug,text,intent='best',extra={})=>({slug,text,intent,status:'active',gate:{published:true},...extra});
const questions=[
 q('monitor','Which monitors are best for professional creative work?','compare'),
 q('monitor-brand','Which Samsung monitors are best for professional creative work?','compare'),
 q('oled-tvs','What are the best OLED TVs?'),
 q('tv-picture','What are the best TVs for picture quality?'),
 q('tv65','What are the best 65-inch TVs?'),
 q('budget','What are the best budget TVs with great performance?'),
 q('bedroom','What are the best small TVs for bedrooms?'),
 q('model','Is S90F worth buying?','transactional'),
 q('direct','Which options are suitable for streaming?','choose'),
 q('retired','What are the best old TVs?','best',{status:'retired'}),
];
const overview={entity,categories:[category],questions:[{slug:'direct'}]};
test('public sample S90F: generic monitor questions omitted, direct model and observed association retained',()=>{
 const report=chooseQuestions(questions,overview,entity,category,'en');
 const slugs=report.questions.map(x=>x.slug);
 assert.ok(!slugs.includes('monitor'));assert.ok(!slugs.includes('monitor-brand'));assert.ok(!slugs.includes('retired'));
 assert.ok(slugs.includes('oled-tvs'));assert.ok(slugs.includes('model'));assert.ok(slugs.includes('direct'));
 assert.equal(report.questions.find(x=>x.slug==='direct').relevance,'observed');
 assert.equal(report.filteredCount,2);assert.ok(report.questions.length<=6);
});
test('Japanese and Korean localized category match; unclear questions never ranked',()=>{
 const ko={key:'products-home-coffee',name_ko:'커피 머신'},ja={key:'products-home-coffee',name_ja:'コーヒーマシン'};
 const koQ=[q('coffee','추천할 커피 머신은 무엇인가요?'),q('desk','좋은 노트북은 무엇인가요?')];
 const jaQ=[q('coffee','おすすめのコーヒーマシンは？'),q('desk','おすすめのノートパソコンは？')];
 assert.deepEqual(chooseQuestions(koQ,{},entity,ko,'ko').questions.map(x=>x.slug),['coffee']);
 assert.deepEqual(chooseQuestions(jaQ,{},entity,ja,'ja').questions.map(x=>x.slug),['coffee']);
 assert.deepEqual(chooseQuestions([q('unknown','What are the best monitors?')],{},entity,category,'en').questions,[]);
});
const env={GENRANK_API_KEY:'fake-test-key'};
function fakeFetcher({status=200,missing=true}={}){
 const calls=[];const fn=async(url)=>{
  const path=url.pathname;calls.push(url.href);
  if(path.endsWith('/overview'))return Response.json(overview);
  if(path.endsWith('/questions'))return Response.json({questions});
  if(path.endsWith('/questions/results')){
   if(status!==200)return new Response('',{status,headers:{'Retry-After':'30'}});
   const slugs=url.searchParams.get('slugs').split(',');
   assert.deepEqual(slugs,[...slugs].sort());assert.ok(slugs.length<=6);
   return Response.json({results:slugs.filter(s=>!missing||s!=='oled-tvs').reverse().map(slug=>({question:{slug},week_start:'2026-11-29',methodology_version:'fixture',responses:[{status:'ok',entities:[{id:'sample-s90f'}],response_text:'DO NOT RETAIN RAW AI TEXT'},{status:'ok',entities:[]}]}))});
  }
  throw Error('Unexpected '+path);
 };
 return {fn,calls};
}
test('one official bulk call, order-independent result mapping, partial missing is unknown not zero',async()=>{
 clearCache();const {fn,calls}=fakeFetcher();
 const report=await getReport(env,'en',entity.id,category.key,fn);
 assert.equal(calls.length,3);assert.ok(calls[2].includes('/questions/results?'));
 assert.equal(report.questions.length,report.results.length);
 for(let i=0;i<report.questions.length;i++)assert.equal(report.questions[i].slug,report.results[i].question.slug);
 const tasks=planTasks(report,'en',source);
 const oled=tasks.find(t=>t.slug==='oled-tvs');assert.equal(oled.n,0);assert.equal(oled.priority,null);assert.equal(oled.unavailable,true);
 assert.ok(!JSON.stringify(report.results).includes('DO NOT RETAIN RAW AI TEXT'));
 await getReport(env,'en',entity.id,category.key,fn);assert.equal(calls.length,3);
});
test('429 bulk quota is surfaced with no individual calls; per-isolate cooldown avoids immediate upstream retry',async()=>{
 clearCache();const {fn,calls}=fakeFetcher({status:429});
 await assert.rejects(getReport(env,'en',entity.id,category.key,fn),err=>err.status===429);
 assert.equal(calls.length,3);
 await assert.rejects(getReport(env,'en',entity.id,category.key,fn),err=>err.status===429);
 assert.equal(calls.length,3);
});
test('503 bulk failure does not fan out or treat fixture as live',async()=>{
 clearCache();const {fn,calls}=fakeFetcher({status:503});
 await assert.rejects(getReport(env,'en',entity.id,category.key,fn),err=>err.status===503);assert.equal(calls.length,3);
});
test('bounded in-memory cache evicts old entries and coalesces same concurrent request',async()=>{
 clearCache();let calls=0;const fetcher=async()=>{calls++;return Response.json({result:'x'.repeat(120000)})};
 for(let i=0;i<40;i++)await api(env,'/entities/search',{language:'en',q:'brand'+i},fetcher);
 assert.equal(calls,40);await api(env,'/entities/search',{language:'en',q:'brand0'},fetcher);assert.equal(calls,41);
 const p=await Promise.all(Array.from({length:5},()=>api(env,'/entities/search',{language:'en',q:'coalesced'},fetcher)));
 assert.equal(p.length,5);assert.equal(calls,42);
});
