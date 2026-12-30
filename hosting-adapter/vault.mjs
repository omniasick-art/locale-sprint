// Site runtime only. Never log or return raw key values.
const encoder=new TextEncoder(),decoder=new TextDecoder();
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const aad=encoder.encode('locale-sprint:genrank-key:v1');
const KEY_ID=1;
const validApiKey=s=>typeof s==='string'&&/^grk_[a-zA-Z0-9_-]{8,500}$/.test(s);
async function cryptoKey(secret){
 if(typeof secret!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(secret))throw Error('Encryption secret missing');
 const bytes=unb64(secret);if(bytes.length!==32)throw Error('Encryption secret invalid');
 return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
async function encryptKey(value,secret){
 if(!validApiKey(value))throw Error('Invalid key');
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await cryptoKey(secret),encoder.encode(value));
 return {iv:b64url(iv),ciphertext:b64url(ciphertext)};
}
async function decryptKey(row,secret){
 if(!row)return null;
 const value=decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(row.iv),additionalData:aad},await cryptoKey(secret),unb64(row.ciphertext)));
 if(!validApiKey(value))throw Error('Credential format invalid');
 return value;
}
async function readKey(env){
 if(validApiKey(env.GENRANK_API_KEY))return env.GENRANK_API_KEY;
 if(!env.DB||!env.GENRANK_ENCRYPTION_KEY)return null;
 const row=await env.DB.prepare('SELECT iv, ciphertext FROM site_credentials WHERE id = ?').bind(KEY_ID).first();
 return decryptKey(row,env.GENRANK_ENCRYPTION_KEY);
}
