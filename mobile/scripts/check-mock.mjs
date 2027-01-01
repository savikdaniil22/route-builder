import assert from 'node:assert/strict';
const base=(process.argv[2]||'http://localhost:4000').replace(/\/$/,'');
async function request(path,options){const response=await fetch(base+path,options);const body=await response.json();assert.ok(response.ok,`${path}: ${response.status}`);return body;}
try {
 const all=await request('/v1/stops?page_size=50');
 assert.ok(Array.isArray(all.items)); assert.deepEqual([...all.items.map(x=>x.id)].sort(),Array.from({length:24},(_,i)=>`stp_${1000+i}`).sort());
 assert.ok(all.items.some(x=>x.packages_max===null)); assert.ok(all.items.some(x=>typeof x.packages_max==='string')); assert.ok(all.items.some(x=>typeof x.packages_max==='number'));
 const empty=await request('/v1/stops?page_size=50&q=__no_match__');assert.equal(empty.items,null);
 const stops=[{stop_id:'stp_1000',packages:1,instructions:'Leave at reception'}];
 const created=await request('/v1/routes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stops})});assert.ok(created.id);assert.deepEqual(created.stops,stops);assert.equal(created.status,'draft');
 console.log('PASS: 24 unique stops, limit types, empty search and route creation');
} catch(error){console.error('FAIL:',error);process.exitCode=1;}
