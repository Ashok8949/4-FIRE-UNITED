(() => {
  "use strict";
  const API = "https://feature-4fu-notification-admin-dashboard-4fu-automation-worker.4fu-freefire.workers.dev/api/public/news?limit=30";
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const dateLabel = value => { const d=new Date(value); return Number.isNaN(d.getTime())?"Recently":d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}); };
  let timer=null, active=0, ring=null, cards=[], controls=null, paused=false, rotationAngle=0, dragLastX=0, dragLastTime=0, dragVelocity=0, dragging=false, inertiaFrame=0, autoFrame=0, autoLast=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function setRotation(){if(!ring||!cards.length)return;const step=360/cards.length;ring.style.transform="rotateY("+rotationAngle+"deg)";active=((Math.round(-rotationAngle/step)%cards.length)+cards.length)%cards.length;cards.forEach((card,index)=>card.classList.toggle("is-front",index===active));if(controls)controls.querySelector(".fourfu-news-count").textContent=String(active+1).padStart(2,"0")+" / "+String(cards.length).padStart(2,"0");}
  function rotateByCards(dir){if(!cards.length)return;rotationAngle-=dir*(360/cards.length);setRotation();restart();}
  function sizeRing(){if(!ring||!cards.length)return;const mobile=window.innerWidth<650;const width=mobile?260:320;const gap=mobile?34:54;const radius=Math.max(width+gap,(width+gap)/(2*Math.sin(Math.PI/cards.length)));ring.style.setProperty("--ring-radius",radius+"px");cards.forEach(card=>card.style.setProperty("--radius",radius+"px"));}
  function move(dir){rotateByCards(dir);}
  function restart(){cancelAnimationFrame(autoFrame);autoLast=0;if(reduced||paused||cards.length<2)return;const spin=now=>{if(paused)return;const dt=autoLast?Math.min(40,now-autoLast):0;autoLast=now;rotationAngle-=dt*0.012;setRotation();autoFrame=requestAnimationFrame(spin);};autoFrame=requestAnimationFrame(spin);}
  function render(items,grid){
    grid.innerHTML='<div class="fourfu-news-ring"></div>';
    ring=grid.querySelector(".fourfu-news-ring");cards=[];
    items.forEach((item,index)=>{
      const card=document.createElement("article");card.className="fourfu-live-news-card";
      card.style.setProperty("--angle",(index*360/items.length)+"deg");
      card.style.setProperty("--radius","0px");
      const href=/^https?:\/\//i.test(item.url||"")?escapeHtml(item.url):"#";
      card.innerHTML='<div class="fourfu-live-news-meta"><span>'+escapeHtml(item.region||"Global")+'</span><span>'+dateLabel(item.publishedAt)+'</span></div><h3>'+escapeHtml(item.title)+'</h3><p>'+escapeHtml(item.summary||"Open the original report for details.")+'</p><div class="fourfu-live-news-footer"><small>'+escapeHtml(item.sourceName||"Verified source")+'</small>'+(href!=="#"?'<a href="'+href+'" target="_blank" rel="noopener noreferrer">READ SOURCE <i class="fa-solid fa-arrow-up-right-from-square"></i></a>':"")+'</div>';
      ring.appendChild(card);cards.push(card);
    });
    active=0;rotationAngle=0;sizeRing();setRotation();
    controls=grid.parentElement.querySelector(".fourfu-news-controls");
    if(!controls){controls=document.createElement("div");controls.className="fourfu-news-controls";controls.innerHTML='<button type="button" aria-label="Previous news"><i class="fa-solid fa-chevron-left"></i></button><span class="fourfu-news-count" aria-live="polite"></span><button type="button" aria-label="Next news"><i class="fa-solid fa-chevron-right"></i></button>';grid.insertAdjacentElement("afterend",controls);controls.addEventListener("click",e=>{const btn=e.target.closest("button");if(btn)move(btn===controls.firstElementChild?-1:1);});}
    grid.onmouseenter=()=>{paused=true;cancelAnimationFrame(autoFrame);};
    grid.onmouseleave=()=>{paused=false;restart();};
    grid.addEventListener("focusin",()=>{paused=true;clearInterval(timer);});
    grid.addEventListener("focusout",()=>{paused=false;restart();});
    let sx=0;grid.ontouchstart=e=>{sx=e.changedTouches[0].clientX;};grid.ontouchend=e=>{const dx=e.changedTouches[0].clientX-sx;if(Math.abs(dx)>35)move(dx<0?1:-1);};
    grid.onpointerdown=e=>{if(e.pointerType!=="mouse"||e.button!==0)return;cancelAnimationFrame(inertiaFrame);dragging=true;dragLastX=e.clientX;dragLastTime=performance.now();dragVelocity=0;ring.style.transition="none";grid.setPointerCapture?.(e.pointerId);paused=true;clearInterval(timer);grid.style.cursor="grabbing";};
    grid.onpointermove=e=>{if(!dragging||e.pointerType!=="mouse")return;const now=performance.now(),dx=e.clientX-dragLastX,dt=Math.max(1,now-dragLastTime);dragVelocity=(dx/dt)*0.42;dragLastX=e.clientX;dragLastTime=now;rotationAngle+=dx*0.42;setRotation();};
    const finishDrag=()=>{if(!dragging)return;dragging=false;grid.style.cursor="grab";let velocity=Math.max(-2.8,Math.min(2.8,dragVelocity));let previous=performance.now();const coast=now=>{const dt=Math.min(40,now-previous);previous=now;rotationAngle+=velocity*dt;setRotation();velocity*=Math.pow(0.91,dt/16.67);if(Math.abs(velocity)>0.018){inertiaFrame=requestAnimationFrame(coast);}else{ring.style.transition="none";paused=false;restart();}};if(Math.abs(velocity)>0.025){inertiaFrame=requestAnimationFrame(coast);}else{ring.style.transition="none";paused=false;restart();}};
    grid.onpointerup=finishDrag;
    grid.onpointercancel=finishDrag;
    grid.onlostpointercapture=finishDrag;
    grid.style.cursor="grab";
    grid.onwheel=e=>{if(Math.abs(e.deltaY)>3){e.preventDefault();paused=true;cancelAnimationFrame(autoFrame);rotationAngle-=Math.sign(e.deltaY)*Math.min(18,Math.abs(e.deltaY)*0.12);setRotation();restart();} };
    restart();
  }
  async function loadLiveNews(){
    const grid=document.getElementById("fourfu-live-news-grid"),state=document.getElementById("fourfu-live-news-state");if(!grid||!state)return;
    try{const response=await fetch(API,{cache:"no-store",headers:{accept:"application/json"}});if(!response.ok)throw new Error("News feed HTTP "+response.status);const payload=await response.json();const items=Array.isArray(payload.news)?payload.news:[];if(!items.length){state.textContent="Verified Free Fire news will appear here automatically as new reports pass source and AI checks.";grid.innerHTML="";return;}state.textContent="LIVE FEED · Updated "+new Date(payload.updatedAt||Date.now()).toLocaleTimeString("en-IN");render(items,grid);}
    catch(error){console.warn("4FU live newsroom unavailable:",error);state.textContent="Live newsroom is reconnecting. Existing website sections are unaffected.";}
  }
  window.addEventListener("resize",()=>{sizeRing();setRotation();});
  function start(){loadLiveNews();clearInterval(window.__4FU_PUBLIC_NEWS_REFRESH);window.__4FU_PUBLIC_NEWS_REFRESH=setInterval(loadLiveNews,5*60*1000);}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();