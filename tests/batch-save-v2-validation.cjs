const {engine,uid}=require('./bulk-save-sql.cjs'),fs=require('fs'),assert=require('assert/strict'),{randomUUID}=require('crypto');
(async()=>{const pg=await engine();try{
 await pg.exec(`create table auth.users(id uuid primary key);insert into auth.users values('${uid}');`);await pg.exec(fs.readFileSync('cloud-save-batch-v2.sql','utf8'));await pg.exec(fs.readFileSync('cloud-save-batch-v2.sql','utf8'));
 const seed={version:2,revision:1,students:[{id:'a',score:0},{id:'b',score:null},{id:'c',score:70}],exams:[{id:'np',examStatus:'np',score:0},{id:'partial',score:null}],settings:{extra:.5,penalty:-1,notes:'Intactas'}};
 await pg.query('insert into public.profeflow_state(user_id,revision,document) values($1,1,$2)',[uid,seed]);await pg.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${uid}',false)`);
 const patch={version:1,fields:{},removeFields:[],collections:{students:{put:{b:{id:'b',score:85.5}},append:[{id:'d',score:null}],remove:['c'],order:['b','d','a']}}};
 await pg.query('select public.profeflow_save_patch_v2($1,$2,$3)',[1,patch,randomUUID()]);const actual=(await pg.query('select document from public.profeflow_state')).rows[0].document;
 assert.deepEqual(actual.students,[{id:'b',score:85.5},{id:'d',score:null},{id:'a',score:0}]);assert.deepEqual(actual.exams,seed.exams);assert.deepEqual(actual.settings,seed.settings);
 for(const bad of [{put:{x:{id:'x'}}},{put:{a:{id:'wrong'}}},{append:[{id:'a'}]},{remove:['unknown']},{order:['a','a','b']}]){const p=structuredClone(patch);Object.assign(p.collections.students,bad);await assert.rejects(pg.query('select public.profeflow_save_patch_v2($1,$2,$3)',[2,p,randomUUID()]),e=>e.code==='22023');}
 const params=[2,randomUUID(),'a'.repeat(64),1,3,0,Buffer.from('abc').toString('base64')];for(const index of [0,1,2,3,4,5,6]){const p=[...params];p[index]=null;await assert.rejects(pg.query('select public.profeflow_stage_save_v2($1,$2,$3,$4,$5,$6,$7)',p),e=>e.code==='22023');}
 assert.equal((await pg.query('select revision from public.profeflow_state')).rows[0].revision,2);
 const receipts=(await pg.query('select count(*) n from public.profeflow_save_operations')).rows[0].n;
 await pg.exec('reset role');await pg.exec(fs.readFileSync('cloud-save-batch-v2-rollback.sql','utf8'));await pg.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${uid}',false)`);
 assert.equal((await pg.query('select count(*) n from public.profeflow_save_operations')).rows[0].n,receipts);
 await assert.rejects(pg.query('select public.profeflow_save_patch_v2($1,$2,$3)',[2,patch,randomUUID()]),e=>e.code==='42501');
 await pg.query('select public.profeflow_save_patch_v1($1,$2,$3)',[2,{version:1,collections:{},fields:{lastReview:null},removeFields:[]},randomUUID()]);
 assert.equal((await pg.query('select revision from public.profeflow_state')).rows[0].revision,3);
 console.log('PASS batch v2 validation: repeat installation, update/remove/reorder, zero/pending/NP/extra/penalty preserved, unknown/duplicate IDs and null manifests rejected atomically; rollback preserves receipts and v1 remains functional');
 }finally{await pg.close()}})().catch(e=>{console.error(e.message,e.code);process.exitCode=1});
