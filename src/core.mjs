const intentInfo={best:['추천 FAQ','누구에게 적합한지, 어떤 이유로 선택할지','제품 사양·사용 대상·근거 자료',180,1.0],compare:['비교 가이드','비교 기준과 제품 간 차이 정리','비교 대상의 최신 공식 사양·표현 검증',260,1.1],choose:['선택 가이드','구매자가 확인해야 할 기준 설명','자체 제품의 공식 사양·주의사항',220,1.05],transactional:['구매 경로 안내','가격, 판매처, 배송 및 반품 정보','현지 공식 판매처·통화·유효 기간',160,1.15]};
export function planTasks(report,lang,source,isDemo=false){
 return report.questions.map((q,i)=>{
  const r=report.results[i]||{},valid=(r.responses||[]).filter(x=>x.status==='ok');
  const measured=valid.filter(x=>Array.isArray(x.entities));const n=measured.length;
  const hits=measured.filter(x=>x.entities.some(e=>String(e.id)===String(report.entity.id))).length;
  const [format,angle,proof,base,weight]=intentInfo[q.intent]||['정보 FAQ','질문에 대한 명확한 답변','공식 정보·현지 적합성',180,1];
  const gap=n?1-hits/n:null;
  const priority=gap===null?null:Math.round(100*(gap*.8+.2*weight)*Math.min(n/3,1));
  return {slug:q.slug,query:q.text,relevance:q.relevance||null,intent:q.intent||'unknown',format,angle,proof,base,priority,hits,n,week:r.week_start||null,method:r.methodology_version||null,link:isDemo?null:source(lang,'q',q.slug),unavailable:!!r.unavailable};
 }).sort((a,b)=>(b.priority??-1)-(a.priority??-1)||a.slug.localeCompare(b.slug));
}
export function allocate(tasks,budget){
 budget=Math.max(0,Math.min(10000,Math.floor(Number(budget)||0)));
 const selected=tasks.filter(t=>t.n>0&&t.hits<t.n);let rest=budget;
 return selected.map(t=>{const words=Math.min(rest,t.base);rest-=words;return {...t,words}}).filter(t=>t.words>0);
}
