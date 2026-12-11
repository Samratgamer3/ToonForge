import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';

function which(command){
  const probe = process.platform === 'win32' ? 'where' : 'which';
  const result = spawnSync(probe, [command], { encoding: 'utf8' });
  if (result.status === 0 && result.stdout.trim()) return result.stdout.trim().split(/\r?\n/)[0].trim();
  return null;
}

const checks=[];
checks.push(['Node.js',Number(process.versions.node.split('.')[0])>=22,process.version]);
for(const command of ['ffmpeg','ffprobe']){
  const result=spawnSync(command,['-version'],{encoding:'utf8', shell: process.platform === 'win32'});
  checks.push([command==='ffmpeg'?'FFmpeg':'FFprobe',result.status===0,result.status===0?result.stdout.split('\n')[0]:(result.error?.message||result.stderr.trim()||'not found')]);
}
let browser=process.env.CHROMIUM_PATH&&fs.existsSync(process.env.CHROMIUM_PATH)?process.env.CHROMIUM_PATH:null;
if(!browser){
  for(const name of ['chromium','google-chrome','chrome','chromium-browser']){
    const found = which(name);
    if(found && fs.existsSync(found)){ browser = found; break; }
  }
}
if(!browser && process.platform === 'win32'){
  for(const p of [
    pathJoin(process.env.PROGRAMFILES||'', 'Google/Chrome/Application/chrome.exe'),
    pathJoin(process.env['PROGRAMFILES(X86)']||'', 'Google/Chrome/Application/chrome.exe'),
    pathJoin(process.env.LOCALAPPDATA||'', 'Google/Chrome/Application/chrome.exe'),
  ]) if(p && fs.existsSync(p)){ browser = p; break; }
}
function pathJoin(...parts){ return parts.filter(Boolean).join('/').replace(/\//g, '\\'); }
checks.push(['Chromium',Boolean(browser),browser??'not found (set CHROMIUM_PATH)']);
for(const [name,ok,detail] of checks)console.log(`${ok?'OK':'MISSING'} ${name}: ${detail}`);
if(checks.some(x=>!x[1]))process.exitCode=1;
