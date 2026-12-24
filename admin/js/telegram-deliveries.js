/* Telegram admin UI uses a Firebase callable; Worker credentials never enter the browser. */
const itemHost=document.getElementById("items"),filter=document.getElementById("filter");
const callable=firebase.app().functions("asia-south1").httpsCallable("telegramAdminGateway");
let rows=[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function dateValue(v){if(!v)return "—";const d=new Date(v);return isNaN(d.getTime())?"—":d.toLocaleString();}
async function callGateway(data){const result=await callable(data);return result.data||{};}
async function refreshDeliveries(){
 itemHost.innerHTML='<div class="empty">Loading delivery history…</div>';
 try{
  const [statusResult,listResult]=await Promise.all([callGateway({action:"status"}),callGateway({action:"list",status:filter.value,limit:100})]);
  const counts=statusResult.deliveries||{};
  document.getElementById("total").textContent=Object.values(counts).reduce((sum,n)=>sum+Number(n||0),0);
  document.getElementById("sent").textContent=Number(counts.sent||0);
  document.getElementById("processing").textContent=Number(counts.processing||0);
  document.getElementById("failed").textContent=Number(counts.failed||0);
  const enabled=statusResult.enabled===true,configured=statusResult.configured===true;
  document.getElementById("serviceStatus").textContent="Telegram live delivery: "+(enabled?"ENABLED":"DISABLED")+" · Credentials: "+(configured?"configured":"not configured")+". Manual dispatch only sends alerts currently due and approved.";
  rows=Array.isArray(listResult.deliveries)?listResult.deliveries:[];
  document.getElementById("updated").textContent="Updated "+new Date().toLocaleTimeString();
  render();
 }catch(e){
  console.error("Telegram admin gateway failed",e);
  itemHost.innerHTML='<div class="empty">Unable to load Worker delivery records. '+esc(e.message||"Check administrator access and gateway configuration.")+'</div>';
  document.getElementById("serviceStatus").textContent="Gateway unavailable or administrator access denied.";
  ["total","sent","processing","failed"].forEach(id=>document.getElementById(id).textContent="—");
 }
}
function render(){
 if(!rows.length){itemHost.innerHTML='<div class="empty">No delivery records for this status.</div>';return;}
 itemHost.innerHTML=rows.map(x=>{
  const id=Number(x.id),status=String(x.status||"pending").toLowerCase();
  const retry=status==="failed"&&Number.isSafeInteger(id)&&id>0?'<button type="button" class="retry" data-id="'+id+'">Queue retry</button>':"";
  return '<article class="card"><div><strong>'+esc(x.alert_id?"Tournament alert #"+x.alert_id:"Telegram delivery #"+id)+'</strong><small>Attempts: '+Number(x.attempts||0)+' · Updated: '+esc(dateValue(x.updated_at))+'</small>'+(x.last_error?'<small>Last error: '+esc(x.last_error)+'</small>':'')+(x.telegram_message_id?'<small>Telegram message reference: '+esc(x.telegram_message_id)+'</small>':'')+'</div><div><span class="pill '+esc(status)+'">'+esc(status)+'</span> '+retry+'</div></article>';
 }).join("");
 itemHost.querySelectorAll(".retry").forEach(button=>button.addEventListener("click",async()=>{
  const id=Number(button.dataset.id);
  if(!confirm("Queue this failed delivery for retry? This does not send immediately."))return;
  button.disabled=true;
  try{await callGateway({action:"retry",deliveryId:id});await refreshDeliveries();}
  catch(e){alert("Retry could not be queued: "+(e.message||"Unknown error"));button.disabled=false;}
 }));
}
document.getElementById("refresh").addEventListener("click",refreshDeliveries);
filter.addEventListener("change",refreshDeliveries);
document.getElementById("dispatch").addEventListener("click",async()=>{
 if(!confirm("Dispatch all currently due, approved Telegram alerts? This can send real Telegram messages."))return;
 const button=document.getElementById("dispatch");button.disabled=true;
 try{const result=await callGateway({action:"dispatch",confirm:true});alert("Dispatch finished. Sent: "+Number(result.sent||0)+", failed: "+Number(result.failed||0)+".");await refreshDeliveries();}
 catch(e){alert("Dispatch blocked or failed: "+(e.message||"Unknown error"));}finally{button.disabled=false;}
});
refreshDeliveries();
