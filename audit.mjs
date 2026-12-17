// Offline two-sided check for the version used by the public ladder.
// Supply the official simulator and rules in this directory as explained in the README.
import {runMatch,makeHouseBot,verifyReplay,rulesHash,urbanFamilyFor} from './arena-sim.mjs'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const doc=JSON.parse(readFileSync(new URL('./rules.json',import.meta.url),'utf8'))
const {rules,rules_hash}=doc
assert.equal(rules.version,'s3.0.1')
assert.equal(rulesHash(rules),rules_hash)
assert.equal(rules_hash,'9b40fd0b')
const original=readFileSync(new URL('./relay.js',import.meta.url),'utf8')
const variant=process.argv[3]==='--center'
const source=variant?original.replace('if(!used)goal=near','if(!used)goal=center'):original
if(variant)assert.notEqual(original,source)
// Both variants use only the local script, with the same simulator and seeds.
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
const sha=createHash('sha256').update(source).digest('hex')
const size=Number(process.argv[2]||20)
assert.ok(Number.isSafeInteger(size)&&size>0&&size<=100)
const tally={version:rules.version,hash:rules_hash,source:sha,perOpponent:{},byFamily:{},games:0,verified:0,blocked:0,livingTicks:0,refusals:{}}
const add=(obj,k,record)=>{
  obj[k]??={win:0,loss:0,draw:0}
  obj[k][record]++
}
for(const style of ['brawler','holder','hunter','random']){
  for(let i=1,done=0;done<size&&i<=size*100;i++)for(let side=0;side<2;side++){
    const seed=Math.imul(i,2654435761)>>>0
    const family=urbanFamilyFor(seed,rules.urban.families)
    if(!variant&&process.argv[3]&&family!==process.argv[3])continue
    if(side===1)done++
    const other=makeHouseBot({style,seed:7})
    const us={
      draft:globalThis.controller.draft,hello:globalThis.controller.hello,
      tick(o){
        for(const row of o.lastRefused||[]){
          const k=row.part+'/'+row.reason
          tally.refusals[k]=(tally.refusals[k]||0)+1
        }
        return globalThis.controller.tick(o)
      }
    }
    const result=runMatch(seed,side?other:us,side?us:other,{
      rules,names:side?[style,'BaljuRelay']:['BaljuRelay',style],
      onTick(frame,events){
        for(const p of frame.units)if(p.side===side&&p.alive)tally.livingTicks++
        for(const item of events)if(item.kind==='blocked'&&['building','corner'].includes(item.reason)&&
          frame.units.some(x=>x.id===item.unit&&x.side===side))tally.blocked++
      }
    })
    tally.games++
    const outcome=result.final.winner===side?'win':result.final.winner===1-side?'loss':'draw'
    add(tally.perOpponent,style,outcome);add(tally.byFamily,family,outcome)
    const verified=verifyReplay(result.replay,{rules})
    assert.ok(verified.ok,'Replay failed on '+seed)
    tally.verified++
  }
}
assert.equal(tally.games,8*size)
console.log(JSON.stringify(tally,null,2))
