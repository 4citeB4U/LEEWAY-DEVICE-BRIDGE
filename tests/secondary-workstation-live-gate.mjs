const BASE=process.env.DEVICE_BRIDGE_URL||'https://4citeb4u.github.io/LEEWAY-DEVICE-BRIDGE/docs/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

async function fetchText(path){
  const url=BASE+path;
  const r=await fetch(url,{redirect:'error',cache:'no-store'});
  return {url,r,text:await r.text()};
}
async function waitFor(path,needles,{attempts=30,delayMs=10000}={}){
  let last=null;
  for(let i=1;i<=attempts;i++){
    last=await fetchText(path);
    const ok=last.r.ok&&needles.every(n=>last.text.includes(n));
    console.log(JSON.stringify({attempt:i,url:last.url,status:last.r.status,bytes:last.text.length,ok}));
    if(ok)return last;
    if(i<attempts)await sleep(delayMs);
  }
  for(const n of needles)if(!last?.text.includes(n))console.error('CONTENT_FAIL',last?.url,n);
  throw new Error('LIVE_CONTENT_NOT_PROPAGATED:'+path);
}

let failed=false;
try{
  // Verify the public V2 entry, not merely the existing workstation page.
  await waitFor('../',[
    'LEEWAY-DEVICE-BRIDGE-V2-PUBLIC-ENTRY',
    'DEVICE BRIDGE V2',
    'INDUSTRUES',
    'data:image/webp;base64,',
    'Native installation is not yet enabled.',
    "dataset.leewayControls='ready'",
    'Run browser diagnostics',
    'Check package availability',
    'Copy setup link',
    'No debug or unapproved APK will be offered'
  ]);
  // PRIMARY: device-neutral workstation/PWA
  await waitFor('',[
    'LeeWay Device-Neutral Workstation',
    'OPEN APPLE CLOUD WORKSTATION',
    'OPEN ANDROID REMOTE WORKSTATION',
    'GitHub Codespaces',
    'editor, terminal, Git, Node, and GitHub CLI development environment'
  ]);
  await waitFor('manifest.webmanifest',[
    'LeeWay Device-Neutral Workstation',
    'standalone',
    'leeway-official-logo-192.png',
    'leeway-official-logo-512.png'
  ]);
  for(const icon of ['icons/leeway-official-logo-192.png','icons/leeway-official-logo-512.png']){
    const r=await fetch(BASE+icon,{method:'HEAD',redirect:'error',cache:'no-store'});
    console.log(JSON.stringify({icon,status:r.status,contentLength:r.headers.get('content-length')}));
    if(!r.ok)throw new Error('PWA_ICON_FAIL:'+icon+':'+r.status);
  }
  const sw=await fetch(BASE+'sw.js',{cache:'no-store'});
  console.log(JSON.stringify({serviceWorkerStatus:sw.status}));
  if(!sw.ok)throw new Error('SERVICE_WORKER_FAIL:'+sw.status);

  // OPTIONAL: Android native extension must not block base workstation
  const pkg=await waitFor('package-manifest.json',[
    'android-latest-debug',
    'QUALIFIED_ARTIFACT_OWNER_INSTALL_REQUIRED',
    '"nativeVerification": true',
    '"githubActionsQualification"',
    '"state": "VERIFIED"'
  ]);
  console.log('OPTIONAL_ANDROID_EXTENSION=AVAILABLE');
}catch(e){
  console.error(e?.stack||e);
  failed=true;
}
if(failed)process.exit(1);
console.log('LEEWAY_DEVICE_NEUTRAL_WORKSTATION_LIVE_GATE=PASS');
