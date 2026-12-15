// Real isolated PostgreSQL. Synthetic records only; no network or production credentials.
const {engine,uid}=require('./bulk-save-sql.cjs'),{run,context}=require('./helper.cjs');
const fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto'),{performance}=require('perf_hooks');
const token=()=>crypto.randomUUID(),normal=d=>{d=structuredClone(d);delete d.revision;delete d.updatedAt;return d};
(async()=>{const pg=await engine(),results=[];try{
 await pg.exec(`create table auth.users(id uuid primary key);insert into auth.users values('${uid}'),('f0000000-0000-4000-8000-0000000000b2');`);
 await pg.exec(fs.readFileSync('cloud-save-batch-v2.sql','utf8'));
 await run('boot()');const seed=JSON.parse(run('JSON.stringify(db)'));seed.revision=1;
 seed.students=Array.from({length:5000},(_,i)=>({id:'s'+i,name:'Alumno ficticio '+i,groupId:i%2?'g1':'g2',number:String(i)}));
 seed.reviews=Array.from({length:16000},(_,i)=>({id:'old'+i,studentId:'s'+i%5000,activityId:'a'+i%20,status:'reviewed',score:i%3?85.25:0,notes:'Observación sintética conservada. '.repeat(8),criteria:Array.from({length:8},(_,j)=>({id:'c'+j,name:'Criterio sintético '+j,max:5,points:j%3?5:0,description:'Evidencia ficticia verificada para regresión'}))}));
 async function reset(){await pg.exec('reset role');await pg.query('insert into public.profeflow_state(user_id,revision,document) values($1,1,$2) on conflict(user_id) do update set revision=1,document=excluded.document,last_request_id=null',[uid,seed]);await pg.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${uid}',false)`)}
 for(const count of [1,30,60,100,300,500,1000,5000]){
  const next=structuredClone(seed);next.reviews.push(...Array.from({length:count},(_,i)=>({id:'new'+i,studentId:'s'+i,activityId:'current',status:'reviewed',score:i%3?85.25:0,notes:'Captura masiva ficticia '+i,source:'manual',values:{c1:3.5,c2:0},delivery:{status:'reviewed'}})));
  context.batchBase=seed;context.batchNext=next;let t=performance.now();const patch=run('AulaCloudPatch.make(batchBase,batchNext)'),prepareMs=performance.now()-t,entry={count,snapshotBytes:Buffer.byteLength(JSON.stringify(next)),patchBytes:Buffer.byteLength(JSON.stringify(patch)),prepareMs:+prepareMs.toFixed(1)};
  for(const v of [1,2]){await reset();t=performance.now();const r=await pg.query('select public.profeflow_save_patch_v'+v+'($1,$2,$3) receipt',[1,patch,token()]);entry['v'+v+'Ms']=+(performance.now()-t).toFixed(1);assert.equal(r.rows[0].receipt.revision,2);const actual=(await pg.query('select document from public.profeflow_state where user_id=$1',[uid])).rows[0].document;assert.deepEqual(normal(actual),normal(next));}
  results.push(entry);console.log(JSON.stringify(entry));
 }
 // Upload chunks are durable but do not change academic data before one atomic finish.
 await reset();const patch={version:1,fields:{lastReview:null},removeFields:[],collections:{reviews:{put:{},remove:[],append:Array.from({length:5000},(_,i)=>({id:'staged'+i,score:i%2?0:85.5,notes:'Datos ficticios '+i+' '.repeat(100)}))}}},payload=Buffer.from(JSON.stringify(patch)),hash=crypto.createHash('sha256').update(payload).digest('hex'),chunks=[];
 for(let i=0;i<payload.length;i+=196608)chunks.push(payload.subarray(i,i+196608).toString('base64'));
 const id=token();for(let i=0;i<chunks.length;i++){await pg.query('select public.profeflow_stage_save_v2($1,$2,$3,$4,$5,$6,$7)',[1,id,hash,chunks.length,payload.length,i,chunks[i]]);if(i===0){await assert.rejects(pg.query('select public.profeflow_finish_save_v2($1)',[id]),e=>e.code==='22023');assert.equal((await pg.query('select revision from public.profeflow_state')).rows[0].revision,1);}}
 const stage=()=>pg.query('select public.profeflow_save_status_v2($1) s',[id]);assert.equal((await stage()).rows[0].s.uploaded.length,chunks.length);
 await assert.rejects(pg.query('select public.profeflow_stage_save_v2($1,$2,$3,$4,$5,$6,$7)',[1,id,hash,chunks.length,payload.length,0,Buffer.from('corrupt').toString('base64')]),e=>e.code==='22023');
 const receipt=(await pg.query('select public.profeflow_finish_save_v2($1) r',[id])).rows[0].r;assert.equal(receipt.revision,2);
 const another=token();await pg.query('select public.profeflow_save_patch_v2($1,$2,$3)',[2,{version:1,fields:{lastReview:null},removeFields:[],collections:{}},another]);
 // The durable receipt survives later device saves; retry never duplicates history.
 assert.deepEqual((await pg.query('select public.profeflow_finish_save_v2($1) r',[id])).rows[0].r,receipt);assert.deepEqual((await stage()).rows[0].s.receipt,receipt);assert.equal((await pg.query('select jsonb_array_length(document->\'reviews\') n from public.profeflow_state')).rows[0].n,21000);
 await assert.rejects(pg.query('select public.profeflow_save_patch_v2($1,$2,$3)',[1,{version:1,fields:{},removeFields:[],collections:{}},token()]),e=>e.code==='40001');
 const corrupt=structuredClone(patch);corrupt.collections.reviews.append.push(corrupt.collections.reviews.append[0]);await assert.rejects(pg.query('select public.profeflow_save_patch_v2($1,$2,$3)',[3,corrupt,token()]),e=>e.code==='22023');assert.equal((await pg.query('select revision from public.profeflow_state')).rows[0].revision,3);
 await pg.exec("select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-0000000000b2',false)");assert.equal((await stage()).rows[0].s.absent,true);await pg.exec('reset role;set role anon');await assert.rejects(stage(),e=>e.code==='42501');
 fs.mkdirSync('tests/.tmp/save-audit',{recursive:true});fs.writeFileSync('tests/.tmp/save-audit/batch-v2-measurements.json',JSON.stringify({results,staged:{bytes:payload.length,chunks:chunks.length,maxRequestBytes:Math.max(...chunks.map(c=>Buffer.byteLength(c)))},tests:'atomic commit, partial upload, corrupt chunk, duplicate IDs, persisted receipt after newer revision, stale conflict, RLS account isolation, anonymous denied'},null,2));
 console.log('PASS isolated PostgreSQL batch transport v2 and all measured volumes');
 }finally{await pg.close()}})().catch(e=>{console.error(e.message,e.code,e.detail);process.exitCode=1});
