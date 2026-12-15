const {min,max,abs}=Math;
const floor=410;
const route=[
  {id:'living',name:'Living room'},
  {id:'kitchen',name:'Kitchen',exit:'window'},
  {id:'yard',name:'Backyard'},
  {id:'bedroom',name:'Bedroom'}
];
const pointsPerRoom=10;
function roomAt(st,position){
  let i=0;
  while(i<st.portals.length&&position>=st.portals[i].position)i++;
  return {...route[i%route.length],start:i?st.portals[i-1].position:0,end:st.portals[i]?.position??Infinity};
}
const portalHalf=30;
function opening(area){
  return area.exit==='window'?{top:132,bottom:360,window:true}:{top:210,bottom:floor,window:false};
}

function chairBack(o){return {left:o.x+o.w-27,right:o.x+o.w-5,top:o.y-72,bottom:o.y}}
function makeCourse(width){
  const x=min(189,width*.234);
  return {x,y:floor,dy:0,distance:0,points:0,items:[],portals:[],speed:192,next:x+min(350,width*.55),serial:0,on:0,done:false,hit:''};
}
const profiles={
  chair:{height:[59,73],width:[103,123],clearance:[194,216]},
  table:{height:[76,96],width:[137,174],clearance:[161,194]},
  dresser:{height:[94,110],width:[109,132],clearance:[169,198]}
};
function extendCourse(st,limit,random=Math.random){
  const between=([lo,hi])=>lo+(hi-lo)*random();
  while(st.next<limit+440){
    const n=st.serial++,first=n===0;
    const area=route[Math.floor(n/pointsPerRoom)%route.length],outside=area.id==='yard';
    const kinds=['chair','chair','table','table','dresser'].filter(k=>k!==st.lastKind);
    const kind=outside?'table':first?'chair':kinds[Math.floor(random()*kinds.length)];
    const profile=profiles[kind];
    const y=floor-(outside?between([56,78]):first?62:between(profile.height));
    const w=first?112:between(profile.width);
    const lamp=outside?0:first?y-204:random()<.8?y-between(profile.clearance):0;
    const milestone=(n+1)%pointsPerRoom===0;
    st.items.push({x:st.next,y,w,kind,lamp,id:n,room:area.id,milestone,counted:false});
    st.lastKind=kind;
    if(milestone){
      const runway=w+157;
      st.portals.push({position:st.distance+st.next-st.x+runway,exit:area.exit});
      st.next+=runway+165;
    }else{
      const pace=min(302,192+4*n);
      st.next+=w+pace*between(outside?[.52,.8]:[.68,1.24])+38;
    }
  }
}
function jump(st){
  st.dy=st.on<0?-450:-480;st.on=-1;
}
function advanceCourse(st,dt,width,random=Math.random){
  st.speed=min(302,192+st.points*4);
  const delta=st.speed*dt;
  const previousDistance=st.distance;
  st.distance+=delta;st.next-=delta;
  const before=st.y;
  st.dy+=1160*dt;
  st.y+=st.dy*dt;
  if(st.y<54){st.y=54;st.dy=max(st.dy,0)}
  const boundary=st.portals.find(p=>p.position>=previousDistance-portalHalf-18);
  if(boundary&&st.distance+portalHalf+18>=boundary.position){
    const gate=opening(boundary);
    if(min(before,st.y)-44<gate.top||max(before,st.y)>gate.bottom+3){
      st.done=true;st.hit=gate.window?'Window frame':'Door frame';return;
    }
  }
  let surface=floor,platform=0;
  const left=st.x-18,right=st.x+18;
  for(const o of st.items){
    o.x-=delta;
    if(o.kind==='chair'){
      const back=chairBack(o);
      // Use the visible back, not the full seat, as a solid obstacle.
      if(right>back.left+3&&left<back.right-2&&max(before,st.y)>back.top+4&&min(before,st.y)-44<back.bottom){
        st.done=true;st.hit='Chair back';break;
      }
    }
    if(o.lamp){
      const mid=o.x+.61*o.w;
      const depth=o.lamp-(st.y-44);
      const radius=depth<=0?0:depth<10?11:depth<=33?40:depth<50?31:8;
      if(depth>0&&abs(st.x-mid)<radius+17){st.done=true;st.hit='Lamp';break}
    }
    if(right>o.x+3&&left<o.x+o.w-3){
      if(before<=o.y+6&&st.y>=o.y&&st.dy>=0){surface=o.y;platform=o.id+1}
      else if(st.y>o.y+6){st.done=true;st.hit='Furniture';break}
    }
    if(!o.milestone&&!o.counted&&left>o.x+o.w){
      o.counted=true;st.points++;
    }
  }
  if(!st.done&&boundary&&previousDistance<boundary.position&&st.distance>=boundary.position)st.points++;
  st.on=-1;
  if(st.y>=surface&&!st.done){st.y=surface;st.dy=0;st.on=platform}
  while(st.items.length&&st.items[0].x+st.items[0].w<-60)st.items.shift();
  if(!st.done)extendCourse(st,width,random);
}

const VERSION=1, RANKED_TICKS=21600, RANKED_WIDTH=500, LOOKAHEAD=1450, DT=1/120;
function makeRanked(seed){
 let n=seed>>>0;
 const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const runner=makeCourse(RANKED_WIDTH);
 extendCourse(runner,LOOKAHEAD,random);
 return {runner,random,tick:0,last:-100,hops:[]};
}
function rankedHop(run){
 if(run.runner.done||run.last===run.tick||(run.runner.on<0&&run.tick-run.last<8))return false;
 run.last=run.tick;run.hops.push(run.tick);jump(run.runner);return true;
}
function rankedStep(run){
 if(run.runner.done)return;
 advanceCourse(run.runner,DT,LOOKAHEAD,run.random);
 if(++run.tick>=RANKED_TICKS){run.runner.done=true;run.runner.hit='Time limit';}
}
function replay(seed,ticks,hops){
 if(!Number.isInteger(ticks)||ticks<1||ticks>RANKED_TICKS||!Array.isArray(hops)||hops.length>3000||hops[0]!==0)return null;
 for(let i=0;i<hops.length;i++)if(!Number.isInteger(hops[i])||hops[i]<0||hops[i]>=ticks||(i&&hops[i]<=hops[i-1]))return null;
 const run=makeRanked(seed);let i=0;
 while(run.tick<ticks&&!run.runner.done){if(hops[i]===run.tick){if(!rankedHop(run))return null;i++;}rankedStep(run);}
 return run.tick===ticks&&run.runner.done&&i===hops.length?run.runner.points:null;
}
export {floor,portalHalf,roomAt,opening,chairBack,makeCourse,extendCourse,jump,advanceCourse,VERSION,RANKED_TICKS,makeRanked,rankedHop,rankedStep,replay};
