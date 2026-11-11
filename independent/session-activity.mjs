// In-memory scheduling only. Never read/store a token, cookie or password.
export function startSessionActivity({target,document,request,now=Date.now,setTimer=setInterval,clearTimer=clearInterval,onState=state=>{void state;}}){
 let stopped=false,busy=false,lastAttempt=-Infinity,lastActivity=-Infinity,nextAllowedAt=-Infinity,version=0;
 const period=300000;
 async function tick(){
  if(stopped||busy||document.visibilityState!=='visible'||now()-lastActivity>period||now()-lastAttempt<period||now()<nextAllowedAt)return;
  busy=true;lastAttempt=now();const current=version;
  try{const r=await request();if(stopped||current!==version)return;if(r.status===401){stop();onState('expired');}else{
   if(r.ok){if(r.renewable===false)nextAllowedAt=Infinity;
    else if(Number.isSafeInteger(r.refreshAfterMs)&&r.refreshAfterMs>0&&r.refreshAfterMs<=5*365*86400000)nextAllowedAt=now()+Math.max(period,r.refreshAfterMs);}
   onState(r.ok?'active':'unavailable');}}
  catch{if(!stopped&&current===version)onState('unavailable');}
  finally{busy=false;}
 }
 function activity(){lastActivity=now();void tick();}
 function visible(){if(document.visibilityState==='visible')activity();}
 function stop(){stopped=true;version++;clearTimer(timer);for(const type of ['pointerdown','keydown','touchstart'])target.removeEventListener(type,activity);document.removeEventListener('visibilitychange',visible);target.removeEventListener('map-session-logout',stop);}
 for(const type of ['pointerdown','keydown','touchstart'])target.addEventListener(type,activity,{passive:true});
 document.addEventListener('visibilitychange',visible);target.addEventListener('map-session-logout',stop);
 const timer=setTimer(()=>{void tick();},period);visible();return stop;
}
