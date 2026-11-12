"use client";
import { useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/types";
import type { DestinationCandidate } from "@/services/maps/types";
// Only the public browser SDK identifier is used here, never server secrets.
type LatLng = object;
type MapInstance = { setSize(size: object): void; fitBounds(bounds: object, margin: number): void; setCenter(position: LatLng): void; destroy?(): void };
type Overlay = { setMap?(map: MapInstance | null): void };
type MapsSdk = {
  Map: new (element: HTMLElement, options: object) => MapInstance;
  LatLng: new (latitude: number, longitude: number) => LatLng;
  LatLngBounds: new (southWest: LatLng, northEast: LatLng) => { extend(position: LatLng): void };
  Size: new (width: number, height: number) => object;
  Point: new (x: number, y: number) => object;
  Marker: new (options: object) => Overlay;
  Polyline: new (options: object) => Overlay;
  Event?: { clearInstanceListeners?(overlay: Overlay): void };
};
const browser = () => window as Window & { naver?: { maps: MapsSdk }; navermap_authFailure?: () => void };
const MAP_RUNTIME_ERROR = "지도를 표시하지 못했습니다. 장소 목록과 자동차 경로 비교는 계속 사용할 수 있습니다.";
let sdkPromise: Promise<MapsSdk> | undefined;
function loadSdk(clientId: string) {
  if (browser().naver?.maps) return Promise.resolve(browser().naver!.maps);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<MapsSdk>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(() => reject(new Error("지도 로딩 시간이 초과되었습니다.")), 15000);
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(clientId)}`;
    // NAVER authenticates the registered site origin; keep paths/query private.
    script.referrerPolicy = 'strict-origin-when-cross-origin';
    script.async = true;
    script.onload = () => { clearTimeout(timer); const maps = browser().naver?.maps; if (maps) resolve(maps); else reject(new Error("지도 API를 불러오지 못했습니다.")); };
    script.onerror = () => { clearTimeout(timer); reject(new Error("지도 서버에 연결하지 못했습니다.")); };
    document.head.appendChild(script);
  }).catch(error => {
    // A transient SDK outage must not poison every later attempt in this tab.
    sdkPromise = undefined;
    throw error;
  });
  return sdkPromise;
}
export default function NearbyMap({ clientId, origin, places, selectedId, onSelect }: { clientId: string; origin: Point; places: DestinationCandidate[]; selectedId?: string; onSelect: (id: string) => void }) {
  const container = useRef<HTMLDivElement>(null), mapRef = useRef<MapInstance | null>(null);
  const [sdk, setSdk] = useState<MapsSdk>(), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    let disposed = false;
    const previous = browser().navermap_authFailure;
    const authError = () => { if (!disposed) setError("지도 표시 인증이 필요합니다. NAVER Cloud에서 Dynamic Map 사용과 이 사이트 주소 등록을 확인해 주세요. 목록 비교는 계속 사용할 수 있습니다."); };
    browser().navermap_authFailure = authError;
    if (clientId) {
      void loadSdk(clientId).then(value => { if (!disposed) setSdk(value); }).catch(cause => { if (!disposed) setError(cause.message); });
    }
    return () => { disposed = true; if (browser().navermap_authFailure === authError) browser().navermap_authFailure = previous; };
  }, [clientId, retry]);
  useEffect(() => {
    if (!sdk || !container.current) return;
    let map: MapInstance | undefined, observer: ResizeObserver | undefined;
    try {
      map = new sdk.Map(container.current, { center: new sdk.LatLng(origin.y, origin.x), zoom: 12, zoomControl: true });
      mapRef.current = map;
      observer = new ResizeObserver(() => {
        try { if (container.current) map?.setSize(new sdk.Size(container.current.clientWidth, container.current.clientHeight)); }
        catch { setError(MAP_RUNTIME_ERROR); }
      });
      observer.observe(container.current);
    } catch {
      try { map?.destroy?.(); } catch { /* A failed map instance may not support cleanup. */ }
      mapRef.current = null; queueMicrotask(() => setError(MAP_RUNTIME_ERROR)); return;
    }
    return () => {
      observer?.disconnect();
      try { map?.destroy?.(); } catch { /* Keep navigation usable if the SDK cleanup fails. */ }
      mapRef.current = null;
    };
  }, [sdk, origin.x, origin.y]);
  useEffect(() => {
    if (!sdk || !mapRef.current) return;
    const maps = sdk, map = mapRef.current, overlays: Overlay[] = [];
    const clearOverlays = () => overlays.forEach(overlay => {
      try { maps.Event?.clearInstanceListeners?.(overlay); overlay.setMap?.(null); } catch { /* Ignore third-party cleanup failures. */ }
    });
    try {
      const start = new sdk.LatLng(origin.y, origin.x), bounds = new sdk.LatLngBounds(start, start);
      function marker(position: LatLng, text: string, title: string, selected: boolean, id?: string) {
        const button = document.createElement("button");
        button.type = "button"; button.textContent = text; button.title = title; button.setAttribute("aria-label", title);
        button.className = "destination-marker" + (selected ? " selected" : "") + (!id ? " origin-marker" : "");
        if (id) button.onclick = () => onSelect(id);
        overlays.push(new maps.Marker({ map, position, title, icon: { content: button, anchor: new maps.Point(19, 38) }, zIndex: selected ? 100 : 10 }));
        bounds.extend(position);
      }
      marker(start, "출발", origin.address, false);
      places.forEach((p, index) => {
        const selected = p.id === selectedId;
        marker(new sdk.LatLng(p.latitude, p.longitude), String.fromCharCode(65 + index), `${String.fromCharCode(65 + index)} ${p.name}`, selected, p.id);
        if (selected && p.route?.path.length) {
          const path = p.route.path.map(([x, y]) => new sdk.LatLng(y, x));
          overlays.push(new sdk.Polyline({ map, path, strokeColor: "#145cdd", strokeWeight: 6, strokeOpacity: 0.95, zIndex: 5 }));
          path.forEach(position => bounds.extend(position));
        }
      });
      if (places.length) map.fitBounds(bounds, 44); else map.setCenter(start);
    } catch {
      clearOverlays(); queueMicrotask(() => setError(MAP_RUNTIME_ERROR)); return;
    }
    return clearOverlays;
  }, [sdk, origin, places, selectedId, onSelect]);
  const displayError = error || (!clientId ? "지도 표시용 NAVER Client ID가 연결되지 않았습니다." : "");
  return <div className="nearby-map-wrap" role="region" aria-label="출발지와 후보 목적지 지도"><div ref={container} className="nearby-map"/>{!sdk && !displayError && <p className="map-status" role="status">지도 불러오는 중…</p>}{displayError && <div className="map-status error-box" role="alert">{displayError}{clientId && !sdk && error && <button type="button" onClick={() => { setError(""); setRetry(value => value + 1); }}>지도 다시 불러오기</button>}</div>}</div>;
}
