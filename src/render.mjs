#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildTimeline } from './scene-plan.mjs';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv){
  const out={};
  for(let i=0;i<argv.length;i++){
    const arg=argv[i];
    if(!arg.startsWith('--')){if(!out.input)out.input=arg;else throw new Error(`Unexpected argument: ${arg}`);continue;}
    const key=arg.slice(2);if(['keep-frames','help'].includes(key))out[key]=true;
    else{if(!argv[i+1]||argv[i+1].startsWith('--'))throw new Error(`Missing value for --${key}`);out[key]=argv[++i];}
  }return out;
}

async function startStaticServer(rootDir, routes = {}){
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (Object.hasOwn(routes, url.pathname)) {
      const route = routes[url.pathname];
      res.setHeader('Content-Type', route.type);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(route.body);
      return;
    }
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.resolve(rootDir, rel);
    if (!file.startsWith(path.resolve(rootDir))) { res.statusCode = 403; res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { console.error(`Static server 404: ${url.pathname} -> ${file}`); res.statusCode = 404; res.end('not found'); return; }
      const ext = path.extname(file).toLowerCase();
      const type = ext === '.js' || ext === '.mjs' ? 'text/javascript' : ext === '.html' ? 'text/html' : ext === '.json' ? 'application/json' : 'application/octet-stream';
      res.setHeader('Content-Type', type);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(data);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return { port, close: () => new Promise(r => server.close(() => r())) };
}
function run(command,args){const r=spawnSync(command,args,{encoding:'utf8'});if(r.error)throw r.error;if(r.status!==0)throw new Error(`${command} failed (${r.status}):\n${r.stderr||r.stdout}`);return r.stdout.trim();}
function dimensionsForFormat(format,plan){
  if(!format)return[plan.width,plan.height];const[w,h]=format.split(':').map(Number);if(!(w>0&&h>0))throw new Error('--format must look like 9:16 or 16:9');
  const longest=Math.max(plan.width,plan.height,960),landscape=w>h;const height=landscape?Math.round(longest*h/w):longest;const width=landscape?longest:Math.round(longest*w/h);return[width+width%2,height+height%2];
}
async function freePort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function waitFor(fn,{timeout=30000,interval=150}={}){const start=Date.now();let last;while(Date.now()-start<timeout){try{const v=await fn();if(v)return v;}catch(e){last=e;}await new Promise(r=>setTimeout(r,interval));}throw new Error(`Timed out waiting for Chromium DevTools${last?`: ${last.message}`:''}`);}
function which(cmd){const probe=process.platform==='win32'?'where':'which';const r=spawnSync(probe,[cmd],{encoding:'utf8'});if(r.status===0&&r.stdout.trim())return r.stdout.trim().split(/\r?\n/)[0].trim();return null;}
function chromiumExecutable(){
  if(process.env.CHROMIUM_PATH&&fs.existsSync(process.env.CHROMIUM_PATH))return process.env.CHROMIUM_PATH;
  for(const name of ['chromium','google-chrome','chrome','chromium-browser']){const found=which(name);if(found&&fs.existsSync(found))return found;}
  const candidates=process.platform==='win32'
    ? [path.join(process.env.PROGRAMFILES||'', 'Google/Chrome/Application/chrome.exe'), path.join(process.env['PROGRAMFILES(X86)']||'', 'Google/Chrome/Application/chrome.exe'), path.join(process.env.LOCALAPPDATA||'', 'Google/Chrome/Application/chrome.exe')]
    : ['/usr/bin/chromium','/usr/bin/google-chrome','/usr/bin/chromium-browser'];
  for(const p of candidates) if(p&&fs.existsSync(p)) return p;
  throw new Error('Chromium was not found. Set CHROMIUM_PATH or install Chromium.');
}
class CDPClient{
  constructor(socket){this.socket=socket;this.nextId=1;this.pending=new Map();socket.addEventListener('message',event=>{let msg;try{msg=JSON.parse(event.data);}catch{return;}if(msg.method==='Runtime.exceptionThrown')console.error('Chromium page exception:',msg.params?.exceptionDetails?.text??msg.params?.exceptionDetails?.exception?.description??'unknown');if(msg.method==='Log.entryAdded'&&msg.params?.entry?.level==='error')console.error('Chromium console:',msg.params.entry.text);if(msg.id&&this.pending.has(msg.id)){const p=this.pending.get(msg.id);this.pending.delete(msg.id);msg.error?p.reject(new Error(msg.error.message)):p.resolve(msg.result??{});}});}
  send(method,params={},sessionId){const id=this.nextId++;return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);reject(new Error(`DevTools command timed out: ${method}`));}},30000).unref?.();});}
}
async function startChromium(){
  const port=await freePort(),profile=fs.mkdtempSync(path.join(os.tmpdir(),'toonforge-chrome-'));
  const proc=spawn(chromiumExecutable(),['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--allow-file-access-from-files','--disable-web-security','--remote-allow-origins=*',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
  let stderr='';proc.stderr.on('data',b=>{stderr+=b.toString();if(stderr.length>6000)stderr=stderr.slice(-6000);});
  try{
    const version=await waitFor(async()=>{if(proc.exitCode!==null)throw new Error(`Chromium exited: ${stderr}`);const r=await fetch(`http://127.0.0.1:${port}/json/version`);return r.ok?r.json():null;});
    const socket=new WebSocket(version.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
    const client=new CDPClient(socket);return{proc,profile,client,close:async()=>{
      try{socket.close();}catch{}
      try{proc.kill('SIGTERM');}catch{}
      await new Promise(r=>setTimeout(r,300));
      try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200});}catch(err){console.warn(`Warning: could not remove temp Chrome profile ${profile}: ${err.message}`);}
    }};
  }catch(e){try{proc.kill('SIGTERM');}catch{} try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200});}catch{} throw e;}
}
async function buildAudioArgs({silentVideo,output,audio,music,soundEvents,planDir,duration}){
  const inputs=[silentVideo];if(audio)inputs.push(audio);if(music)inputs.push(music);
  for(const event of soundEvents){const file=path.resolve(planDir,event.file);if(!fs.existsSync(file))throw new Error(`Sound-effect file not found: ${file}`);inputs.push(file);}
  if(inputs.length===1)return['-y','-i',silentVideo,'-c','copy','-movflags','+faststart',output];
  const filters=[],labels=[];let idx=1;
  if(audio){filters.push(`[${idx}:a]volume=1.0,apad=pad_dur=${duration.toFixed(3)},atrim=0:${duration.toFixed(3)}[voice]`);labels.push('[voice]');idx++;}
  if(music){filters.push(`[${idx}:a]aloop=loop=-1:size=2e+09,volume=0.18,atrim=0:${duration.toFixed(3)}[music]`);labels.push('[music]');idx++;}
  soundEvents.forEach((event,i)=>{const delay=Math.max(0,Math.round(Number(event.time)*1000)),volume=Math.max(0,Math.min(2,Number(event.volume??.8)));filters.push(`[${idx}:a]volume=${volume},adelay=${delay}|${delay},apad=pad_dur=${duration.toFixed(3)},atrim=0:${duration.toFixed(3)}[sfx${i}]`);labels.push(`[sfx${i}]`);idx++;});
  filters.push(`${labels.join('')}amix=inputs=${labels.length}:duration=longest:dropout_transition=0,atrim=0:${duration.toFixed(3)}[aout]`);
  const args=['-y','-i',silentVideo];for(const input of inputs.slice(1))args.push('-i',input);
  args.push('-filter_complex',filters.join(';'),'-map','0:v:0','-map','[aout]','-c:v','copy','-c:a','aac','-b:a','192k','-t',duration.toFixed(3),'-movflags','+faststart',output);return args;
}
async function main(){
  const args=parseArgs(process.argv.slice(2));if(args.help||!args.input){console.log('Usage: node src/render.mjs <scene-plan.json> [--out out/video.mp4] [--audio voice.wav] [--music bed.mp3] [--format 9:16|16:9] [--renderer 2d|three] [--keep-frames]');process.exit(args.help?0:1);}
  const planPath=path.resolve(args.input),plan=JSON.parse(fs.readFileSync(planPath,'utf8')),timeline=buildTimeline(plan);const[width,height]=dimensionsForFormat(args.format,timeline);timeline.width=width;timeline.height=height;
  const rendererName = (args.renderer ?? '2d').toLowerCase();
  if (!['2d','three'].includes(rendererName)) throw new Error('--renderer must be 2d or three');
  const fps=timeline.fps,totalFrames=Math.ceil(timeline.duration*fps),output=path.resolve(args.out??`out/${path.basename(planPath,path.extname(planPath))}.mp4`),audio=args.audio?path.resolve(args.audio):null,music=args.music?path.resolve(args.music):null;
  for(const input of[audio,music].filter(Boolean))if(!fs.existsSync(input))throw new Error(`Audio file not found: ${input}`);
  run('ffmpeg',['-version']);fs.mkdirSync(path.dirname(output),{recursive:true});const tempDir=fs.mkdtempSync(path.join(os.tmpdir(),'toonforge-frames-')),silentVideo=path.join(tempDir,'silent.mp4');let chrome;let staticServer;
  try{
    chrome=await startChromium();const tab=await chrome.client.send('Target.createTarget',{url:'about:blank'});const attach=await chrome.client.send('Target.attachToTarget',{targetId:tab.targetId,flatten:true}),sid=attach.sessionId;
    await chrome.client.send('Page.enable',{},sid);await chrome.client.send('Runtime.enable',{},sid);await chrome.client.send('Log.enable',{},sid);await chrome.client.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sid);
    const encoded=Buffer.from(JSON.stringify(timeline),'utf8').toString('base64');
    if (rendererName === 'three') {
      const template = fs.readFileSync(path.join(PROJECT_ROOT,'src/renderer-three.html'),'utf8');
      const html = template
        .replace('<script type="importmap">', `<script>window.__TOONFORGE_PLAN_B64__="${encoded}";</script>\n  <script type="importmap">`)
        .replace('"three": "./vendor/three.module.js"', '"three": "/src/vendor/three.module.js"')
        .replace('src="renderer-three.mjs"', 'src="/src/renderer-three.mjs"');
      staticServer = await startStaticServer(PROJECT_ROOT, { '/__toonforge__.html': { type: 'text/html; charset=utf-8', body: html } });
      await chrome.client.send('Page.navigate',{url:`http://127.0.0.1:${staticServer.port}/__toonforge__.html`},sid);
      await waitFor(async () => {
        const res = await chrome.client.send('Runtime.evaluate',{expression:'document.readyState',returnByValue:true},sid);
        return res.result?.value === 'complete' || res.result?.value === 'interactive';
      }, { timeout: 10000, interval: 100 });
    } else {
      await chrome.client.send('Page.navigate',{url:'about:blank'},sid);
      const frameTree=await chrome.client.send('Page.getFrameTree',{},sid);
      const frameId=frameTree.frameTree.frame.id;
      let html=fs.readFileSync(path.join(PROJECT_ROOT,'src/renderer.html'),'utf8');
      const moduleSource=fs.readFileSync(path.join(PROJECT_ROOT,'src/renderer.mjs'),'utf8');
      html=html.replace('<script type="module" src="renderer.mjs"></script>',`<script>window.__TOONFORGE_PLAN_B64__="${encoded}";</script><script type="module">${moduleSource}\n</script>`);
      await chrome.client.send('Page.setDocumentContent',{frameId,html},sid);
    }
    try{await waitFor(async()=>{const res=await chrome.client.send('Runtime.evaluate',{expression:'window.toonforgeReady === true',returnByValue:true},sid);return res.result?.value===true;});}catch(error){const debug=await chrome.client.send('Runtime.evaluate',{expression:'JSON.stringify({href:location.href,ready:document.readyState,title:document.title,body:document.body?.innerText,renderer:typeof window.renderFrame,readyFlag:window.toonforgeReady})',returnByValue:true},sid).catch(e=>({result:{value:e.message}}));console.error('Renderer load diagnostic:',debug.result?.value);throw error;}
    console.log(`Rendering ${totalFrames} frames at ${width}x${height}, ${fps} fps (${timeline.duration.toFixed(2)} s)`);
    for(let frame=0;frame<totalFrames;frame++){
      const seconds=frame/fps;const evalRes=await chrome.client.send('Runtime.evaluate',{expression:`window.renderFrame(${seconds})`,returnByValue:true},sid);if(evalRes.exceptionDetails)throw new Error(evalRes.exceptionDetails.text);
      const shot=await chrome.client.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false},sid);
      fs.writeFileSync(path.join(tempDir,`frame_${String(frame).padStart(6,'0')}.png`),Buffer.from(shot.data,'base64'));
      if((frame+1)%fps===0||frame===totalFrames-1)process.stdout.write(`\rFrames: ${frame+1}/${totalFrames}`);
    }
    process.stdout.write('\n');await chrome.close();chrome=null;
    run('ffmpeg',['-y','-framerate',String(fps),'-i',path.join(tempDir,'frame_%06d.png'),'-an','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',silentVideo]);
    const soundEvents=[];let offset=0;for(const scene of plan.scenes){for(const event of scene.sounds??[])soundEvents.push({...event,time:offset+Number(event.time??0)});offset+=Number(scene.duration);}
    run('ffmpeg',await buildAudioArgs({silentVideo,output,audio,music,soundEvents,planDir:path.dirname(planPath),duration:timeline.duration}));
    console.log(`\nVideo ready: ${output}`);console.log(run('ffprobe',['-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate','-of','json',output]));
    if(args['keep-frames'])console.log(`Frames retained at ${tempDir}`);else fs.rmSync(tempDir,{recursive:true,force:true});
  }finally{
    if(staticServer) await staticServer.close().catch(()=>{});
    if(chrome)await chrome.close().catch(()=>{});
    if(!args['keep-frames']&&fs.existsSync(tempDir))fs.rmSync(tempDir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e.stack??e);process.exit(1);});
