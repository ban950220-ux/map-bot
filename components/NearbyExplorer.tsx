/* eslint-disable @next/next/no-html-link-for-pages -- Native navigation avoids the broken Vinext RSC Link prefetch path. */
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CarFront, CircleAlert, CircleParking, Download, LocateFixed, MapPin, Phone, Route, Search, ShieldCheck, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import NearbyMap from "./NearbyMap";
import { formatDuration, type OriginCandidate, type Point } from "@/lib/types";
import { currentLocation, hasFatalRouteError, nearbyRequestIdentity, OriginSelectionRequiredError, runNearbyComparison, successfulRouteCount, type NearbyProgress, type NearbyQuery, type NearbySnapshot } from "@/lib/nearby-client";
import { eta, rankCandidates, SEARCH_RADII } from "@/services/maps/ranking";
import type { SortMode } from "@/services/maps/types";
import { withoutStoredGoogleParking } from "@/services/maps/googlePlaceMatching";
import { registerNearbyTool } from "@/lib/nearby-webmcp";
import { beginComparison } from "@/lib/comparisonCoordinator";
import NaverDirectionsLink from "./NaverDirectionsLink";
import {mapConnectionPresentation,type MapConnectionStatus} from "@/lib/map-connection-status";
const clock = (date: string) => new Date(date).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour12: false });
const sortNames: Record<SortMode, string> = { time: "자동차 시간순", distance: "자동차 거리순", relevance: "검색 관련도순", recommended: "종합 추천순" };
type Status = MapConnectionStatus;
type NearbyCheckpoint = { savedAt: number; input: NearbyQuery; progress: NearbyProgress };
const CHECKPOINT_KEY = "nearby-comparison-checkpoint-v4";
const CHECKPOINT_TTL = 30 * 60 * 1000;
function compactProgress(progress: NearbyProgress): NearbyProgress {
  if (!progress.snapshot) return progress;
  return { ...progress, snapshot: { ...progress.snapshot, candidates: progress.snapshot.candidates.map(candidate => withoutStoredGoogleParking({ ...candidate, route: candidate.route ? { ...candidate.route, path: [] } : undefined })) } };
}
function saveCheckpoint(input: NearbyQuery, progress: NearbyProgress) {
  try { sessionStorage.setItem(CHECKPOINT_KEY, JSON.stringify({ savedAt: Date.now(), input, progress: compactProgress(progress) } satisfies NearbyCheckpoint)); }
  catch { /* Storage can be unavailable or full; the live comparison still works. */ }
}
function loadCheckpoint(): NearbyCheckpoint | null {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(CHECKPOINT_KEY) || "null") as NearbyCheckpoint | null;
    if (!parsed || Date.now() - parsed.savedAt > CHECKPOINT_TTL || typeof parsed.input?.query !== "string" || typeof parsed.input?.address !== "string" || typeof parsed.progress?.phase !== "string" || typeof parsed.progress.snapshot?.requestIdentity !== "string") {
      sessionStorage.removeItem(CHECKPOINT_KEY); return null;
    }
    parsed.progress.snapshot.originName ||= parsed.input.address.trim();
    return parsed;
  } catch {
    try { sessionStorage.removeItem(CHECKPOINT_KEY); } catch { /* Storage may be blocked entirely. */ }
    return null;
  }
}
export default function NearbyExplorer() {
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<(Point & { accuracy?: number })>();
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState("");
  const [radius, setRadius] = useState(5000), [count, setCount] = useState(5);
  const [expand, setExpand] = useState(true), [sort, setSort] = useState<SortMode>("time");
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState("");
  const [originChoices, setOriginChoices] = useState<OriginCandidate[]>([]);
  const [recovery, setRecovery] = useState<NearbyCheckpoint | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [progress, setProgress] = useState<NearbyProgress>({ phase: "", done: 0, total: 0 });
  const [busy, setBusy] = useState(false), [selectedId, setSelectedId] = useState<string>();
  const active = useRef<AbortController | null>(null), mounted = useRef(true);
  const mapPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    mounted.current = true;
    const checkpoint = loadCheckpoint();
    if (checkpoint) queueMicrotask(() => {
      if (!mounted.current) return;
      setAddress(checkpoint.input.address); setLocation(checkpoint.input.location); setQuery(checkpoint.input.query); setRadius(checkpoint.input.radius); setCount(checkpoint.input.count); setExpand(checkpoint.input.expand); if (checkpoint.input.sort) setSort(checkpoint.input.sort);
      setProgress(checkpoint.progress); setRecovery(checkpoint);
    });
    const controller = new AbortController();
    void fetch("/api/status", { signal: controller.signal }).then(async response => {
      const data = await response.json() as Status & { error?: string };
      if (!response.ok) { if (response.status === 401) setAuthRequired(true); throw new Error(data.error || "연결 상태를 확인하지 못했습니다."); }
      if (!controller.signal.aborted) setStatus(data);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => { mounted.current = false; controller.abort(); active.current?.abort(); };
  }, []);
  const run = useCallback(async (input: NearbyQuery, resume?: NearbySnapshot) => {
    if (active.current) throw new Error("진행 중인 비교를 먼저 중단해 주세요.");
    let endComparison: () => void;
    try { endComparison = beginComparison(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "조회를 시작하지 못했습니다."); throw cause; }
    const controller = new AbortController(); active.current = controller;
    const initial: NearbyProgress = resume ? { phase: "중단 지점부터 이어서 조회 중", done: successfulRouteCount(resume), total: resume.search.candidates.length, snapshot: resume } : { phase: "검색 준비 중", done: 0, total: 0 };
    setBusy(true); setError(""); setOriginChoices([]); setRecovery(null); setSelectedId(undefined); setProgress(initial); saveCheckpoint(input, initial);
    setAddress(input.address); setLocation(input.location); setQuery(input.query); setRadius(input.radius); setCount(input.count); setExpand(input.expand); if (input.sort) setSort(input.sort);
    try {
      const result = await runNearbyComparison(input, controller.signal, update => { if (mounted.current && !controller.signal.aborted) { setProgress(update); saveCheckpoint(input, update); } }, undefined, resume);
      if (mounted.current && !controller.signal.aborted && !result.completed) setRecovery(loadCheckpoint());
      return result;
    }
    catch (cause) {
      const message = controller.signal.aborted ? "조회를 중단했습니다. 완료된 후보만 임시 순위로 표시합니다." : cause instanceof Error ? cause.message : "조회하지 못했습니다.";
      if (mounted.current) { if (cause instanceof OriginSelectionRequiredError) setOriginChoices(cause.candidates); setError(message); setRecovery(loadCheckpoint()); } throw new Error(message);
    } finally { endComparison(); if (active.current === controller) active.current = null; if (mounted.current) setBusy(false); }
  }, []);
  useEffect(() => registerNearbyTool(async input => {
    setSort(input.sort);
    const result = await run(input);
    return { query: result.query, searchedRadius: result.search.searchedRadius, completed: result.completed, compared: result.candidates.length, results: rankCandidates(result.candidates, input.sort).slice(0, input.count).map(item => { const sanitized = withoutStoredGoogleParking(item); const { route, ...publicItem } = sanitized; return { ...publicItem, checkedAt: route?.checkedAt }; }), failures: result.candidates.filter(p => p.routeError).map(p => ({ name: p.name, error: p.routeError })) };
  }), [run]);
  async function locate() {
    setLocating(true); setError("");
    try {
      const point = await currentLocation();
      if (point.x < 124 || point.x > 132 || point.y < 32 || point.y > 40) throw new Error("현재는 대한민국 내 자동차 경로만 지원합니다. 국내 출발지 주소를 입력해 주세요.");
      if (mounted.current) { setLocation(point); setAddress("현재 위치"); }
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "위치를 확인하지 못했습니다."); }
    finally { if (mounted.current) setLocating(false); }
  }
  const snapshot = progress.snapshot;
  const currentInput: NearbyQuery = { address, location, query, radius, count, expand, sort };
  const snapshotIsStale = Boolean(snapshot && snapshot.requestIdentity !== nearbyRequestIdentity(currentInput));
  const recoveryHasFatalError = Boolean(recovery?.progress.snapshot && hasFatalRouteError(recovery.progress.snapshot));
  const ranked = useMemo(() => rankCandidates(snapshot?.candidates || [], sort), [snapshot?.candidates, sort]);
  const visible = useMemo(() => ranked.slice(0, count), [ranked, count]);
  const selected = visible.find(p => p.id === selectedId) || visible[0];
  const failures = snapshot?.candidates.filter(p => p.routeError) || [];
  const choose = useCallback((id: string) => setSelectedId(id), []);
  function showOnMap(id: string) {
    choose(id);
    const panel = mapPanel.current;
    if (!panel) return;
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function csv() {
    const cell = (value: unknown) => '"' + String(value ?? "").replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';
    const rows = [["정렬", "순위", "장소", "카테고리", "주소", "전화번호", "자동차분", "도로km", "직선km", "매장주차", "인근주차장", "인근주차장거리m", "장소출처", "교통반영", "조회시각"], ...visible.map((p, index) => [sortNames[sort], index + 1, p.name, p.category, p.address, p.phone, ((eta(p) || 0) / 60000).toFixed(1), ((p.drivingDistance || 0) / 1000).toFixed(2), ((p.straightDistance || 0) / 1000).toFixed(2), "확인 필요", p.nearbyParking?.status === "found" ? p.nearbyParking.name : "확인되지 않음", p.nearbyParking?.status === "found" ? Math.round(p.nearbyParking.distance || 0) : "", p.source === "kakao-local" ? "Kakao Local" : "", p.route?.trafficAware ? "반영" : "미확인", p.route?.checkedAt])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "주변장소_자동차경로.csv"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <main className="site-shell nearby-shell">
    <header className="site-header"><a href="/" className="brand"><span className="brand-mark"><Route size={23}/></span>가까운 한 끼</a><span className="private-label"><ShieldCheck size={16}/>나만의 경로 비교</span></header>
    <section className="page-intro"><p className="eyebrow">장소를 먼저 정하지 않아도</p><h1>지금 가장 빨리 갈 수 있는 곳</h1><p>주변 후보를 찾고, 각 장소까지의 실제 자동차 경로를 비교합니다.</p></section>
    <div className="nearby-workspace"><section className="panel planner">
      <h2>주변 장소 탐색</h2><form onSubmit={event => { event.preventDefault(); void run({ address, location, query, radius, count, expand, sort }).catch(() => {}); }}><fieldset disabled={busy || locating}>
        <label htmlFor="nearby-origin">출발지</label><Input id="nearby-origin" value={address} required minLength={3} maxLength={200} onChange={event => { setAddress(event.target.value); setLocation(undefined); setOriginChoices([]); }} placeholder="주소 또는 장소명 (예: 서울역)"/>
        <Button className="locate-button" type="button" variant="outline" onClick={() => void locate()}><LocateFixed size={16}/>{locating ? "위치 확인 중…" : "현재 위치 사용"}</Button>
        {location && <p className="field-note">위도 {location.y.toFixed(5)} · 경도 {location.x.toFixed(5)}{location.accuracy !== undefined && ` · 정확도 약 ${Math.round(location.accuracy)}m`}</p>}
        {originChoices.length > 0 && <div className="origin-choices" role="group" aria-label="출발 장소 선택"><strong>어느 장소에서 출발하나요?</strong>{originChoices.map(choice => <button key={choice.id} type="button" onClick={() => { setLocation({ x: choice.x, y: choice.y, address: `${choice.name} · ${choice.address}` }); setAddress(choice.name); setOriginChoices([]); setError(""); }}><span>{choice.name}</span><small>{choice.address}</small></button>)}</div>}
        <label htmlFor="nearby-query">어떤 장소를 찾으세요?</label><Input id="nearby-query" value={query} required maxLength={100} onChange={event => setQuery(event.target.value)}/>
        <p className="field-note">상호명뿐 아니라 음식·업종을 입력하세요. 주차 조건만 별도로 인식하며, 그 밖의 자연어 조건은 Kakao 검색어로 전달할 뿐 충족 여부를 확인하지 않습니다. 매장 자체 주차가 확인되지 않은 후보도 임의로 제외하지 않습니다.</p>
        <div className="nearby-controls"><div><label htmlFor="nearby-radius">검색 반경</label><Select value={String(radius)} onValueChange={v => setRadius(Number(v))} disabled={busy}><SelectTrigger id="nearby-radius"><SelectValue/></SelectTrigger><SelectContent>{SEARCH_RADII.map(r => <SelectItem key={r} value={String(r)}>{r / 1000} km</SelectItem>)}</SelectContent></Select></div><div><label htmlFor="nearby-count">표시 개수</label><Select value={String(count)} onValueChange={v => setCount(Number(v))} disabled={busy}><SelectTrigger id="nearby-count"><SelectValue/></SelectTrigger><SelectContent>{[3, 5, 10, 15].map(n => <SelectItem key={n} value={String(n)}>{n}개</SelectItem>)}</SelectContent></Select></div></div>
        <label className="expand-toggle" htmlFor="nearby-expand"><Checkbox id="nearby-expand" checked={expand} onCheckedChange={value => setExpand(value === true)}/>후보가 부족하면 반경 확대 (최대 200km)</label>
        <Button type="submit" className="calculate-button" disabled={busy || locating || !status?.connected || !status?.placesConnected}><Search size={18}/>{busy ? "후보 비교 중…" : "주변 장소 비교"}</Button>
      </fieldset></form>
      {busy && <Button className="stop-button" type="button" variant="outline" onClick={() => active.current?.abort()}><Square size={14}/>조회 중단</Button>}
      <p className="field-note">최대 30곳의 후보를 4곳씩 병렬 조회합니다.<br/>검색 반경은 직선거리, 최종 순위는 자동차 경로 기준입니다. 200km를 선택해도 API가 반환한 가까운 후보 최대 30곳을 비교합니다.</p>
      <div className="connection">{mapConnectionPresentation(status,Boolean(error)).label}</div>
      {mapConnectionPresentation(status,Boolean(error)).help && <p className="connection-help">{mapConnectionPresentation(status,Boolean(error)).help}</p>}
    </section><section className="nearby-results" aria-label="주변 장소 비교 결과" aria-busy={busy}>
      <div className="panel nearby-summary"><div className="result-heading"><h2>{snapshot ? `${snapshot.query} 비교 결과` : "자동차 경로 비교"}</h2>{visible.length > 0 && <Button variant="ghost" size="sm" onClick={csv} aria-label="상위 결과 CSV 다운로드"><Download size={16}/>CSV</Button>}</div>
      <Tabs value={sort} onValueChange={v => setSort(v as SortMode)}><TabsList className="ranking-tabs"><TabsTrigger value="time">빠른 순</TabsTrigger><TabsTrigger value="distance">도로거리순</TabsTrigger><TabsTrigger value="relevance">관련도순</TabsTrigger><TabsTrigger value="recommended">추천순</TabsTrigger></TabsList></Tabs>
      {sort === "recommended" && <p className="field-note">후보군 내 정규화 점수: 시간 80% + 거리 20%. 낮을수록 우선하며, 평점·영업 여부는 포함하지 않습니다.</p>}
      {sort === "distance" && <p className="field-note">각 장소의 ‘실시간 빠른 길’에 해당하는 자동차 도로거리순입니다. 최단거리 전용 경로를 계산하는 방식은 아닙니다.</p>}
      {busy && <div className="progress-block" role="status"><p>{progress.phase} · {progress.done}/{progress.total || "…"}</p><Progress value={progress.total ? progress.done / progress.total * 100 : 0} aria-label="후보 자동차 경로 조회 진행률"/><p>진행 중 순위는 임시 결과입니다.</p></div>}
      {recovery && !busy && <p className="notice" role="status">{recovery.progress.snapshot?.completed ? "최근 비교 결과를 복원했습니다." : `이전 조회에서 ${recovery.progress.snapshot?.candidates.length || 0}곳의 응답과 경로 성공 ${recovery.progress.snapshot ? successfulRouteCount(recovery.progress.snapshot) : 0}곳을 복원했습니다.`}<br/>{recoveryHasFatalError ? "인증·이용 설정 또는 한도를 확인한 뒤 새로 검색해 주세요." : !recovery.progress.snapshot?.completed && <Button type="button" variant="outline" onClick={() => void run(recovery.input, recovery.progress.snapshot).catch(() => {})}>중단 지점부터 이어서 조회</Button>}</p>}
      {authRequired && <p className="notice"><a href="/signin-with-chatgpt?return_to=%2F" target="_top">ChatGPT로 다시 로그인하고 검색하기</a></p>}
      {error && <div className="error-box" role="alert"><CircleAlert size={18}/>{error}</div>}
      {snapshotIsStale && <p className="notice" role="status">검색 조건이 바뀌었습니다. 아래 내용은 이전 조건의 결과이며, 새 조건을 적용하려면 다시 검색해 주세요.</p>}
      {snapshot && <div className="search-context"><p><MapPin size={15}/>출발 · {snapshot.origin.address}</p><p>반경 {snapshot.search.searchedRadius / 1000}km{snapshot.search.expanded ? ` (${snapshot.search.requestedRadius / 1000}km에서 확대)` : ""} · 후보 {snapshot.search.candidates.length}곳 · 경로 성공 {ranked.length}곳 · {snapshot.completed ? "최종 순위" : "일부 결과"}</p><small>장소 목록 {clock(snapshot.search.checkedAt)} 기준{snapshot.search.cached ? " · 5분 이내 캐시" : ""}. 순위는 조회된 후보 안에서만 비교합니다.</small>{snapshot.search.warnings.map(w => <p key={w} className="connection-help">{w}</p>)}</div>}
      {snapshot?.completed && ranked.length < count && <p className="notice" role="status">{ranked.length === 0 ? "비교할 수 있는 경로가 없습니다. 검색어·출발지·반경 또는 실패 내역을 확인해 주세요." : `요청한 ${count}개보다 결과가 적어 ${ranked.length}개만 표시합니다.`}</p>}
      {!snapshot && !busy && <div className="empty-result"><CarFront size={34}/><h3>양꼬치집도, 카페도 한 번에</h3><p>검색하면 주변 후보의 도로거리와<br/>교통상황을 반영한 예상시간을 비교합니다.</p></div>}
      </div>
      {snapshot && visible.length > 0 && <ol className="nearby-list">{visible.map((place, index) => <li key={place.id} className={"panel place-card" + (place.id === selected?.id ? " active" : "")}><button className="place-select" type="button" aria-pressed={place.id === selected?.id} onClick={() => choose(place.id)}><span className="place-letter">{String.fromCharCode(65 + index)}</span><div><small>{index + 1}위 · {place.category}</small><h3>{place.name}</h3><p>{place.address}</p>{place.phone && <p className="place-phone"><Phone size={13}/>{place.phone}</p>}</div><div className="place-metrics"><strong>{formatDuration(eta(place)!)}</strong><span>도로 {(place.drivingDistance! / 1000).toFixed(1)}km</span><span className="parking-status"><CircleParking size={14}/>매장 주차: 확인 필요</span></div></button><div className="place-footer"><span>{place.route?.trafficAware ? "실시간 교통 반영" : "예상 자동차 이동시간"} · 직선 {((place.straightDistance || 0) / 1000).toFixed(1)}km · {place.route && clock(place.route.checkedAt)} 기준 · 통행료 {(place.route?.toll || 0).toLocaleString()}원</span>{snapshot?.search.intent?.parkingPreference === "required" && <small>{place.nearbyParking?.status === "found" ? `인근 주차장: ${place.nearbyParking.name} ${Math.round(place.nearbyParking.distance || 0)}m · 매장 자체 주차와 별개` : "인근 주차장: 확인되지 않음"}</small>}<small>매장 자체 주차정보 확인 필요 · 장소 출처 Kakao Local</small><div><button type="button" onClick={() => showOnMap(place.id)}>지도에서 보기</button>{place.placeUrl && <a href={place.placeUrl} target="_blank" rel="noopener noreferrer">장소 정보</a>}{place.nearbyParking?.placeUrl && <a href={place.nearbyParking.placeUrl} target="_blank" rel="noopener noreferrer">인근 주차장 정보</a>}<NaverDirectionsLink origin={snapshot.origin} originName={snapshot.originName || snapshot.origin.address} destination={place}/></div></div></li>)}</ol>}
      {snapshot && visible.length > 0 && <div className="panel map-panel" ref={mapPanel} tabIndex={-1} style={{ scrollMarginTop: 80 }}><NearbyMap clientId={status?.mapClientId || ""} origin={snapshot.origin} places={visible} selectedId={selected?.id} onSelect={choose}/>{selected && <div className="map-selection" role="status" aria-live="polite"><strong>{selected.name}</strong><span>{formatDuration(eta(selected)!)} · {(selected.drivingDistance! / 1000).toFixed(1)}km</span>{!selected.route?.path.length && <small>경로 선 표시 정보가 없습니다. 시간·거리는 조회된 값입니다.</small>}</div>}</div>}
      {failures.length > 0 && <details className="panel nearby-summary failures"><summary>경로 조회 실패 {failures.length}곳</summary>{failures.map(p => <p key={p.id}><strong>{p.name}</strong> · {p.routeError}</p>)}</details>}
    </section></div><footer>장소·인근 주차장 검색: Kakao Local · 경로·지도: NAVER Maps · 승용차 1종, 실시간 빠른 길<br/>교통 조회는 최대 45초 이내 캐시를 사용할 수 있습니다. 매장 자체 주차는 확인되지 않은 상태로 표시하며, 인근 주차장과 구분합니다.<br/>평점·리뷰·영업·폐업 정보는 제공되지 않아 확인되지 않은 상태로 취급합니다. 방문 전 장소 정보를 확인하세요.<br/><a href="/privacy">개인정보 및 데이터 이용</a> · <a href="/terms">이용조건</a></footer>
  </main>;
}
