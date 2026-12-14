const {run,context,assert,fs,document}=require('./helper.cjs');
(async()=>{
 await run('boot()');
 let checks=0;const equal=(a,b,message)=>{assert.equal(a,b,message);checks++};
 for(const [input,output]of [[0,0],[1,0],[3,0],[5,0],[9,0],[9.99,0],[10,10],[13,13],[87,87],[100,100],[null,null],[undefined,null]]){
  context.minimumInput=input;equal(run('Aula.consolidatedGrade(minimumInput)'),output,'0–100 internal scale');
 }
 run(`var template=Aula.clone(db),prototypeActivity=Aula.clone(db.activities[0]);
 function minimumFixture(activity=8,exam=0,activityWeight=70){
  var d=Aula.clone(template);d.settings.specialRoundingEnabled=false;d.students=d.students.slice(0,1);d.reviews=[];d.submissions=[];d.exams=[];d.activities=[];
  d.subjects[0].evaluation.categories=[{id:'minimum-ac',name:'Actividades',kind:'activity',percent:activityWeight},{id:'minimum-ex',name:'Examen',kind:'exam',percent:100-activityWeight}];
  d.periods=[25,25,50].map((weight,i)=>({id:'minimum-p'+(i+1),name:'Parcial '+(i+1),subjectId:subject,weight}));
  for(const p of d.periods){const a={...Aula.clone(prototypeActivity),id:'minimum-a'+p.id,periodId:p.id,categoryId:'minimum-ac',weight:1,dueAt:'',lateRule:{enabled:false,grace:2,perDay:10,invalidAfter:7}};d.activities.push(a);
   if(activity!==null)Aula.saveReview(d,a,d.students[0],{},'Original intacto',{status:'reviewed'},activity);
   d.exams.push({id:'minimum-e'+p.id,studentId:'u0',periodId:p.id,categoryId:'minimum-ex',score:exam,source:'historical-final',date:'2026-12-01T12:00:00Z',notes:'Original intacto'});
  }return d;
 }`);
 // No threshold on individual grades or on already weighted category/semester contributions.
 for(const weight of [70,30])for(const [activity,exam,effectiveActivity,effectiveExam]of [[8,0,0,0],[0,8,0,0],[9,9,0,0],[10,10,10,10],[13,87,13,87],[0,0,0,0],[50,5,50,0]]){
  context.inputs={weight,activity,exam};run(`var d=minimumFixture(inputs.activity,inputs.exam,inputs.weight),saved=JSON.stringify(d),sm=Aula.summary(d,'u0','minimum-p3')`);
  equal(run('sm.originalValues["minimum-ac"]'),activity);equal(run('sm.originalValues["minimum-ex"]'),exam);
  equal(run('sm.values["minimum-ac"]'),effectiveActivity);equal(run('sm.values["minimum-ex"]'),effectiveExam);
  const expected=Math.round((effectiveActivity*weight/100+effectiveExam*(100-weight)/100)*1e6)/1e6;
  equal(run('sm.score'),expected);equal(run(`Aula.semesterSummary(d,'u0').final`),expected);equal(run('JSON.stringify(d)'),run('saved'));
 }
 run(`var d=minimumFixture(.5,100,70);var raw=Aula.cell(d,d.activities[0],'u0');var ss=Aula.summary(d,'u0','minimum-p1')`);
 equal(run('raw.score'),.5);equal(run('raw.review.score'),.5);equal(run('ss.score'),30);
 run(`d=minimumFixture(10,0,70);var semester=Aula.semesterSummary(d,'u0')`);equal(run('semester.periods[0].value.score'),7);equal(run('semester.final'),7,'0.7/10 weighted contribution survives');
 run(`d=minimumFixture(8,0);Aula.saveReview(d,d.activities[1],d.students[0],{},'',{status:'reviewed'},10);Aula.saveReview(d,d.activities[2],d.students[0],{},'',{status:'reviewed'},80);var semester=Aula.semesterSummary(d,'u0')`);equal(run('semester.periods[0].value.score'),0);equal(run('semester.periods[1].value.score'),7);equal(run('semester.periods[2].value.score'),56);equal(run('semester.final'),29.75,'Normalize categories before 70/30 and then 25/25/50');
 run(`d=minimumFixture(8,0);Aula.saveReview(d,d.activities[1],d.students[0],{},'',{status:'reviewed'},80);d.exams[1].score=80;d.exams[2].score=null;var projection=closeoutMetrics({student:d.students[0],subject:d.subjects[0],group:d.groups[0],summary:Aula.semesterSummary(d,'u0')})`);equal(run('projection.earned'),2);equal(run('projection.needed'),8,'Needed P3 uses the same effective partials');equal(run('projection.unreachable'),false);
 // Below-1 activity averages cannot escape normalization through special .9 rounding.
 run(`d=minimumFixture(9,0);d.settings.specialRoundingEnabled=true`);equal(run(`Aula.summary(d,'u0','minimum-p1').score`),0);
 run(`d=minimumFixture(69.4,80);d.settings.specialRoundingEnabled=true`);equal(run(`Aula.summary(d,'u0','minimum-p1').values['minimum-ac']`),70);
 // Average first using original weights: one tiny activity never gets normalized individually.
 run(`d=minimumFixture(.5,0);var a=d.activities[0];a.weight=9;var a2={...Aula.clone(a),id:'weighted-second',weight:1};d.activities.push(a2);Aula.saveReview(d,a2,d.students[0],{},'',{status:'reviewed'},100);var sm=Aula.summary(d,'u0','minimum-p1')`);
 equal(run(`sm.originalValues['minimum-ac']`),10.45);equal(run(`sm.values['minimum-ac']`),10.45);equal(run('sm.score'),7.315);
 // Null/uncaptured exams and incomplete activity reviews never become definitive zeros.
 run(`d=minimumFixture(null,null);var sm=Aula.summary(d,'u0','minimum-p1')`);equal(run('sm.score'),null);equal(run('sm.ready'),false);equal(run(`sm.values['minimum-ex']`),null);equal(run(`sm.originalValues['minimum-ex']`),null);equal(run(`Aula.semesterSummary(d,'u0').final`),null);
 run(`d=minimumFixture(100,0);d.exams[0].examStatus='np';var npSnapshot=JSON.stringify(d.exams[0]);var sm=Aula.summary(d,'u0','minimum-p1')`);equal(run('sm.score'),70);equal(run('JSON.stringify(d.exams[0])'),run('npSnapshot'));equal(run('d.exams[0].examStatus'),'np');
 // Preview is effective; original points, stored audit, criteria and adjustments remain unchanged.
 run(`var cs=[{key:'theory',type:'theory',name:'Teoría',applicable:true,max:100,obtained:5}];var result=examComponentsResult('custom',cs);var audit={original:5,rounded:5,final:5,bonuses:0,penalties:0,scale:100};var projection=examCaptureProjection(cs,result,audit,false)`);
 assert(run('projection.includes("0.0 / 10")&&projection.includes("Original 0.5 / 10")'));checks++;
 equal(run('audit.final'),5);equal(run('cs[0].obtained'),5);
 run(`cs[0].obtained=null;result=examComponentsResult('custom',cs);audit.final=null`);assert(run(`examCaptureProjection(cs,result,audit,false).includes('Sin capturar')`));checks++;
 // Every consolidated output consumes the same summary; history and individual exports stay original.
 run(`db=minimumFixture(8,5);db.subjects[0].evaluation.maxScale=10;period='minimum-p1';ix=Aula.index(db);var exportSnapshot=JSON.stringify(db);var sheets=academicExportSheets(db,{groupId:group});var all=buildExport('semester');var semesterRows=semesterConcentrateRows(semesterConcentrate([group]));renderGrades()`);
 equal(run(`sheets.find(s=>s[0]==='ACP1')[1][2].at(-1)`),0);equal(run(`sheets.find(s=>s[0]==='ACP1')[1][2][5]`),.8);
 equal(run(`sheets.find(s=>s[0]==='P1')[1][2].at(-1)`),0);equal(run(`sheets.find(s=>s[0]==='CONCENTRADO')[1][2].at(-1)`),0);
 equal(run(`academicCategoryValue(db,'u0',period,ev().categories[1],ix)`),0);equal(run(`semesterRows[1][6]`),0);
 equal(run(`all.find(s=>s[0]==='Examenes')[1][1][6]`),0);equal(run(`all.find(s=>s[0]==='Examenes')[1][1].at(-1)`),.5);
 assert(document.querySelectorAll('.activity-average')[0].textContent.includes('0.0 / 10'));checks++;
 equal(run('JSON.stringify(db)'),run('exportSnapshot'),'Rendering/export has no writes');
 run(`db.activities[0].moodleColumn='Tarea: Actividad sintética (Real)';db.students[0].moodleIdentity={number:'000001',firstName:'Estudiante',lastName:'Ficticio'};ix=Aula.index(db);var moodleOriginalSnapshot=JSON.stringify(db);var individualMoodle=selectedMoodleTable(group,period,['u0|'+db.activities[0].id])`);equal(run('individualMoodle[1][6]'),.8,'Individual Moodle export retains a grade below1/10');equal(run('JSON.stringify(db)'),run('moodleOriginalSnapshot'));
 const bytes=run('xlsx(sheets)');const files=await run('unzipLocal(xlsx(sheets).buffer)');assert(Object.values(files).every(v=>!/#REF!|#DIV\/0!/.test(v)));checks++;
 // Reload, older semester, consolidated import and original frozen exam policies are preserved.
 run(`var reloaded=Aula.migrate(JSON.parse(JSON.stringify(db)));reloaded.activeSemesterId='different-semester'`);equal(run(`Aula.summary(reloaded,'u0',period).score`),0);equal(run(`Aula.index(reloaded).exams.get('u0|'+period+'|minimum-ex').score`),5);
 run(`var imported=minimumFixture(8,null);savePhysicalExamScores(imported,group,'minimum-p1','minimum-ex',[{studentId:'u0',expectedId:imported.exams[0].id,value:'5'}])`);equal(run(`Aula.summary(imported,'u0','minimum-p1').values['minimum-ex']`),0);equal(run('imported.exams.at(-1).score'),5);
 run(`var historical=minimumFixture(8,null);historical.exams=[];var historicalTable={name:'P1',rows:[['ID','Nombre','Nota'],[historical.students[0].number,historical.students[0].name,.8]]};var historicalPlan=prepareHistoricalImport(historical,group,'minimum-p1',[historicalTable],{mode:'exams',examSheet:'P1',examColumns:[],finalColumn:2,examScale:10});applyHistoricalImport(historical,historicalPlan,{},true);var historicalSnapshot=JSON.stringify(historical);var historicalSummary=Aula.summary(historical,'u0','minimum-p1')`);
 equal(run('historical.exams.at(-1).score'),8);equal(run('historical.exams.at(-1).source'),'historical-final');equal(run(`historicalSummary.originalValues['minimum-ex']`),8);equal(run(`historicalSummary.values['minimum-ex']`),0);equal(run('historicalSummary.score'),0);equal(run('JSON.stringify(historical)'),run('historicalSnapshot'));
 run(`applyHistoricalImport(historical,prepareHistoricalImport(historical,group,'minimum-p1',[historicalTable],{mode:'exams',examSheet:'P1',examColumns:[],finalColumn:2,examScale:10}),{},true)`);equal(run('historical.exams.length'),1,'Reimport does not duplicate original consolidated evidence');
 run(`d=minimumFixture(0,10);d.exams[0].audit={original:9,rounded:10,final:10};var old=JSON.stringify(d.exams)`);equal(run(`Aula.summary(d,'u0','minimum-p1').values['minimum-ex']`),10,'An already official 1.0 remains 1.0; no retrospective .9 reconciliation');equal(run('JSON.stringify(d.exams)'),run('old'));
 console.log('PASS consolidated minimum: '+checks+' assertions; category-only <1/10, 70/30 and 30/70, 25/25/50, null/pending/NP, weighted fractions, .9, original preservation, display/export and reload');
})().catch(e=>{console.error(e);process.exitCode=1});
