// No operating default. A separately approved explicit configuration is required.
export const MAX_SESSIONS=16;
const maximumMs=5*365*86400000; // technical validation bound, not a selected lifetime
const int=n=>Number.isSafeInteger(n)&&n>0;
export function validPolicy(p){return p&&typeof p==='object'&&!Array.isArray(p)&&
 Object.keys(p).every(k=>['id','idleMs','absoluteMs','renewEveryMs'].includes(k))&&/^[a-z0-9][a-z0-9-]{2,63}$/.test(p.id||'')&&
 [p.idleMs,p.absoluteMs,p.renewEveryMs].every(int)&&p.idleMs>=60000&&p.absoluteMs>=p.idleMs&&p.absoluteMs<=maximumMs&&p.renewEveryMs>=1000&&p.renewEveryMs<=p.idleMs/2;}
export function readSessionPolicy(env){try{const p=JSON.parse(env.MAP_SESSION_POLICY);return validPolicy(p)?Object.freeze({...p}):null;}catch{return null;}}
export function samePolicy(a,b){return validPolicy(a)&&validPolicy(b)&&['id','idleMs','absoluteMs','renewEveryMs'].every(k=>a[k]===b[k]);}
export function validSession(s){
 if(!s||!/^[a-f0-9]{64}$/.test(s.key||'')||!int(s.expires))return false;
 if(s.kind==='legacy-v1')return Object.keys(s).every(k=>['kind','key','expires'].includes(k));
 return s.kind==='rolling-v2'&&validPolicy(s.policy)&&[s.issuedAt,s.renewedAt,s.absoluteExpires].every(int)&&
  s.renewedAt>=s.issuedAt&&s.renewedAt<s.absoluteExpires&&s.absoluteExpires===s.issuedAt+s.policy.absoluteMs&&
  s.expires===Math.min(s.renewedAt+s.policy.idleMs,s.absoluteExpires);
}
export function newSession(key,now,policy){if(!validPolicy(policy))throw Error('Explicit session policy required');return {kind:'rolling-v2',policy:{...policy},key,issuedAt:now,renewedAt:now,absoluteExpires:now+policy.absoluteMs,expires:now+policy.idleMs};}
export function renewSession(s,now,policy){
 if(s.kind!=='rolling-v2'||!samePolicy(s.policy,policy)||now<s.renewedAt+policy.renewEveryMs||now>=s.expires)return false;
 const expires=Math.min(now+policy.idleMs,s.absoluteExpires);if(expires<=s.expires)return false;
 s.renewedAt=now;s.expires=expires;return true;
}
export function cookieSeconds(expires,now,limitMs){
 const seconds=Math.floor((expires-now)/1000);
 return int(expires)&&int(limitMs)&&limitMs<=maximumMs&&seconds>0&&seconds<=limitMs/1000?seconds:null;
}
