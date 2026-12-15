const {device,remote}=require('./test-cloud.cjs'),assert=require('assert/strict');
(async()=>{const a=device();await a.run('boot()');await a.login();remote.patchRPC=true;const source=structuredClone(remote.row);let calls=0;
 for(const [error,category,text]of [[{code:'57014',message:'statement timeout'},'server-timeout','servidor agotó'],[{code:'55P03',message:'lock timeout'},'server-lock','bloqueo'],[{code:'42501',message:'permission denied'},'permissions','permisos'],[{code:'22023',message:'invalid patch'},'validation','validación'],[{status:413,message:'too large'},'payload-size','tamaño'],[{status:429,message:'too many'},'rate-limit','solicitudes']]){
  const b=device();await b.run('boot()');remote.rpc=null;await b.login();remote.rpc=async()=>{calls++;return {error}};const before=calls;
  await assert.rejects(b.run("mutate(d=>d.students[0].name='Captura ficticia conservada')"),e=>e.message.includes(text));assert.equal(calls,before+1);assert(b.run('ProfeCloud.hasPending()'));assert.equal(b.run('ProfeCloud.diagnostics().lastSaveFailure.category'),category);assert(await b.run("AulaStorage.pendingRead('owner-A')"));b.run('ProfeCloud.status()');assert(b.$('saveStatus').textContent.includes(text));assert.deepEqual(remote.row,source);
 }
 console.log('PASS cloud error categories: SQL57014, lock55P03, permissions42501, validation22023, HTTP413/429; one request, metadata probe, protected drafts, no false success or blind resend');
})().catch(e=>{console.error(e);process.exitCode=1});
