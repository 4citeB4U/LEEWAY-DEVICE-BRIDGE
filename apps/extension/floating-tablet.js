/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE_BRIDGE.BROWSER_EXTENSION
TAG: LEEWAY.EXTENSION.V2.FLOATING.TABLET
5WH:
WHAT = Show a bounded user control surface for an enrolled Device Bridge native host.
WHY = Require visible human interaction before any content leaves the tab.
WHO = Creator-authorized Device Bridge contributors.
WHERE = apps/extension/floating-tablet.js.
WHEN = 2026-11-16.
HOW = One closed-shadow, accessible panel with connect, share-selection, disconnect and close.
LICENSE = Existing repository terms; no new license asserted.
*/
(function (scope) {
  'use strict';
  if (scope.__LEEWAY_TABLET_V2__) { scope.__LEEWAY_TABLET_V2__.remove(); scope.__LEEWAY_TABLET_V2__ = null; return; }
  if (!scope.LeewayExtensionV2 || !scope.__LEEWAY_COURIER_V2__) return;
  const document = scope.document;
  const host = document.createElement('div');
  host.setAttribute('data-leeway-extension-v2', '');
  Object.assign(host.style, { position:'fixed', right:'16px', bottom:'16px', zIndex:'2147483647' });
  const root = host.attachShadow({ mode:'closed' });
  const styles = document.createElement('style');
  styles.textContent = `:host{all:initial}section{width:320px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:16px;background:#101827;color:#f4f6fa;font:14px/1.45 system-ui,sans-serif;border:1px solid #5d6c85;border-radius:14px;box-shadow:0 10px 35px #0008}h2{font:600 16px system-ui;margin:0 0 8px}p{margin:6px 0 12px}button,input{border:1px solid #92aac7;background:#253551;color:#fff;border-radius:7px;padding:7px 10px;cursor:pointer;margin:3px}input{width:calc(100% - 12px);box-sizing:border-box;cursor:text}button:hover,button:focus-visible{background:#3d5376}button:focus-visible,input:focus-visible{outline:3px solid #fff}small{display:block;color:#c8d4e7}#status{min-height:36px;overflow-wrap:anywhere}#close{float:right}#preview{display:none;max-width:100%;margin-top:8px;border:1px solid #5d6c85;border-radius:6px}`;
  const panel = document.createElement('section'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'LeeWay Agent Tablet connection');
  const close = document.createElement('button'); close.textContent = 'Close'; close.id = 'close'; close.setAttribute('aria-label','Close LeeWay panel');
  const title = document.createElement('h2'); title.textContent = 'LeeWay Agent Tablet';
  const context = document.createElement('small'); context.textContent = 'Device Bridge / authenticated native host';
  const status = document.createElement('p'); status.id = 'status'; status.setAttribute('role','status'); status.textContent = 'Not connected';
  const connect = document.createElement('button'); connect.textContent = 'Connect';
  const share = document.createElement('button'); share.textContent = 'Share selected text';
  const disconnect = document.createElement('button'); disconnect.textContent = 'Disconnect';
  const browser = document.createElement('small'); browser.textContent = 'Browser actions are explicit and local to this tab.';
  const url = document.createElement('input'); url.type = 'url'; url.placeholder = 'https://example.com'; url.setAttribute('aria-label','Navigation URL');
  const navigate = document.createElement('button'); navigate.textContent = 'Navigate';
  const copySelection = document.createElement('button'); copySelection.textContent = 'Copy selection';
  const copyPage = document.createElement('button'); copyPage.textContent = 'Copy page text';
  const screenshot = document.createElement('button'); screenshot.textContent = 'Capture visible page';
  const bookmark = document.createElement('button'); bookmark.textContent = 'Bookmark page';
  const selector = document.createElement('input'); selector.placeholder = 'CSS selector (approval required)'; selector.setAttribute('aria-label','CSS selector');
  const arm = document.createElement('button'); arm.textContent = 'Approve browser session';
  const revoke = document.createElement('button'); revoke.textContent = 'Revoke browser approval';
  const clickVisible = document.createElement('button'); clickVisible.textContent = 'Click visible element';
  const readElement = document.createElement('button'); readElement.textContent = 'Read selected element';
  const scrollDown = document.createElement('button'); scrollDown.textContent = 'Scroll down';
  const scrollUp = document.createElement('button'); scrollUp.textContent = 'Scroll up';
  const openTab = document.createElement('button'); openTab.textContent = 'Open URL in new tab';
  const preview = document.createElement('img'); preview.id = 'preview'; preview.alt = 'Captured visible page';
  const hint = document.createElement('small'); hint.textContent = 'Nothing is monitored or transmitted without an explicit button press.';
  panel.append(close,title,context,status,connect,share,disconnect,browser,url,navigate,copySelection,copyPage,screenshot,bookmark,selector,arm,revoke,clickVisible,readElement,scrollUp,scrollDown,openTab,preview,hint); root.append(styles,panel);
  document.documentElement.appendChild(host);
  scope.__LEEWAY_TABLET_V2__ = host;
  function send(type,payload) {
    return scope.LeewayExtensionV2.call('runtime.sendMessage',{type,payload});
  }
  function show(text) { status.textContent = text; }
  function outcome(response,success) {
    if (response?.ok) show(success);
    else show(response?.error || 'Request denied');
  }
  async function browserAction(action, extra = {}) {
    const response = await send('LEEWAY_V2_BROWSER_ACTION',{action,operationId:crypto.randomUUID(),...extra});
    if (!response?.ok) throw new Error(response?.error || 'Browser action denied');
    return response.result;
  }
  async function approveSession() { const response = await send('LEEWAY_V2_APPROVE_BROWSER_SESSION',{}); if (!response?.ok) throw new Error(response?.error || 'Approval unavailable'); show('Browser session approved for 12 hours.'); }
  async function copyResult(action, extra = {}) {
    show(action === 'read_page' ? 'Reading page text…' : 'Reading selection…');
    const result = await browserAction(action, extra);
    await navigator.clipboard.writeText(result.text);
    show(result.truncated ? 'Copied bounded page text (truncated at 256 KiB).' : 'Copied to clipboard.');
  }
  close.addEventListener('click',()=>{host.remove();scope.__LEEWAY_TABLET_V2__=null;});
  connect.addEventListener('click',async()=>{show('Connecting to enrolled native host…');try{outcome(await send('LEEWAY_V2_CONNECT'),'Host session authenticated');}catch(e){show(String(e.message||e));}});
  disconnect.addEventListener('click',async()=>{try{outcome(await send('LEEWAY_V2_DISCONNECT'),'Disconnected');}catch(e){show(String(e.message||e));}});
  share.addEventListener('click',async()=>{
    let payload;
    try{payload=scope.__LEEWAY_COURIER_V2__.selectedExcerpt();}
    catch(e){show('Select text on this page before sharing.');return;}
    show('Submitting selected text…');
    try{outcome(await send('LEEWAY_V2_SHARE_SELECTION',payload),'Native host acknowledged receipt (not a Veritas verdict)');}
    catch(e){show(String(e.message||e));}
  });
  navigate.addEventListener('click',async()=>{try{show('Navigating…');const result=await browserAction('navigate',{url:url.value.trim()});show(`Navigated to ${result.url}`);}catch(e){show(String(e.message||e));}});
  copySelection.addEventListener('click',()=>copyResult('read_selection').catch(e=>show(String(e.message||e))));
  copyPage.addEventListener('click',()=>copyResult('read_page').catch(e=>show(String(e.message||e))));
  screenshot.addEventListener('click',async()=>{try{show('Capturing visible page…');const result=await browserAction('capture_visible');preview.src=result.dataUrl;preview.style.display='block';show('Visible page captured locally.');}catch(e){show(String(e.message||e));}});
  bookmark.addEventListener('click',async()=>{try{show('Creating bookmark…');await browserAction('bookmark');show('Bookmark created.');}catch(e){show(String(e.message||e));}});
  arm.addEventListener('click',()=>approveSession().catch(e=>show(String(e.message||e))));
  revoke.addEventListener('click',async()=>{const response=await send('LEEWAY_V2_REVOKE_BROWSER_SESSION',{});show(response?.ok?'Browser approval revoked.':(response?.error||'Revoke failed'));});
  clickVisible.addEventListener('click',async()=>{try{show('Clicking approved visible element…');const result=await browserAction('click_visible',{selector:selector.value});show(`Clicked ${result.result?.tag || 'element'}.`);}catch(e){show(String(e.message||e));}});
  readElement.addEventListener('click',()=>copyResult('read_element',{selector:selector.value}).catch(e=>show(String(e.message||e))));
  scrollUp.addEventListener('click',()=>browserAction('scroll_viewport',{direction:'up',amount:600}).then(()=>show('Scrolled up.')).catch(e=>show(String(e.message||e))));
  scrollDown.addEventListener('click',()=>browserAction('scroll_viewport',{direction:'down',amount:600}).then(()=>show('Scrolled down.')).catch(e=>show(String(e.message||e))));
  openTab.addEventListener('click',async()=>{try{show('Opening approved URL…');const result=await browserAction('open_tab',{url:url.value.trim()});show(`Opened ${result.url}`);}catch(e){show(String(e.message||e));}});
  send('LEEWAY_V2_STATUS').then(r=>{if(r?.ok)show(r.result.connected?'Connected to native host':'Not connected');},()=>{});
})(typeof window !== 'undefined' ? window : globalThis);
