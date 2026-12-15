const {run,$,submit,document,context,assert}=require('./helper.cjs');
(async()=>{
 await run('boot()');
 run(`var sampleStudent=Aula.clone(db.students[0]),sampleActivity=Aula.clone(db.activities[0]);
 db.students=Array.from({length:22},(_,i)=>({...Aula.clone(sampleStudent),id:'pick-student-'+i,number:String(20000+i),name:'Alumno ficticio '+i}));
 db.activities=Array.from({length:8},(_,i)=>({...Aula.clone(sampleActivity),id:'pick-activity-'+i,code:'P'+(i+1),name:'Actividad ficticia '+i}));
 db.reviews=[];db.submissions=[];ix=Aula.index(db);var writes=0,originalWrite=AulaStorage.write;AulaStorage.write=async(...args)=>{writes++;return originalWrite(...args)};gradeImport()`);
 const rows=[['ID','Nombre',...Array.from({length:8},(_,i)=>'P'+(i+1))],...Array.from({length:22},(_,i)=>[String(20000+i),'Alumno ficticio '+i,...Array.from({length:8},(_,j)=>j===0?0:j===1?85.5:100)])];
 $('gradePaste').value=rows.map(r=>r.join(';')).join('\n');$('gradeParse').click();
 assert.equal(document.querySelectorAll('[data-grade-pick]:checked').length,176);
 // Preparing empty/invalid pasted input must not desynchronize an existing valid preview.
 $('gradePaste').value='';$('gradeParse').click();
 assert.equal(document.querySelectorAll('[data-grade-pick]:checked').length,176);
 assert.equal(run('writes'),0);
 await submit();
 assert($('modalError').hidden,$('modalError').textContent);
 assert.equal(run('writes'),1);assert.equal(run('db.reviews.length'),176);
 assert.equal(run('Aula.cell(db,db.activities[0],db.students[0].id,ix).score'),0);
 assert.equal(run('Aula.cell(db,db.activities[1],db.students[0].id,ix).score'),85.5);
 assert.equal((await run('AulaStorage.load()')).data.reviews.length,176);
 run('gradeImport()');$('gradePaste').value=rows.map(r=>r.join(';')).join('\n');$('gradeParse').click();
 // Cancelling a file chooser emits an empty files list in some browsers.
 await $('gradeFile').onchange({target:{files:[]}});
 const picked=document.querySelectorAll('[data-grade-pick]');picked[0].checked=false;picked[0].onchange();
 $('allowGradeOverwrite').checked=true;
 await submit();assert($('modalError').hidden,$('modalError').textContent);
 assert.equal(run('writes'),2);assert.equal(run('db.reviews.length'),351);
 // Invalid replacement and failed reads retain the preview AND the exact selection.
 run('gradeImport()');$('gradePaste').value=rows.map(r=>r.join(';')).join('\n');$('gradeParse').click();
 const keep=document.querySelectorAll('[data-grade-pick]');keep.slice(1).forEach(c=>{c.checked=false;c.onchange()});
 $('gradePaste').value='Sin encabezados';$('gradeParse').click();
 assert.equal(document.querySelectorAll('[data-grade-pick]:checked').length,1);
 context.failedFile={name:'ilegible.csv',text:async()=>{throw Error('Lectura fallida ficticia')}};
 await $('gradeFile').onchange({target:{files:[context.failedFile]}});
 assert.equal(document.querySelectorAll('[data-grade-pick]:checked').length,1);
 $('allowGradeOverwrite').checked=true;await submit();assert($('modalError').hidden,$('modalError').textContent);
 assert.equal(run('db.reviews.length'),352);assert.equal(run('writes'),3);
 run('gradeImport()');$('gradePaste').value=rows.map(r=>r.join(';')).join('\n');$('gradeParse').click();
 document.querySelectorAll('[data-grade-pick]').forEach(c=>{c.checked=false;c.onchange()});
 await submit();assert($('modalError').textContent.includes('Selecciona al menos una coincidencia válida'));
 assert.equal(run('writes'),3);assert.equal(run('db.reviews.length'),352);
 console.log('PASS grade import selection: 176 rows; empty/invalid prepare; file chooser cancel/read failure; exact individual selection; zero/decimal; one write/import and reload');
})().catch(e=>{console.error(e);process.exitCode=1});
