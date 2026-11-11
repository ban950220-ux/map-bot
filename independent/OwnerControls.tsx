'use client';
import {useEffect} from 'react';
import {clearPublicEntryPending} from './entry-state.mjs';
import InstallStatus from './InstallStatus';
import SessionKeeper from './SessionKeeper';
export default function OwnerControls() {
  useEffect(() => { clearPublicEntryPending(); }, []);
  return <aside style={{padding:'12px',display:'flex',flexWrap:'wrap',alignItems:'center',gap:'12px'}} aria-label="독립 앱 계정"><a href="/install" style={{minHeight:44,display:'inline-flex',alignItems:'center'}}>앱 설치 안내</a><form action="/auth/logout" method="post" onSubmit={() => { window.dispatchEvent(new Event("map-session-logout")); sessionStorage.clear(); }}><button style={{minHeight:44,padding:'8px 16px'}}>로그아웃</button></form><SessionKeeper/><details><summary>다른 기기 로그아웃</summary><form action="/auth/sessions/revoke-others" method="post"><label>MAP 전용 암호 재확인<input name="password" type="password" required maxLength={256} autoComplete="current-password"/></label><button>다른 모든 기기 로그아웃</button></form></details><InstallStatus/></aside>;
}
