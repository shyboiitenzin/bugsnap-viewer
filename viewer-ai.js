// "Send to AI agent" split button for the BugSnap report page.
import{t as t0,r as r0}from"./chunks/jsx-runtime-GOEfWRSP.js";
import{AGENTS,planFor,buildPrompt}from"./agent-prompt.js";

const jsx=t0(),React=r0();
const{useState,useEffect,useRef}=React;
const h=(type,props,...kids)=>kids.length?jsx.jsxs(type,{...props,children:kids.flat()}):jsx.jsx(type,{...props});

const LS_AGENT="bugsnap-agent",LS_CWD="bugsnap-cwd";
const store={
  get:k=>{try{return localStorage.getItem(k)}catch{return null}},
  set:(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}},
};

// Copies synchronously (so it still works right before we open another window/app).
function copyText(text){
  let ok=false;
  try{
    const ta=document.createElement("textarea");
    ta.value=text;ta.setAttribute("readonly","");
    ta.style.cssText="position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);ta.select();
    ok=document.execCommand("copy");
    ta.remove();
  }catch{}
  try{navigator.clipboard&&navigator.clipboard.writeText(text).catch(()=>{})}catch{}
  return ok;
}

// Custom-scheme links give no success signal. If the page never loses focus, the app probably did not open.
function openDeepLink(url,onNoResponse){
  let left=false;
  const mark=()=>{left=true};
  window.addEventListener("blur",mark,{once:true});
  document.addEventListener("visibilitychange",mark,{once:true});
  setTimeout(()=>{window.removeEventListener("blur",mark);document.removeEventListener("visibilitychange",mark);if(!left)onNoResponse()},2000);
  window.location.href=url;
}

const badge=(a)=>h("span",{className:"flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-bold text-zinc-600","aria-hidden":"true"},a.icon);

export function AgentMenu({report}){
  const[open,setOpen]=useState(false);
  const[agentId,setAgentId]=useState(()=>AGENTS.some(a=>a.id===store.get(LS_AGENT))?store.get(LS_AGENT):"claude");
  const[note,setNote]=useState(null);       // {tone:"ok"|"warn", text}
  const[showPrompt,setShowPrompt]=useState(false);
  const[promptText,setPromptText]=useState("");
  const box=useRef(null);
  const link=location.href;
  const agent=AGENTS.find(a=>a.id===agentId)||AGENTS[0];

  useEffect(()=>{
    if(!open)return;
    const down=e=>{box.current&&!box.current.contains(e.target)&&setOpen(false)};
    const key=e=>{e.key==="Escape"&&setOpen(false)};
    document.addEventListener("mousedown",down);document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("mousedown",down);document.removeEventListener("keydown",key)};
  },[open]);

  const finishCopy=(text,msg)=>{
    setPromptText(text);
    const ok=copyText(text);
    setNote(ok?{tone:"ok",text:msg}:{tone:"warn",text:"Could not copy automatically. Select the prompt below and copy it."});
    setShowPrompt(!ok);
  };

  const send=(id)=>{
    setOpen(false);
    if(id==="copy"){finishCopy(buildPrompt(report,link,0),"Prompt copied. Paste it into your AI agent.");return}
    setAgentId(id);store.set(LS_AGENT,id);
    const cwd=id==="claude-code"?store.get(LS_CWD)||"":"";
    let plan;
    try{plan=planFor(id,report,link,{cwd})}catch{finishCopy(buildPrompt(report,link,0),"Could not prepare the link. The prompt was copied instead.");return}
    // Always copy first: it is the safety net if the agent opens empty, is not installed, or ignores the link.
    const copied=copyText(plan.full);
    setPromptText(plan.full);setShowPrompt(!copied);
    const name=plan.name;
    const base=copied?"Prompt copied to your clipboard. ":"";
    const media=report.meta&&(report.meta.fileWebUrl||report.meta.fileUrl)?"":" Note: this report has no media link to include.";
    try{
      if(plan.mode==="web"){
        const w=window.open(plan.url,"_blank","noopener");
        if(!w)setNote({tone:"warn",text:`${base}Your browser blocked the new tab. Allow pop-ups for this page, or paste the prompt into ${name}.`});
        else setNote({tone:"ok",text:`Opening ${name}. ${base}${id==="chatgpt"?"If the message box is empty, paste it.":"Press Enter to send."}${media}`});
      }else{
        setNote({tone:"ok",text:`Opening ${name}… ${base}`});
        openDeepLink(plan.url,()=>setNote({tone:"warn",text:id==="claude-code"
          ?`Claude Code did not open. Its link handler is registered the first time you send a prompt in an interactive "claude" session. ${base}Or paste the prompt into your terminal.`
          :`${name} did not open. It may not be installed on this computer. ${base}Paste it into ${name} manually.`}));
      }
    }catch{
      setNote({tone:"warn",text:`Could not open ${name}. ${base}Paste the prompt into ${name} manually.`});setShowPrompt(true);
    }
  };

  const setFolder=()=>{
    setOpen(false);
    const cur=store.get(LS_CWD)||"";
    const v=window.prompt("Project folder for Claude Code (absolute path, e.g. /Users/you/my-app).\nLeave empty to open in your home folder.",cur);
    if(v!==null){store.set(LS_CWD,v.trim());setNote({tone:"ok",text:v.trim()?`Claude Code will open in ${v.trim()}.`:"Claude Code will open in your home folder."})}
  };

  const item="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-zinc-50";
  return h("div",{ref:box,className:"relative ml-auto"},
    h("div",{className:"flex"},
      h("button",{type:"button",onClick:()=>send(agentId),className:"flex items-center gap-2 rounded-l-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold hover:bg-zinc-50"},"Send to "+agent.short),
      h("button",{type:"button","aria-label":"Choose AI agent","aria-haspopup":"menu","aria-expanded":open,onClick:()=>setOpen(o=>!o),className:"rounded-r-lg border border-l-0 border-zinc-300 px-2 py-1.5 text-sm hover:bg-zinc-50"},"▾")),
    open?h("div",{role:"menu",className:"absolute right-0 z-50 mt-2 w-72 rounded-xl border border-zinc-200 bg-white py-1 shadow-lg"},
      AGENTS.map(a=>h("button",{key:a.id,type:"button",role:"menuitem",onClick:()=>send(a.id),className:item},
        badge(a),h("span",{className:"flex-1 font-medium"},a.label+(a.id===agentId?" ✓":"")),h("span",{className:"text-xs text-zinc-500"},a.env))),
      h("div",{className:"my-1 border-t border-zinc-200"}),
      h("button",{type:"button",role:"menuitem",onClick:()=>send("copy"),className:item},h("span",{className:"flex-1 font-medium"},"Copy prompt")),
      h("button",{type:"button",role:"menuitem",onClick:setFolder,className:item+" text-zinc-600"},h("span",{className:"flex-1"},"Set Claude Code project folder…"))):null,
    note?h("div",{role:"status","aria-live":"polite",className:"absolute right-0 z-40 mt-2 w-96 max-w-[90vw] rounded-lg border p-3 text-xs shadow-lg "+(note.tone==="ok"?"border-green-200 bg-green-50 text-green-900":"border-amber-200 bg-amber-50 text-amber-900")},
      h("p",null,note.text),
      h("div",{className:"mt-2 flex gap-3"},
        h("button",{type:"button",className:"font-semibold underline",onClick:()=>setShowPrompt(s=>!s)},showPrompt?"Hide prompt":"Show prompt"),
        h("button",{type:"button",className:"underline",onClick:()=>{setNote(null);setShowPrompt(false)}},"Dismiss")),
      showPrompt?h("textarea",{readOnly:true,value:promptText,onFocus:e=>e.target.select(),className:"mt-2 h-48 w-full rounded border border-zinc-300 bg-white p-2 font-mono text-xs text-zinc-800"}):null):null);
}
