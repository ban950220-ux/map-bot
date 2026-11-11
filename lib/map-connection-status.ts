export type MapConnectionStatus = {connected:boolean;placesConnected:boolean;mapClientId:string;previewMode?:string};
// These flags mean configured, never a completed provider health check.
export function mapConnectionPresentation(status?:MapConnectionStatus,failed=false){
 if(!status)return {label:failed?'연결 확인 실패':'연결 확인 중',help:''};
 if(status.previewMode==='provider-rest-check')return {label:'지도 API 연결 검증 단계',help:'일반 검색과 지도 표시는 아직 꺼져 있습니다. 소유자 연결 확인에서 공개 장소 REST 응답만 최대 3건 시험합니다.'};
 if(status.previewMode==='provider-off')return {label:'지도 기능이 꺼진 시험 버전',help:'현재 시험 버전은 지도·장소 검색·길찾기 호출을 차단합니다. 실제 사용에는 공급자 연결과 무료 한도 확인이 필요합니다.'};
 if(status.connected&&status.placesConnected)return {label:'API 설정 확인됨',help:'실제 장소·경로 응답은 검색할 때 확인합니다.'};
 const missing=[];if(!status.placesConnected)missing.push('카카오 장소 검색');if(!status.connected)missing.push('NAVER 주소·경로');
 return {label:'API 연결 설정이 필요합니다',help:missing.join(' · ')+' 서버 설정이 확인되지 않았습니다. 실제 키·권한 오류 여부는 아직 확인되지 않았습니다.'};
}
