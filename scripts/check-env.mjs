import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';

const checks=[];
checks.push(['Node.js',Number(process.versions.node.split('.')[0])>=22,process.version]);
for(const command of ['ffmpeg','ffprobe']){
  const result=spawnSync(command,['-version'],{encoding:'utf8'});
  checks.push([command==='ffmpeg'?'FFmpeg':'FFprobe',result.status===0,result.status===0?result.stdout.split('\n')[0]:result.stderr.trim()]);
}
let browser=process.env.CHROMIUM_PATH&&fs.existsSync(process.env.CHROMIUM_PATH)?process.env.CHROMIUM_PATH:null;
if(!browser){
  for(const name of ['chromium','google-chrome','chrome','chromium-browser']){
    const result=spawnSync('which',[name],{encoding:'utf8'});
    if(result.status===0&&result.stdout.trim()){browser=result.stdout.trim();break;}
  }
}
checks.push(['Chromium',Boolean(browser),browser??'not found (set CHROMIUM_PATH)']);
for(const [name,ok,detail] of checks)console.log(`${ok?'OK':'MISSING'} ${name}: ${detail}`);
if(checks.some(x=>!x[1]))process.exitCode=1;
