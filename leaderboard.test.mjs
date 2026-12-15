import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {makeRanked,rankedHop,rankedStep,replay} from './floppy-engine.mjs';
import worker from './leaderboard/worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./leaderboard/schema.sql',import.meta.url),'utf8'));
const env={GAME_ORIGIN:'https://jlmcm.github.io',TICKET_SECRET:'local-test-only-value-with-at-least-32-characters',DB:{prepare(q){const s=db.prepare(q);return{bind(...p){return{
 first:async()=>s.get(...p),all:async()=>({results:s.all(...p)}),run:async()=>({meta:s.run(...p)})
};}};}}};
const url='https://test.invalid';
const request=(path,method='GET',data,origin=env.GAME_ORIGIN)=>worker.fetch(new Request(url+path,{method,headers:{Origin:origin,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),env);
assert.equal((await request('/leaderboard','GET',null,'https://elsewhere.invalid')).status,403);
assert.deepEqual((await (await request('/leaderboard')).json()).scores,[]);
assert.equal((await request('/scores','OPTIONS')).status,204);
const issued=await (await request('/runs','POST')).json();
let played;
for(let j=145;j<=240&&!played;j+=3)for(let k=8;k<99;k+=4){
 const r=makeRanked(issued.seed);rankedHop(r);
 while(!r.runner.done&&r.tick<1150){
  if(r.tick===j||r.tick===j+k||r.tick===j+k+42)rankedHop(r);
  rankedStep(r);
 }
 if(r.runner.done&&r.runner.points>0){played=r;break;}
}
assert(played?.runner.done&&played.runner.points>0,'Obtain a complete, positive-score run');
assert.equal(replay(issued.seed,played.tick,played.hops),played.runner.points);
assert.equal(replay(issued.seed,played.tick,[0,0]),null);
assert.equal(replay(issued.seed,played.tick-1,played.hops),null);
const before=Date.now;
Date.now=()=>before()+20000;
const data={ticket:issued.ticket,ticks:played.tick,hops:played.hops,nickname:'Poods',score:999};
const [head,sig]=issued.ticket.split('.');
assert.equal((await request('/scores','POST',{...data,ticket:head+'.'+(sig[0]==='A'?'B':'A')+sig.slice(1)})).status,422);
assert.equal((await request('/scores','POST',{...data,nickname:'<Poods>'})).status,400);
const post=await request('/scores','POST',data);
assert.equal(post.status,201);assert.equal((await post.json()).score,played.runner.points);
assert.equal((await request('/scores','POST',data)).status,409);
assert.deepEqual((await (await request('/leaderboard')).json()).scores,[{nickname:'Poods',score:played.runner.points}]);
Date.now=before;
console.log('Seeded replay, public read, opt-in submission, signed run validation, duplicate protection, and SQLite schema passed.');
