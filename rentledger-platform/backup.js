const {DatabaseSync,backup}=require('node:sqlite');
const fs=require('node:fs'),path=require('node:path');
const source=process.env.DATABASE_PATH||path.join(__dirname,'data','rentledger.sqlite');
const dest=process.argv[2];
if(!dest||!fs.existsSync(source)||path.resolve(source)===path.resolve(dest)){
 console.error('Usage: DATABASE_PATH=... node backup.js /secure/path/backup.sqlite');process.exit(1);
}
if(fs.existsSync(dest)){console.error('Destination already exists');process.exit(1)}
const db=new DatabaseSync(source,{readOnly:true});
backup(db,dest).then(()=>{fs.chmodSync(dest,0o600);console.log('Backup written to '+dest)}).catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.close());
