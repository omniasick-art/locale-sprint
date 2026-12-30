const API='https://www.genrank.com/api/v2';
const marketCodes={ko:'ko-kr',en:'en-us',ja:'ja-jp'};
export const source=(lang,type,slug)=>'https://www.genrank.com/'+marketCodes[lang]+'/'+type+'/'+encodeURIComponent(slug);
const cache=new Map(),inflight=new Map();
const TTL=6*60*60*1000,MAX_ENTRIES=400,MAX_BYTES=4*1024*1024,MAX_ITEM=128*1024,MAX_INFLIGHT=24;
let totalBytes=0,blockedUntil=0;
export function clearCache(){cache.clear();inflight.clear();totalBytes=0;blockedUntil=0}
export class UpstreamError extends Error{constructor(message,status=503){super(message);this.status=status}}
function validToken(v){return typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,140}$/.test(v)}
function drop(key){const item=cache.get(key);if(item){cache.delete(key);totalBytes-=item.size}}
function retain(key,value,exp){const size=new TextEncoder().encode(JSON.stringify(value)).length;if(size>MAX_ITEM)return false;drop(key);while(cache.size>=MAX_ENTRIES||totalBytes+size>MAX_BYTES)drop(cache.keys().next().value);cache.set(key,{exp,value,size});totalBytes+=size;return true}
function shrink(path,value){
 // Bulk responses may include full AI generated answers; keep only what this service measures.
 if(path==='/questions/results'){
  if(!Array.isArray(value?.results))throw new UpstreamError('질문 결과 형식을 확인할 수 없습니다.');
  return {results:value.results.map(r=>({
   question:{slug:r.question?.slug},week_start:r.week_start,methodology_version:r.methodology_version,
   responses:Array.isArray(r.responses)?r.responses.map(x=>({status:x.status,
     entities:Array.isArray(x.entities)?x.entities.filter(e=>validToken(e.id)).map(e=>({id:e.id})):null})):[],
  }))};
 }
 return value;
}
export async function api(env,path,params={},fetcher=fetch){
 if(!env.GENRANK_API_KEY)throw new UpstreamError('API 연결 전입니다.',503);
 const url=new URL(API+path);for(const [k,v] of Object.entries(params).sort(([a],[b])=>a.localeCompare(b)))url.searchParams.set(k,v);
 const key=url.href,now=Date.now(),cached=cache.get(key);
 if(cached&&cached.exp>now){cache.delete(key);cache.set(key,cached);return cached.value}
 if(cached)drop(key);
 if(inflight.has(key))return inflight.get(key);
 if(inflight.size>=MAX_INFLIGHT)throw new UpstreamError('요청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.');
 const task=(async()=>{
 const persistent=typeof caches!=='undefined'&&caches.default&&env.CACHE_BASE?caches.default:null;
 const cacheKey=persistent?new Request(env.CACHE_BASE+'/__genrank-cache-v2/'+encodeURIComponent(url.href)):null;
 if(persistent){try{const entry=await persistent.match(cacheKey);if(entry){const item=await entry.json();if(Number.isFinite(item.exp)&&item.exp>Date.now()&&item.exp<=Date.now()+TTL&&item.value!==undefined){retain(key,item.value,item.exp);return item.value}}}catch{}}
 if(blockedUntil>Date.now())throw new UpstreamError('API 사용량 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',429);
 let response;try{response=await fetcher(url,{headers:{Authorization:'Bearer '+env.GENRANK_API_KEY,Accept:'application/json'},signal:AbortSignal.timeout(12000)});}catch{throw new UpstreamError('GenRank 연결이 지연되었습니다. 잠시 후 다시 시도해 주세요.')}
 if(!response.ok){
  if(response.status===429){
   const header=response.headers.get('Retry-After');const parsed=header&&/^\d+$/.test(header)?Number(header)*1000:header?Date.parse(header)-Date.now():60000;
   blockedUntil=Date.now()+Math.min(300000,Math.max(30000,Number.isFinite(parsed)?parsed:60000));
  }
  throw new UpstreamError(response.status===429?'API 사용량 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.':response.status===401||response.status===403?'API 인증을 확인해야 합니다.':'GenRank 데이터를 불러오지 못했습니다.',response.status===429?429:503)
 }
 let value;try{value=await response.json()}catch{throw new UpstreamError('데이터 형식 오류입니다.')}
 value=shrink(path,value);
 const exp=Date.now()+TTL,stored=retain(key,value,exp);
 if(persistent&&stored){try{await persistent.put(cacheKey,new Response(JSON.stringify({exp,value}),{headers:{'content-type':'application/json','cache-control':'public, max-age=21600'}}))}catch{}}
 return value;})();
 inflight.set(key,task);try{return await task}finally{inflight.delete(key)}
}
const stop=new Set(['and','or','the','best','what','which','where','how','for','with','from','of','to','in','on','a','an','is','are','my','your','products','product','electronics','gadgets','software','services','service','brands','brand','apps','app','devices','device','general','categories','category','tools','tool','기타','카테고리','제품','상품','서비스','브랜드','추천','최고','어떤','무엇','관련','일반','분야','앱','その他','製品','商品','サービス','ブランド','おすすめ','アプリ','カテゴリー','ジャンル']);
function normWord(s){let t=s.normalize('NFKC').toLowerCase();if(/^[a-z]{4,}s$/.test(t)&&!t.endsWith('ss'))t=t.slice(0,-1);return t==='tvs'?'tv':t}
function tokens(s,lang){
 const normalized=String(s||'').normalize('NFKC').toLowerCase();
 let words=[];try{words=[...new Intl.Segmenter(lang,{granularity:'word'}).segment(normalized)].filter(x=>x.isWordLike).map(x=>x.segment)}catch{words=normalized.match(/[\p{L}\p{N}]+/gu)||[]}
 return [...new Set(words.map(normWord).filter(t=>t.length>=2&&!stop.has(t)&&!/^\d+$/.test(t)))];
}
function overlap(q,terms,lang){const qt=new Set(tokens(q,lang)),text=String(q).normalize('NFKC').toLowerCase();return terms.filter(t=>qt.has(t)||(/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)&&text.includes(t))).length}
export function chooseQuestions(candidates,overview,entity,category,lang){
 const linked=new Set((overview.questions||[]).filter(q=>validToken(q.slug)).map(q=>q.slug));
 const label=category['name_'+lang]||category.name_en||category.name_ko||'';
 // Localized category name is the strongest fallback. Key tokens supplement aliases (e.g., phones).
 const catTerms=[...new Set([...tokens(label,lang),...tokens(category.key.split('-').at(-1),lang)])];
 const entityTerms=[...new Set([entity.name,...(Array.isArray(entity.aliases)?entity.aliases:[])].flatMap(x=>tokens(typeof x==='string'?x:'',lang)))];
 const eligible=(candidates||[]).filter(q=>validToken(q.slug)&&typeof q.text==='string'&&q.status!=='inactive'&&q.status!=='retired'&&q.gate?.published!==false);
 const unique=new Map();
 for(const q of eligible){
  const explicit=Boolean(entity.name)&&String(q.text).normalize('NFKC').toLowerCase().includes(String(entity.name||'').normalize('NFKC').toLowerCase());
  const distinctive=entityTerms.filter(t=>/\d/.test(t));
  const a=entityTerms.length<=1?overlap(q.text,entityTerms,lang):explicit||overlap(q.text,distinctive,lang)?1:0;
  const b=overlap(q.text,catTerms,lang),known=linked.has(q.slug);
  // A prior measured inclusion establishes association; otherwise require explicit lexical match.
  // No inference from missing overview records; do not silently promote unmatched questions.
  if(!known&&!a&&!b)continue;
  const relevance=known?'observed':a?'entity':'category';
  const score=(known?100:0)+(a?20:0)+Math.min(b,4);
  if(!unique.has(q.slug))unique.set(q.slug,{...q,relevance,score});
 }
 const safe=[...unique.values()].sort((a,b)=>b.score-a.score||a.slug.localeCompare(b.slug));
 const balanced=[];
 for(const intent of ['best','compare','choose','transactional']){const choice=safe.find(q=>q.intent===intent);if(choice)balanced.push(choice)}
 for(const q of safe){if(balanced.length>=6)break;if(!balanced.some(x=>x.slug===q.slug))balanced.push(q)}
 return {questions:balanced,filteredCount:Math.max(0,new Set(eligible.map(q=>q.slug)).size-safe.length)};
}
export async function searchEntities(env,lang,q,fetcher){const result=await api(env,'/entities/search',{language:lang,q:q.trim()},fetcher);return (result.entities||[]).filter(x=>validToken(x.id)&&validToken(x.slug)).slice(0,10);}
export async function getReport(env,lang,id,categoryKey,fetcher){
 if(!validToken(id)||!validToken(categoryKey))throw new UpstreamError('잘못된 브랜드 또는 분야입니다.',400);
 const overview=await api(env,'/entities/'+encodeURIComponent(id)+'/overview',{language:lang},fetcher);
 const entity=overview.entity;if(!entity||!validToken(entity.slug))throw new UpstreamError('브랜드 정보를 찾을 수 없습니다.',404);
 const category=[...(overview.categories||[]),...(entity.categories||[])].find(c=>c.key===categoryKey);
 if(!category)throw new UpstreamError('선택한 브랜드에 등록된 분야가 아닙니다.',400);
 const data=await api(env,'/categories/'+encodeURIComponent(categoryKey)+'/questions',{language:lang,limit:'30'},fetcher);
 const {questions,filteredCount}=chooseQuestions(data.questions,overview,entity,category,lang);
 if(!questions.length)return {entity,category,questions,results:[],filteredCount};
 // Verified official bulk endpoint: maximum six selected questions, deterministic slug list.
 const slugs=questions.map(q=>q.slug).sort().join(',');
 // 429/503 and malformed bulk result surface as errors; never fan out to individual requests.
 const bulk=await api(env,'/questions/results',{language:lang,slugs},fetcher);
 const bySlug=new Map(bulk.results.filter(r=>validToken(r.question.slug)).map(r=>[r.question.slug,r]));
 const results=questions.map(q=>bySlug.get(q.slug)||{question:q,responses:[],unavailable:true});
 return {entity,category,questions,results,filteredCount};
}
