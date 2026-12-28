const assert=require('node:assert/strict')
const engine=require('./engine')
const bank=engine.validate(require('./bank.json'))
const extras={...bank[0],id:100000,prompt:'=学習,"test"\n改行',topic:'-case'}
assert.deepEqual(engine.parse(engine.csv([...bank,extras])),[...bank,extras])
assert.throws(()=>engine.validate([...bank,bank[0]]))
assert.throws(()=>engine.parse('"bad'))
const day=86400000
let h=engine.record(null,1,false,0)
assert.equal(h.due,day)
assert.ok(!h.learned)
h=engine.record(h,1,false,day)
assert.ok(h.learned)
assert.equal(h.due,4*day)
h=engine.record(h,1,true,day*2)
assert.equal(h.ok,3)
assert.equal(h.streak,0)
assert.equal(h.learned,false)
const review={7:h,3:engine.record(null,4,false,0)}
for(const size of [3,5,10]){
 const ids=engine.select(bank,review,size,3*day)
 assert.equal(new Set(ids).size,size)
 assert.deepEqual(ids.slice(0,2),[3,7])
}
console.log(bank.length,'questions passed CSV and scheduling tests')
