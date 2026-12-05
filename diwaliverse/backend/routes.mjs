import { validateDiyaPayload, validateWishPayload } from "./validation.mjs";
const H = { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" };
const LIMIT = 2048, PAGE = 20;
function out(data,status=200,headers={}) { return new Response(JSON.stringify(data),{status,headers:{...H,...headers}}); }
function cors(req,env) { const origin=req.headers.get("Origin"), allowed=env.DIWALIVERSE_ALLOWED_ORIGIN, h={Vary:"Origin"}; if(allowed&&origin===allowed){h["Access-Control-Allow-Origin"]=allowed;h["Access-Control-Allow-Methods"]="GET, POST, OPTIONS";h["Access-Control-Allow-Headers"]="Content-Type";} return h; }
async function body(req) { if(!(req.headers.get("Content-Type")||"").toLowerCase().startsWith("application/json")) return {error:"Content-Type must be application/json",status:415}; if(Number(req.headers.get("Content-Length")||0)>LIMIT)return{error:"Request body is too large",status:413}; const raw=await req.text(); if(new TextEncoder().encode(raw).byteLength>LIMIT)return{error:"Request body is too large",status:413}; try{return{value:JSON.parse(raw)}}catch{return{error:"Request body must be valid JSON",status:400}} }
async function hash(secret,value){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const b=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(value));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}
export async function handleDiwaliRequest(req,env,store){
 const url=new URL(req.url); if(!url.pathname.startsWith("/diwali/"))return null; const ch=cors(req,env);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:ch});
 if(!["GET","POST"].includes(req.method))return out({error:"Method not allowed"},405,{...ch,Allow:"GET, POST, OPTIONS"});
 const path=url.pathname.replace(/\/$/,"");
 try{
  if(req.method==="GET"&&path==="/diwali/summary"){if(!store?.getSummary)return out({error:"Service unavailable"},503,ch);return out(await store.getSummary(),200,{...ch,"Cache-Control":"public, max-age=60, s-maxage=300"});}
  if(req.method==="GET"&&path==="/diwali/wishes"){if(!store?.listApprovedWishes)return out({error:"Service unavailable"},503,ch);const items=await store.listApprovedWishes({limit:PAGE});return out({wishes:Array.isArray(items)?items.slice(0,PAGE):[]},200,{...ch,"Cache-Control":"public, max-age=60, s-maxage=180"});}
  if(path!=="/diwali/diya"&&path!=="/diwali/wishes")return out({error:"Not found"},404,ch);
  const ip=req.headers.get("CF-Connecting-IP");if(!env.DIWALIVERSE_HASH_SECRET||!ip)return out({error:"Service unavailable"},503,{...ch,"Cache-Control":"no-store"});
  const parsed=await body(req);if(parsed.error)return out({error:parsed.error},parsed.status,{...ch,"Cache-Control":"no-store"});
  if(path==="/diwali/diya"){
   const v=validateDiyaPayload(parsed.value);if(!v.valid)return out({error:v.error},400,{...ch,"Cache-Control":"no-store"});if(!store?.atomicRecordDiya)return out({error:"Service unavailable"},503,ch);
   const [keyHash,ipHash]=await Promise.all([hash(env.DIWALIVERSE_HASH_SECRET,"key:"+v.value.idempotencyKey),hash(env.DIWALIVERSE_HASH_SECRET,"ip:"+new Date().toISOString().slice(0,10)+":"+ip)]);
   const saved=await store.atomicRecordDiya({keyHash,ipHash,state:v.value.state,dailyLimit:3});return out({success:true,duplicate:!!saved?.duplicate,total:saved?.total??null},200,{...ch,"Cache-Control":"no-store"});
  }
  const v=validateWishPayload(parsed.value);if(!v.valid)return out({error:v.error},400,{...ch,"Cache-Control":"no-store"});if(!store?.createPendingWish)return out({error:"Service unavailable"},503,ch);
  const [keyHash,ipHash]=await Promise.all([hash(env.DIWALIVERSE_HASH_SECRET,"key:"+v.value.idempotencyKey),hash(env.DIWALIVERSE_HASH_SECRET,"ip:"+new Date().toISOString().slice(0,10)+":"+ip)]);
  const saved=await store.createPendingWish({keyHash,ipHash,message:v.value.message,name:v.value.name,dailyLimit:2});return out({success:true,status:"pending",id:saved?.id??null},202,{...ch,"Cache-Control":"no-store"});
 }catch{return out({error:"Temporary service error"},503,{...ch,"Cache-Control":"no-store"});}
}
