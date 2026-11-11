// Public installer: no form/credential/cookie reads. Clear only our non-secret entry-loop marker.
import {entryResetScript} from './entry-state.mjs';
export const loginPwaScript = `${entryResetScript}
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js', {scope: '/', updateViaCache: 'none'})
    .then(() => { document.getElementById('pwa-status').textContent = '설치 준비 등록 완료. 설치 제공 여부는 브라우저 메뉴에서 확인하세요.'; })
    .catch(() => { document.getElementById('pwa-status').textContent = '설치 준비 등록 실패. 연결과 브라우저의 사이트 권한을 확인하세요.'; });
}`;
export const loginPwaCsp = "default-src 'none'; style-src 'unsafe-inline'; manifest-src 'self'; img-src 'self'; worker-src 'self'; script-src 'sha256-5W2CoSGmf0+obookH3NdWP0LNCtkvdJWym/+uxsQTWM='; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
