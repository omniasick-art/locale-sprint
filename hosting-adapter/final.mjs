function credentialFailure(){
 return new Response('GenRank 연결을 확인해 주세요. API secret이 설정되지 않았거나 읽을 수 없습니다.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
async function siteFetch(request,env){
 let key;try{key=await readKey(env)}catch{return credentialFailure()}
 if(!key)return credentialFailure();
 return coreWorker.fetch(request,{GENRANK_API_KEY:key});
}
