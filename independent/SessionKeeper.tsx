'use client';
import {useEffect,useState} from 'react';
import {startSessionActivity} from './session-activity.mjs';
export default function SessionKeeper(){
 const [state,setState]=useState('로그인 유지 확인 중');
 useEffect(()=>startSessionActivity({target:window,document,
  request:async()=>{
   const r=await fetch('/auth/session/refresh',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error'});
   const hint:unknown=r.ok?await r.json():{};
   const data=typeof hint==='object'&&hint!==null?hint as {renewable?:unknown;refreshAfterMs?:unknown}:{};
   return {status:r.status,ok:r.ok,renewable:typeof data.renewable==='boolean'?data.renewable:undefined,refreshAfterMs:typeof data.refreshAfterMs==='number'?data.refreshAfterMs:undefined};
  },
  onState:(value:string)=>setState(value==='active'?'현재 로그인 유효':value==='expired'?'로그인 시간이 끝났습니다. 다시 로그인해 주세요.':'로그인 유지 확인 불가. 연결 상태를 확인해 주세요.')
 }),[]);
 return <p role="status">{state}</p>;
}
