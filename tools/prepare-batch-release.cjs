// Builds a reviewable local artifact. Does not connect, push, migrate or publish.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process');
const root=path.resolve(__dirname,'..'),commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const target=path.resolve('C:/Users/jessi/Documents/Codex/ProfeFlow-entregas','guardado-lotes-'+commit.slice(0,7));
if(fs.existsSync(target))throw Error('El artefacto ya existe; no se sobrescribió.');
fs.mkdirSync(path.join(target,'site'),{recursive:true});fs.mkdirSync(path.join(target,'supabase'));fs.writeFileSync(path.join(target,'.gitignore'),'*\n');
const hashes={},files=fs.readdirSync(root).filter(f=>fs.statSync(path.join(root,f)).isFile()&&/^[a-z0-9_.-]+\.(js|html|css|svg|ico|png|webmanifest)$/i.test(f));
const committed=f=>execFileSync('git',['show',commit+':'+f],{cwd:root,maxBuffer:10*1024*1024});
for(const f of files){const content=committed(f);fs.writeFileSync(path.join(target,'site',f),content);hashes['site/'+f]=crypto.createHash('sha256').update(content).digest('hex')}
for(const f of ['cloud-save-batch-v2.sql','cloud-save-batch-v2-check.sql','cloud-save-batch-v2-rollback.sql']){const content=committed(f);fs.writeFileSync(path.join(target,'supabase',f),content);hashes['supabase/'+f]=crypto.createHash('sha256').update(content).digest('hex')}
fs.writeFileSync(path.join(target,'PROCEDIMIENTO.md'),committed('docs/persistence-audit/DELIVERY-1.md'));
fs.writeFileSync(path.join(target,'manifest.json'),JSON.stringify({format:'profeflow-reviewed-release',version:1,commit,branch:execFileSync('git',['branch','--show-current'],{cwd:root,encoding:'utf8'}).trim(),createdAt:new Date().toISOString(),requiresApproval:true,containsAcademicData:false,files:hashes},null,2));
for(const [f,hash]of Object.entries(hashes))if(crypto.createHash('sha256').update(fs.readFileSync(path.join(target,f))).digest('hex')!==hash)throw Error('No se pudo verificar '+f);
console.log(JSON.stringify({directory:target,commit,verifiedFiles:Object.keys(hashes).length,published:false}));
