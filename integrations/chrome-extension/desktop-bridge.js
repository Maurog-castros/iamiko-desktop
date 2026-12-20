// Desktop bridge is active only while the side panel is open.
// The existing browser agent retains control of its tools and approvals.
const BASE = "http://127.0.0.1:18791/v1/browser";
const STORAGE = "iamikoDesktopPairing";

export function installDesktopBridge({isBusy, start, stop}) {
  const form = document.querySelector("#settingsForm");
  const section = document.createElement("details");
  const title = document.createElement("summary");
  title.textContent = "Desktop";
  const label = document.createElement("label");
  label.textContent = "Código de conexión local";
  const input = document.createElement("input");
  input.type = "password";
  input.autocomplete = "off";
  input.placeholder = "Pega el código de Desktop";
  label.append(input);
  const connect = document.createElement("button");
  connect.type = "button";
  connect.textContent = "Conectar Desktop";
  const disconnect = document.createElement("button");
  disconnect.type = "button";
  disconnect.textContent = "Desconectar Desktop";
  const status = document.createElement("p");
  status.className = "privacy-note";
  status.setAttribute("role", "status");
  status.textContent = "Sin conexión.";
  section.append(title, label, connect, disconnect, status);
  form.insertBefore(section, form.querySelector(".privacy-note"));

  let token = "", active = null, result = null, polling = false, failures = 0;
  async function request(route, payload, key = token) {
    const response = await fetch(BASE + route, {
      method:"POST", headers:{"Authorization":"Bearer " + key,"Content-Type":"application/json"},
      body:JSON.stringify(payload), credentials:"omit", cache:"no-store",
      redirect:"error", signal:AbortSignal.timeout(4000)
    });
    if (!response.ok) {
      const error = new Error("Desktop respondió HTTP " + response.status);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }
  function finish(ok, text) {
    if (!active || result) return;
    result = {jobId:active,ok,text:String(text || "El agente no devolvió texto.").slice(0,32000)};
  }
  function cancel(reason) {
    if (!active) return;
    const wasRunning = !result;
    active = null;
    result = null;
    if (wasRunning) stop(reason);
  }
  async function poll() {
    if (!token || polling) return;
    polling = true;
    const key = token;
    try {
      if (result) {
        try { await request("/result", result, key); }
        catch (error) { if (error.status !== 409) throw error; }
        if (key !== token) return;
        active = null;
        result = null;
      }
      const reply = await request("/poll", {busy:isBusy() || !!active,jobId:active || undefined}, key);
      if (key !== token) return;
      failures = 0;
      status.textContent = active ? "Desktop: tarea en curso." : "Desktop conectado.";
      if (reply.cancelled) {
        cancel("Desktop canceló la tarea. Comprueba si hubo acciones parciales.");
      } else if (reply.job && !active && !isBusy()) {
        active = reply.job.id;
        status.textContent = "Desktop: tarea en curso.";
        if (reply.job.tool) {
          const id=active;
          const live=()=>active===id && key===token;
          executeChromeTool(reply.job.tool,live)
            .catch(error=>({ok:false,error:error.message}))
            .then(data=>{if(live())finish(true,JSON.stringify(data))});
          return;
        }
        try { await start(reply.job.prompt); }
        catch (error) { finish(false,error.message); }
      } else if (reply.job) {
        // A local chat may have started between polling and the claim.
        await request("/result",{jobId:reply.job.id,ok:false,text:"El panel está ocupado."},key);
      }
    } catch (error) {
      if (key !== token) return;
      status.textContent = "Desktop no disponible. Verifica el código y la aplicación.";
      if (++failures >= 3 || error.status === 403) {
        cancel("Se perdió la conexión con Desktop. Comprueba las acciones realizadas.");
      }
      if (error.status === 403) {
        token = "";
        await chrome.storage.session.remove(STORAGE);
      }
    } finally { polling = false; }
  }
  connect.onclick = async () => {
    if (active || polling) return;
    const candidate = input.value.trim();
    if (!/^[a-f0-9]{64}$/.test(candidate)) {
      status.textContent = "Código inválido. Usa /browser conectar en Desktop.";
      return;
    }
    try {
      // A connection check must not claim an unread job.
      await request("/poll",{busy:true},candidate);
      token = candidate;
      input.value = "";
      failures = 0;
      await chrome.storage.session.set({[STORAGE]:token});
      status.textContent = "Desktop conectado.";
    } catch { status.textContent = "No se pudo conectar. Genera un código nuevo en Desktop."; }
  };
  disconnect.onclick = async () => {
    token = "";
    input.value = "";
    cancel("Conexión Desktop desactivada.");
    await chrome.storage.session.remove(STORAGE);
    status.textContent = "Sin conexión.";
  };
  chrome.storage.session.get(STORAGE).then(data => { if (!token) token = data[STORAGE] || ""; }).catch(()=>{});
  setInterval(()=>void poll(),1000);
  return {finish};
}
let target, inventory;
function webTab(tab) {
  return tab.id > 0 && !tab.incognito && /^https?:/.test(tab.url || '') &&
    !/^https?:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)(\/|$)/i.test(tab.url);
}
async function executeChromeTool({turn,name,args}, live) {
  if (name === 'video_sources') {
    const posts=[];
    for(const tab of await chrome.tabs.query({})) {
      if(!webTab(tab) || tab.pendingUrl) continue;
      const url=new URL(tab.url);
      if(url.protocol!=='https:')continue;
      if ((args.sites.includes('Instagram') && url.host==='www.instagram.com' && /^\/(?:reels?|p)\/[\w-]{5,32}\/?$/.test(url.pathname)) ||
          (args.sites.includes('TikTok') && url.host==='www.tiktok.com' && /^\/@[\w.-]+\/video\/\d{10,24}\/?$/.test(url.pathname))) {
        posts.push(url.origin+url.pathname);
      }
    }
    return {ok:true,posts};
  }
  if (name === 'chrome_list_tabs') {
    const all = (await chrome.tabs.query({})).filter(t=>!t.incognito);
    const pages = all.filter(webTab);
    inventory = {turn, urls:new Map()};
    const tabs=[];
    for (const tab of pages) {
      const row={tabId:String(tab.id),windowId:tab.windowId,active:tab.active,
        title:(tab.title||'').slice(0,160),origin:new URL(tab.url).origin};
      if (JSON.stringify([...tabs,row]).length>28000) break;
      tabs.push(row);
      inventory.urls.set(row.tabId,tab.url);
    }
    return {ok:true,tabs,total:pages.length,protectedCount:all.length-pages.length,truncated:tabs.length<pages.length};
  }
  if (name === 'chrome_select_tab') {
    if (inventory?.turn!==turn || !inventory.urls.has(args.tabId)) throw Error('Vuelve a listar las pestañas.');
    const tab=await chrome.tabs.get(Number(args.tabId));
    if (!webTab(tab) || tab.pendingUrl || tab.url!==inventory.urls.get(args.tabId)) throw Error('La pestaña cambió.');
    target={turn,id:tab.id,selected:true,expected:tab.url};
    return {ok:true,tabId:args.tabId,title:tab.title};
  }
  if (target?.turn !== turn) {
    const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
    if (!tab || !webTab(tab)) throw Error('Selecciona una pestaña web con chrome_list_tabs.');
    target={turn,id:tab.id};
  }
  const tab=await chrome.tabs.get(target.id);
  if (!webTab(tab) || (!target.selected && !tab.active) || tab.pendingUrl ||
      (target.expected && target.expected!==tab.url)) throw Error('La pestaña cambió.');
  const action=name.replace(/^chrome_/,"");
  if (!["inspect","observe","click","fill","scroll","navigate"].includes(action)) throw Error("Acción desconocida.");
  if (action==="observe") {
    // Desktop reads the result of an approved action. It keeps inspected controls untouched.
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:["content/content-script.js"]});
    if(!live())throw Error("Tarea cancelada.");
    return chrome.tabs.sendMessage(tab.id,{type:"IAMIKO_TOOL",name:"observe_result",args:{}},{frameId:0});
  }
  const element=target.elements?.find(e=>e.id===args.elementId);
  if (["click","fill"].includes(action) && (!element || target.url!==tab.url)) throw Error("Inspecciona primero el control.");
  if (action!=="inspect") {
    const approved=await new Promise(resolve=>{
      const box=document.createElement("dialog");
      const details=document.createElement("pre");
      details.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;max-height:50vh;overflow:auto";
      details.textContent=JSON.stringify({action,tabId:tab.id,title:tab.title,page:tab.url,control:element?.text,...args},null,2);
      box.append(details);
      for(const choice of ["Rechazar","Aprobar una vez"]){
        const button=document.createElement("button");
        button.textContent=choice;
        button.onclick=()=>box.close(choice);
        box.append(button);
      }
      const timer=setInterval(()=>{if(!live())box.close()},300);
      box.onclose=()=>{clearInterval(timer);box.remove();resolve(box.returnValue==="Aprobar una vez")};
      document.body.append(box);
      box.showModal();
    });
    if(!approved)return {ok:false,denied:true};
  }
  const current=await chrome.tabs.get(tab.id);
  if (!live() || (!target.selected && !current.active) || current.url!==tab.url || current.pendingUrl) throw Error("La pestaña cambió o se canceló.");
  if(action==="navigate"){
    const url=new URL(args.url);
    if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw Error("URL inválida.");
    target.elements=[];
    target.expected=target.documentId=undefined;
    await chrome.tabs.update(tab.id,{url:url.href});
    for(let i=0;i<60;i++){
      await new Promise(r=>setTimeout(r,200));
      const next=await chrome.tabs.get(tab.id);
      if(next.status==="complete"&&!next.pendingUrl)return {ok:true,url:next.url};
    }
    throw Error("Carga pendiente. Verifica antes de repetir.");
  }
  if(action==="inspect"){
    const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:["content/content-script.js"]});
    target.documentId=frame.documentId;
  }
  if(!live())throw Error("Tarea cancelada.");
  const result=await chrome.tabs.sendMessage(tab.id,{
    type:"IAMIKO_TOOL",name:action==="inspect"?"inspect_page":action,args,blockDelete:!!target.deleted
  },target.documentId?{documentId:target.documentId}:{frameId:0});
  if(action==="inspect" && result.ok){
    target.url=result.url;
    target.elements=result.elements.map(({id,text,tag,type})=>({id,text,tag,type}));
    result.elements=target.elements;
    while(JSON.stringify(result).length>29000 && result.elements.length)result.elements.pop();
  } else if(action==="click"||action==="fill"){
    target.elements=[];
    target.expected=target.documentId=undefined;
    if(result.destructive)target.deleted=true;
  }
  return result;
}
