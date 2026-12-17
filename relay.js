// BaljuRelay — a deterministic controller for the battle.training Armor puzzle.
// No modules, external data, player identities or network access. Inputs are game tiles and scores.
(() => {
  'use strict'
  const Q = 65536, TAU = Math.PI * 2
  const sq = x => x*x
  const dist = (a,b) => Math.sqrt(sq(a.x-b.x)+sq(a.y-b.y))/Q
  const angle = (dx,dy) => Math.round(Math.atan2(dy,dx)*4096/TAU)
  const turn = (a,b) => ((b-a+6144)&4095)-2048
  const bound = n => Math.max(-Q, Math.min(Q, Math.round(n)))
  let map,rules,width,height,n,cost,goals,paths,near,center,far,other,players,marks,side
  const tile = (x,y) => (x/Q|0)+(y/Q|0)*width
  function around(p,i){
    return i===0?p-width:i===1?p+1:i===2?p+width:p-1
  }
  function buildGrid(){
    n=width*height
    cost=new Uint8Array(n)
    for(let p=0;p<n;p++){
      const speed=rules.terrainSpeed[map.terrain[p]]
      if(speed>0)cost[p]=Math.round(8*Q/speed)
    }
  }
  // Multi-source bucket queue. A capture is a disk, not a single square.
  // Project each border one step inward for tolerance to sub-tile position.
  function field(goal){
    const prices=new Int32Array(n).fill(999999)
    const bins=Array.from({length:64},()=>[])
    const r=Math.floor(goal.radius/Q)
    let live=0,at=0
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const p=tile(goal.x+i*Q,goal.y+j*Q)
      if(cost[p]&&i*i+j*j<=sq(r-2)){
        prices[p]=0;bins[0].push(p);live++
      }
    }
    if(!live){
      const p=tile(goal.x,goal.y)
      prices[p]=0;bins[0].push(p);live++
    }
    while(live){
      const bucket=bins[at&63]
      if(!bucket.length){at++;continue}
      const p=bucket.pop()
      live--
      if(prices[p]!==at)continue
      const x=p%width
      for(let k=0;k<4;k++){
        if((!x&&k===3)||(x===width-1&&k===1))continue
        const v=around(p,k)
        if(!cost[v])continue
        const step=cost[v]+Math.min(13,Math.max(0,(map.heights[p]-map.heights[v])>>1))
        const z=at+step
        if(z<prices[v]){
          prices[v]=z
          bins[z&63].push(v);live++
        }
      }
    }
    return prices
  }
  function segment(a,b){
    const dx=b.x-a.x,dy=b.y-a.y
    const steps=1+Math.floor(4*Math.max(Math.abs(dx),Math.abs(dy))/Q)
    let at=tile(a.x,a.y)
    for(let i=1;i<=steps;i++){
      const p=tile(a.x+dx*i/steps,a.y+dy*i/steps)
      if(p===at)continue
      if(!cost[p])return false
      if(Math.abs(p-at)>1&&Math.abs(p-at)!==width){
        const horiz=p%width-at%width
        if(!cost[at+horiz]||!cost[p-horiz])return false
      }
      at=p
    }
    return true
  }
  function guide(u,g){
    const d=paths[g],cp=goals[g]
    if(dist(u,cp)<9&&segment(u,cp))return cp
    let p=tile(u.x,u.y)
    const stack=[]
    for(let i=0;i<10;i++){
      let choice=p,low=d[p]
      for(let k=0;k<4;k++){
        const c=around(p,k)
        if(d[c]<low&&Math.abs(c%width-p%width)<2&&cost[c]){
          choice=c;low=d[c]
        }
      }
      if(choice===p)break
      p=choice
      stack.push({x:((p%width)+.5)*Q,y:((p/width|0)+.5)*Q})
    }
    while(stack.length>1){
      const t=stack.pop()
      if(segment(u,t))return t
    }
    return stack[0]||cp
  }
  function setup(h){
    rules=h.rules;map=h.map;side=h.side
    width=map.width;height=map.height
    buildGrid()
    goals=h.objectives
    paths=goals.map(field)
    players=Object.create(null)
    const spawn=map.spawns[side],home=spawn[0]+spawn[1]*width
    const indexes=goals.map((_,i)=>i)
    indexes.sort((i,j)=>paths[i][home]-paths[j][home])
    center=indexes.reduce((a,b)=>goals[a].weight>=goals[b].weight?a:b)
    const wings=indexes.filter(i=>i!==center)
    near=wings[0]??center
    far=wings[1]??center
    other=map.spawns[1-side]
    marks=0
    let used=0
    for(const u of h.units){
      let goal=center
      if(u.kind==='apc'||u.kind==='scout'){
        if(!used)goal=near
        used++
      }
      players[u.id]={goal,home:goal,failed:0,spin:0,aim:null,old:-1}
    }
  }
  // A runner holds the near bonus while the rest claim the heavier central zone.
  // A reserve goes for the remaining circle only if the middle is already strong.
  function assign(o,living){
    const now=o.objectives
    const count=i=>living.reduce((n,u)=>n+(dist(u,now[i])<now[i].radius/Q?1:0),0)
    const needed=now[center].owner!==side
    const runner=living.find(u=>players[u.id].home===near)
    const mobile=living.filter(u=>u!==runner)
    const take=mobile.find(u=>u.kind==='apc'&&players[u.id].goal===far)
    for(const u of living){
      const p=players[u.id]
      p.goal=u===runner&&living.length>1?near:center
      if(u===runner&&living.length===1&&now[near].owner===side&&
         now[center].weight<=2*now[near].weight&&o.score[side]>o.score[1-side])p.goal=near
      if(take===u&&now[far].owner===side&&mobile.length>1)p.goal=far
    }
    if(!needed&&far!==center&&mobile.length>=2&&count(center)>1&&o.tick>620){
      const mover=take||mobile.find(u=>u.kind==='apc')
      if(mover)players[mover.id].goal=far
    }
  }
  function approach(u,p,o,live){
    const target=goals[p.goal],radius=target.radius/Q
    let d=dist(u,target),way=target
    const spec=rules.units[u.kind]
    p.failed=u.blocked?p.failed+1:Math.max(0,p.failed-1)
    if(p.failed>=5){p.spin=17+(u.id%3)*5;p.failed=0;p.aim=null}
    if(d<radius-1.06&&o.tick>55){
      for(const a of o.incoming||[]){
        if(dist(u,a)<3.5&&a.ticks>4){
          const choice={x:2*target.x-a.x,y:2*target.y-a.y}
          if(segment(u,choice)){way=choice;d=8;break}
        }
      }
      if(way===target)return [0,0]
    }
    if(way===target){
      if(!p.aim||o.tick-p.old>10||p.was!==p.goal||dist(u,p.aim)<1||u.blocked){
        p.aim=guide(u,p.goal);p.old=o.tick;p.was=p.goal
      }
      way=p.aim
    }
    let dx=(way.x-u.x)/Q,dy=(way.y-u.y)/Q
    for(const f of live){
      if(f===u)continue
      const x=(u.x-f.x)/Q,y=(u.y-f.y)/Q,r=x*x+y*y
      if(r>0&&r<6.25&&dx*x+dy*y<0){
        const repulse=(2.5-Math.sqrt(r))*.94
        dx+=repulse*x;dy+=repulse*y
      }
    }
    const delta=turn(u.heading,angle(dx,dy))
    const steer=bound(Q*delta/spec.turnRate)
    if(p.spin>0){
      p.spin--
      return [-33000,(u.id%2?1:-1)*Q]
    }
    const reverse=Math.abs(delta)>1490
    const rem=reverse?turn(u.heading+2048,angle(dx,dy)):delta
    const t=Math.abs(rem)
    let accel=t>590?0:t>295?.36:t>150?.74:1
    if(d<radius+1.4)accel*=.6
    return [bound((reverse?-.76:1)*Q*accel),reverse?bound(rem*Q/spec.turnRate):steer]
  }
  function safe(u,a,us){
    const x=a[0]-u.x,y=a[1]-u.y,l=x*x+y*y
    if(!l)return false
    for(const ally of us){
      if(u.id===ally.id)continue
      const dx=ally.x-u.x,dy=ally.y-u.y,w=(dx*x+dy*y)/l
      if(w>0&&w<1.028&&sq(dx-x*w)+sq(dy-y*w)<sq(rules.units[ally.kind].radius+Q*.44))return false
    }
    return true
  }
  function play(u,p,o,live){
    const order={id:u.id},spec=rules.units[u.kind],gun=spec.gun
    if(o.canMove){
      const [t,s]=approach(u,p,o,live)
      order.throttle=t;order.steer=s
    }
    let best=null,value=-1e4
    for(const c of o.contacts){
      if(c.kind==='drone'&&!gun.antiAir)continue
      const range=dist(c,u),weight=Math.max(0,1-c.hpFrac/Q)
      let v=45-1.21*range+weight*16+(c.kind==='mbt'?7:c.kind==='artillery'?5:0)
      if(c.seenBy?.includes(u.id))v+=13
      if(range*Q<=gun.maxRange)v+=20
      if(dist(goals[p.goal],c)<goals[p.goal].radius/Q)v+=6
      if(v>value){best=c;value=v}
    }
    if(best&&gun.shellSpeed){
      const flight=Math.min(18,dist(u,best)*Q/gun.shellSpeed)
      const a=best.heading*TAU/4096,drift=best.speed*flight*.9
      const aim=[Math.max(0,Math.min(width*Q-1,Math.round(best.x+drift*Math.cos(a)))),Math.max(0,Math.min(height*Q-1,Math.round(best.y+drift*Math.sin(a))))]
      order.aimAt=aim
      const d=Math.hypot(aim[0]-u.x,aim[1]-u.y)
      const gap=Math.abs(turn(u.turret,angle(aim[0]-u.x,aim[1]-u.y)))
      if(o.canMove&&u.reload===0&&u.ammo!==0&&d<=gun.maxRange&&gap<=spec.turretRate*.70&&safe(u,aim,live)){
        order.fire=aim
      }
    }else{
      const g=goals[p.goal]
      order.aimAt=dist(u,g)<8?[(other[0]+.5)*Q,(other[1]+.5)*Q]:[g.x,g.y]
    }
    return order
  }
  function tick(o){
    const live=o.units.filter(u=>u.alive)
    if(marks!==live.length||o.tick%23===0){marks=live.length;assign(o,live)}
    const result={units:live.map(u=>play(u,players[u.id],o,live))}
    if(o.tick===0)result.say='BaljuRelay | near circle first, then redistribute by score.'
    return result
  }
  globalThis.controller={draft(){return ['apc','mbt','mbt']},hello:setup,tick}
})()
