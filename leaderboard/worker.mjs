import {VERSION,replay} from '../floppy-engine.mjs';
const encoder=new TextEncoder(), decoder=new TextDecoder();
const tokenLife=30*60*1000, bodyLimit=24000;
const base64=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const unbase64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
function json(data,origin,status=200){
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,Vary:'Origin','X-Content-Type-Options':'nosniff'}});
}
const cryptoKey=secret=>crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
async function issue(env,now){
 const nonce=base64(crypto.getRandomValues(new Uint8Array(16)));
 const seed=crypto.getRandomValues(new Uint32Array(1))[0];
 const data=base64(encoder.encode(JSON.stringify({nonce,seed,issued:now,v:VERSION})));
 const sig=base64(new Uint8Array(await crypto.subtle.sign('HMAC',await cryptoKey(env.TICKET_SECRET),encoder.encode(data))));
 return {ticket:data+'.'+sig,seed,version:VERSION};
}
async function verify(env,ticket,now){
 if(typeof ticket!=='string'||ticket.length>400||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(ticket))return null;
 try{
  const [data,sig]=ticket.split('.');
  if(!await crypto.subtle.verify('HMAC',await cryptoKey(env.TICKET_SECRET),unbase64(sig),encoder.encode(data)))return null;
  const x=JSON.parse(decoder.decode(unbase64(data)));
  return x.v===VERSION&&now>=x.issued&&now-x.issued<=tokenLife?x:null;
 }catch{return null;}
}
async function readSmall(request){
 if(Number(request.headers.get('Content-Length'))>bodyLimit||!request.body)throw Error('Body size');
 const reader=request.body.getReader();let size=0,raw='';
 try{const d=new TextDecoder();for(;;){const {value,done}=await reader.read();if(done)break;
  size+=value.length;if(size>bodyLimit){await reader.cancel();throw Error('Body size');}
  raw+=d.decode(value,{stream:true});
 }return JSON.parse(raw+d.decode());}finally{reader.releaseLock();}
}
export default {async fetch(request,env){
 const allowed=env.GAME_ORIGIN||'https://jlmcm.github.io', origin=request.headers.get('Origin');
 const route=new URL(request.url).pathname, method=request.method;
 if(origin&&origin!==allowed)return new Response('Forbidden',{status:403});
 const reply=(data,status)=>json(data,allowed,status);
 if(method==='OPTIONS'&&(route==='/runs'||route==='/scores'||route==='/leaderboard'))return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'300',Vary:'Origin'}});
 try{
  if(route==='/leaderboard'&&method==='GET'){
   const rows=await env.DB.prepare('SELECT nickname, score FROM scores WHERE rules = ? ORDER BY score DESC, created_at, nonce LIMIT 10').bind(VERSION).all();
   return reply({version:VERSION,scores:rows.results});
  }
  if(method!=='POST'||!['/runs','/scores'].includes(route))return reply({error:'Not found'},404);
  if(typeof env.TICKET_SECRET!=='string'||env.TICKET_SECRET.length<32)return reply({error:'Ranked games are unavailable'},503);
  const now=Date.now();
  if(route==='/runs')return reply(await issue(env,now));
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Expected JSON'},415);
  let body;try{body=await readSmall(request);}catch{return reply({error:'Invalid submission'},400);}
  if(!body||typeof body.nickname!=='string'||!Number.isInteger(body.ticks))return reply({error:'Invalid submission'},400);
  const nickname=body.nickname.trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,15}$/.test(nickname))return reply({error:'Use 2–16 letters, numbers, spaces, hyphens or underscores'},400);
  const run=await verify(env,body.ticket,now);
  if(!run||body.ticks*1000/120>now-run.issued+1000)return reply({error:'Ranked run has expired or is invalid'},422);
  if(await env.DB.prepare('SELECT 1 AS used FROM scores WHERE nonce = ?').bind(run.nonce).first())return reply({error:'This run has already been posted'},409);
  const score=replay(run.seed,body.ticks,body.hops);
  if(!Number.isInteger(score)||score<1)return reply({error:'Could not verify a completed run with at least one point'},422);
  const result=await env.DB.prepare('INSERT INTO scores(nonce,rules,nickname,score,created_at) VALUES(?,?,?,?,?) ON CONFLICT(nonce) DO NOTHING').bind(run.nonce,VERSION,nickname,score,now).run();
  return result.meta.changes===1?reply({score},201):reply({error:'This run has already been posted'},409);
 }catch{return reply({error:'Leaderboard temporarily unavailable'},503);}
}};
