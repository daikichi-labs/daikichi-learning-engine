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

// Check the full review ladder, exact boundary, resets and immutable inputs.
let state
for (const [i, interval] of [1,3,7,14,14].entries()){
  const time=i*day
  const before=state && {...state}
  const next=engine.record(state,1,false,time)
  assert.deepEqual(state,before)
  assert.equal(next.due,time+interval*day)
  state=next
}
assert.equal(engine.record(engine.record(null,1,false,0),1,false,day-1).learned,false)
for(const [k,status] of [[2,'wrong'],[3,'wrong'],[4,'unknown']]){
  const result=engine.record(state,k,false,10*day)
  assert.equal(result.last,status)
  assert.equal(result.ok,state.ok)
  assert.equal(result.n,state.n+1)
  assert.equal(result.streak,0)
  assert.equal(result.learned,false)
  assert.equal(result.due,10*day)
}
for(const k of [0,5,null,'1'])assert.throws(()=>engine.record(null,k))
assert.deepEqual(engine.select([],{},3),[])
const sample=[{id:11},{id:20},{id:34},{id:80}]
const missed=Object.fromEntries(sample.slice(0,3).map(({id})=>[id,engine.record(null,2,false,id)]))
assert.deepEqual(engine.select(sample,missed,3,100),[11,20,80])
assert.deepEqual(engine.select(sample,missed,10,100),[11,20,34,80])
const due={34:engine.record(null,1,false,0)}
assert.deepEqual(engine.select(sample,due,3,day-1),[11,20,80])
assert.deepEqual(engine.select(sample,due,3,day),[34,11,20])
for(const change of [{id:-1},{level:' '},{wrong2:bank[0].answer},{prompt:''}]){
  assert.throws(()=>engine.validate([{...bank[0],...change}]))
}
assert.throws(()=>engine.parse(engine.csv(bank).replace('"id"','"ident"')))
console.log('PASS intervals, answer states, priority, small pools, invalid inputs')
