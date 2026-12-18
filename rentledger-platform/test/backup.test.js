const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process'),{DatabaseSync}=require('node:sqlite'),{openStore}=require('../store');
test('online SQLite backup is readable',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rentledger-test-'));
 const source=path.join(dir,'source.sqlite'),dest=path.join(dir,'backup.sqlite');
 const store=openStore(source);
 try{
  store.bootstrap('backup@example.test','test-only-password-123');
  const result=spawnSync(process.execPath,[path.join(__dirname,'..','backup.js'),dest],{env:{...process.env,DATABASE_PATH:source},encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const backup=new DatabaseSync(dest,{readOnly:true});
  assert.equal(backup.prepare('SELECT count(*) n FROM users').get().n,1);backup.close();
 }finally{
  store.close();
  if(path.dirname(path.resolve(dir))!==path.resolve(os.tmpdir())||!path.basename(dir).startsWith('rentledger-test-'))throw Error('Unexpected temporary directory');
  for(const name of ['source.sqlite','source.sqlite-wal','source.sqlite-shm','backup.sqlite','backup.sqlite-wal','backup.sqlite-shm']){
   const file=path.join(dir,name);if(fs.existsSync(file))fs.unlinkSync(file);
  }
  fs.rmdirSync(dir);
 }
});
