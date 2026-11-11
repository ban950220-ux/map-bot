'use client';
import { useEffect, useRef, useState } from 'react';
import { expectedSwVersion, probeControllerVersion } from './sw-version.mjs';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>;
};

export default function InstallStatus() {
  const deferred = useRef<InstallPrompt | null>(null);
  const [available, setAvailable] = useState(false);
  const [message, setMessage] = useState('설치 이벤트 대기 중. 이벤트가 없어도 설치 불가로 판정하지 않습니다. 브라우저 메뉴도 확인하세요.');
  const [worker, setWorker] = useState('설치 준비 확인 중');
  const [workerVersion, setWorkerVersion] = useState('제어 SW 버전은 아직 확인하지 않았습니다.');
  useEffect(() => {
    let mounted = true;
    const updateWorker = () => {
      if (mounted) setWorker(navigator.serviceWorker.controller ? '서비스 워커 제어 중' : '등록 완료, 페이지 제어 대기 중');
      if (mounted) setWorkerVersion('제어 상태가 바뀌었습니다. 제어 SW 버전을 확인하세요.');
    };
    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (!window.isSecureContext) return;
      deferred.current = event as InstallPrompt;
      setAvailable(true);
      setMessage('브라우저가 설치를 제안했습니다. 앱 설치 버튼을 눌러 진행하세요.');
    };
    const onInstalled = () => {
      deferred.current = null;
      setAvailable(false);
      setMessage('이 브라우저에서 설치 완료 이벤트를 받았습니다. 홈 화면에서 앱을 열어 별도 창 실행을 확인하세요.');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.addEventListener('controllerchange', updateWorker);
      navigator.serviceWorker.register('/sw.js', {scope:'/', updateViaCache:'none'})
        .then(updateWorker)
        .catch(() => { if (mounted) setWorker('서비스 워커 등록 실패. 연결과 사이트 권한을 확인하세요.'); });
    } else {
      queueMicrotask(() => { if (mounted) setWorker('보안 연결 또는 서비스 워커 지원을 확인하세요.'); });
    }
    return () => {
      mounted = false;
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      navigator.serviceWorker?.removeEventListener('controllerchange', updateWorker);
      deferred.current = null;
    };
  }, []);
  async function install() {
    const event = deferred.current;
    if (!event || !window.isSecureContext) return;
    deferred.current = null;
    setAvailable(false);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      setMessage(choice.outcome === 'accepted'
        ? '설치 요청이 수락됐습니다. 설치 완료와 홈 화면 실행은 별도로 확인하세요.'
        : '설치 요청을 취소했습니다. 다시 제안되거나 브라우저 메뉴에서 진행할 수 있습니다.');
    } catch {
      setMessage('설치 요청을 완료하지 못했습니다. 브라우저 메뉴와 사이트 연결 상태를 확인하세요.');
    }
  }
  async function checkWorkerVersion() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    const target = navigator.serviceWorker.controller;
    setWorkerVersion('현재 페이지를 제어하는 SW에 확인 중');
    const result = await probeControllerVersion(target);
    if (navigator.serviceWorker.controller !== target) {
      setWorkerVersion('확인 중 제어 SW가 바뀌었습니다. 다시 확인하세요.');
      return;
    }
    setWorkerVersion(result.status === 'matched' ? `제어 SW 응답: ${expectedSwVersion}`
      : result.status === 'none' ? '현재 페이지를 제어하는 SW가 없습니다.'
      : '제어 SW 버전을 확인하지 못했습니다. 업데이트 검사 후 페이지를 다시 열어 확인하세요.');
  }
  async function checkWorkerUpdate() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (!registration) { setWorkerVersion('등록된 SW가 없습니다. 페이지를 다시 열어 확인하세요.'); return; }
      await registration.update();
      setWorkerVersion('업데이트 검사를 요청했습니다. 페이지를 다시 연 뒤 제어 SW 버전을 확인하세요.');
    } catch { setWorkerVersion('업데이트 검사를 완료하지 못했습니다. 연결 상태를 확인하세요.'); }
  }
  return <details style={{flexBasis:'100%'}}><summary>설치 및 앱 정보</summary><section aria-label="앱 설치 상태">
    <p role="status">{message}</p><p>{worker}</p>
    <button type="button" disabled={!available} onClick={install} style={{minHeight:44,padding:'8px 16px'}}>앱 설치</button>
    <p role="status">{workerVersion}</p>
    <button type="button" onClick={checkWorkerVersion} style={{minHeight:44,padding:'8px 16px'}}>제어 SW 버전 확인</button>
    <button type="button" onClick={checkWorkerUpdate} style={{minHeight:44,padding:'8px 16px'}}>SW 업데이트 검사</button>
  </section></details>;
}
