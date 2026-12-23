/**
 * LIVEBUS — 한 대의 버스를 따라가는 서비스 소개: 첫 등장 → LIVEBUS → BMS → BIT → BIS → 도입 문의
 *
 * BMS 에서 버스 위에 나타난 '정보 노드'가 정류장까지 함께 가고, 같은 노드에서 BIT 와 BIS 로 정보가 전해진다(node.js, stop.js).
 * 진행률 p(0 ~ 2.4) 하나가 버스 위치, 바퀴 회전, 카메라, 환경, 정보 전달, 기기 화면, 문구를 모두 정한다.
 * 진행률은 휠·쓸어 넘기기·방향키 한 번에 한 장면씩 움직인다(STOPS). 첫 로드의 오프닝만 따로 시간으로 흐른다.
 * three.js(r128)는 index.html 의 <script> 로 불러온 전역 THREE 를 쓴다.
 */
import { buildBus, BUS, SIGNAL, bodyGeometry } from './bus.js';
import { buildEnvironment, buildWorld } from './world.js';
import { buildStop, TL, ROUTE, transferU, nodeEmph, bisStage } from './stop.js';
import { buildNode } from './node.js';
import { setupInquiry } from './inquiry.js';
import { setupLineup } from './lineup.js';
import { buildWithus, WU, poseOf } from './withus.js';
import { WITHUS } from './withus.config.js';

const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const root = document.documentElement;

/* ── 연출 켜고 끄기(2026-12-15 추가). false 로 바꾸면 그 연출만 빠진다. 주소에 ?fx-off=descent,flow 처럼 붙이면 그 자리에서 꺼 볼 수 있다 ──
   descent: 오프닝. 길 건너 3층 높이에서 내려다보며 시작한다. 건물의 창이 하나씩 꺼지고 버스에 불이 차례로 들어오는 동안 카메라가 천천히 내려와 첫 화면 구도에 앉는다. 끄면 이전 오프닝(빛이 차체를 훑는다)
   lamps : 살아 있는 등. 정류장에 서려고 속도를 줄일 때와 서 있는 동안의 제동등, 차로를 옮길 때의 방향지시등
   flow  : 차체의 시안색 강조선을 따라 뒤에서 앞으로 흐르는 빛(BMS 와 정보가 전해지는 동안 더 밝다)
   wet   : 젖은 노면에 건물의 창·버스의 등·정류장이 비친다(장면을 한 번 더 그리므로 화면이 작은 기기에서는 쓰지 않는다). 하늘과 가로등이 비치는 것은 이것과 상관없이 늘 있다 */
export const FX = { descent: true, lamps: true, flow: true, wet: true, post: true, shine: true, bars: true, ping: true };   // shine: 도시의 불빛이 차체에 비친다 + 가장자리의 펄 빛 / bars: 앞·뒤를 가로지르는 등의 선과 지붕의 차폭등 / ping: 측위의 빛. 부드러운 빛의 띠가 차체를 천천히 지나가고, 버스의 테두리에서 시작한 물결이 도로 전체로 퍼진다(PING_SEC 초에 한 번)   // post: 화면 마감. 밝은 곳의 빛 번짐(전조등·창·가로등·전광판), 가장자리 어둡게, 고운 입자, 아주 약한 대비·채도 보정
{ const off = new URLSearchParams(window.location.search).get('fx-off'); if (off) for (const k of off.split(',')) if (k.trim() in FX) FX[k.trim()] = false; }
/* 내려오는 오프닝(FX.descent)의 시간표(초). 카메라는 첫 화면 구도에서 방위각·거리·높이만 더한 자리(frame 의 crane)에서 시작해 D_END 에 첫 화면 구도에 닿는다 */
const PING_SEC = 6.6, PING_BODY = 1.05, PING_ROAD = 5.0;  // 측위의 빛: 한 번에 걸리는 시간(쉬는 시간 포함), 물결이 차체를 타고 내려가는 시간, 도로를 따라 가는 시간(초). 줄이면 바빠 보인다
const PING_FAR = 30, PING_UP = 1.4;                       // 도로에서 물결이 다다르는 빠르기(m/s)와, 차체에서 나올 때의 빠르기에서 거기까지 올라가는 데 걸리는 시간(초). 도로의 끝(약 130m)까지 간다
const D_END = 5.2, D_T = 3.1;                             // 카메라가 자리 잡는 때, 문구가 이전 오프닝보다 늦게 나오는 시간
const D_CITY = [0.9, 2.9], D_CABIN = [1.5, 2.35], D_DRL = 2.35, D_HEAD = 2.65, D_SIGN = 2.95;   // 건물의 창이 꺼지는 동안, 실내등이 앞에서 뒤로 들어오는 동안, 주간주행등·전조등·전광판이 켜지는 때

export const G = 2.4;                                     // 전체 진행률의 끝. 0~1 은 2차부터 그대로인 구간이다

/* 카메라 구도: 기준점을 중심으로 한 방위각(0 = 정면, 90 = 문 쪽 측면, 180 = 뒤), 거리, 높이, 바라보는 점.
   기준점은 보통 버스이고, 정류장 구간(1.34~1.9)에서는 '정류장에 선 버스의 자리'에 고정된다(버스가 굴러 들어와 멈추는 모습이 보인다).
   shift 는 문구 자리를 비우려고 화면 속 장면을 옆으로 옮기는 비율, vs 는 아래로 내리는 비율이다.
   n 은 세로로 긴 화면에서 쓰는 값. 적지 않으면 가로 화면 구도에서 거리 2.15배, 높이 1.35배로 물러난다. */
const KEYS = [
  { p: 0.0, az: 37, r: 18.6, h: 2.2, lx: 0.2, ly: 1.5, lz: 0, fov: 30, shift: 0.13 },
  { p: 0.09, az: 37, r: 18.6, h: 2.2, lx: 0.2, ly: 1.5, lz: 0, fov: 30, shift: 0.13 },   // 첫 화면: 머무는 구간(버스를 조금 더 크게)
  { p: 0.18, az: 46, r: 19, h: 2.0, lx: 1.4, ly: 1.45, lz: 0, fov: 31, shift: 0.1 },     // 출발 준비: 앞쪽 도로가 열린다
  { p: 0.34, az: 86, r: 19, h: 1.9, lx: 0.6, ly: 1.45, lz: 0, fov: 32, shift: 0.02 },    // 측면 주행
  { p: 0.47, az: 106, r: 21, h: 3.0, lx: 1.5, ly: 1.5, lz: 0, fov: 33, shift: 0.0 },
  { p: 0.6, az: 146, r: 27, h: 11.5, lx: 5, ly: 1.2, lz: -1, fov: 34, shift: 0.05 },     // 도시 진입: 뒤로, 위로
  { p: 0.76, az: 160, r: 41, h: 38, lx: 10, ly: 0, lz: -2.5, fov: 34, shift: 0.15, n: { vs: 0.066 } },   // BMS: 머무는 구간. 조감 시점은 그대로, 버스와 도로가 가운데 오도록 가까이
  { p: 1.0, az: 164, r: 43, h: 40, lx: 11.5, ly: 0, lz: -2.5, fov: 34, shift: 0.15, n: { vs: 0.066 } },
  /* 여기부터 정류장 구간. 위의 구도와 진행률은 그대로다 */
  { p: 1.12, az: 150, r: 40, h: 30, lx: 14, ly: 0.5, lz: -1, fov: 34, shift: 0.1 },       // 버스의 위치 신호를 따라 내려간다(건물이 없는 문 쪽 상공으로)
  { p: 1.24, az: 92, r: 25, h: 8.5, lx: 4.5, ly: 1.4, lz: 1.5, fov: 32, shift: 0.06 },      // 안내기가 보이기 전에 거리와 시선을 먼저 정한다
  { p: 1.295, az: 54, r: 24.5, h: 3.6, lx: 7.2, ly: 1.8, lz: 1.7, fov: 31, shift: 0.05 },
  { p: 1.34, ...BIT_W(), n: BIT_N() },                                                    // BIT: 안내기는 전경, 버스는 중경, 도시는 배경
  { p: 1.54, ...BIT_W(), n: BIT_N() },
  { p: 1.66, ...BIS_W(), n: BIS_N() },                                                    // BIS: 물러나며 전경에 스마트폰이 올라온다. 안내기는 옆으로, 버스는 배경으로
  { p: 1.9, ...BIS_W(), n: BIS_N() },
  { p: 2.04, az: 84, r: 30, h: 2.8, lx: 4, ly: 2.6, lz: 0, fov: 30, shift: 0 },           // 다시 출발하는 버스를 옆에서 따라간다. 여기서부터 카메라는 WITH US 배너 앞으로 옮겨 간다(frame 의 wuPin: 배너에 고정된 정면 구도)
  { p: 2.33, az: 37, r: 18.6, h: 2.2, lx: 0.2, ly: 1.5, lz: 0, fov: 30, shift: 0.13 },    // 도입 문의 제안: 안정적인 전면 3/4
  { p: G, az: 37, r: 18.6, h: 2.2, lx: 0.2, ly: 1.5, lz: 0, fov: 30, shift: 0.13 },
];
function BIT_W() { return { az: 29.6, r: 24.6, h: 1.75, lx: 10.96, ly: 2.5, lz: 1.82, fov: 31, shift: 0.04 }; }   // 1.3배로 키운 안내기의 패널까지 들어오게 시선을 올렸다
function BIT_N() { return { az: 23.8, r: 26.0, h: 1.7, lx: 13.27, ly: 1.8, lz: 3.31, fov: 40, vs: 0.11 }; }
function BIS_W() { return { az: 40, r: 28, h: 1.7, lx: -1.95, ly: 2.0, lz: 4.55, fov: 32, shift: 0 }; }   // 스마트폰이 가운데에 서고, 버스(와 노드)는 그 오른쪽 멀리에 오게 한다(왼쪽은 문구, 가운데는 스마트폰, 오른쪽은 버스)
function BIS_N() { return { az: 33.6, r: 30.15, h: 1.7, lx: 12.1, ly: 1.7, lz: 3.54, fov: 43, vs: -0.055 }; }   // 세로 화면: 버스 위의 노드와 안내기가 함께 들어오도록 조금 넓게 본다
/* 첫 로드의 오프닝이 시작하는 구도: 앞머리 모서리·전조등·유리 일부가 화면 가까이 있다 */
const OPEN = { w: { az: 19, r: 7.7, h: 1.3, lx: 5.0, ly: 1.02, lz: 0.8, fov: 30, shift: 0, vs: 0 }, n: { az: 15, r: 9.8, h: 1.35, lx: 5.1, ly: 1.3, lz: 0.6, fov: 34, shift: 0, vs: 0.05 } };

const FIELDS = ['az', 'r', 'h', 'lx', 'ly', 'lz', 'fov', 'shift', 'vs'];
const WIDE = KEYS.map((k) => ({ vs: 0, ...k }));
const NARROW = KEYS.map((k) => ({ ...k, r: k.r * 2.15, h: k.h * 1.35, shift: 0, vs: 0.11, ...(k.n || {}) }));
/* 구도 사이를 속도가 끊기지 않게 잇는다(머무는 구간에서는 기울기 0) */
const tangents = (T) => Object.fromEntries(FIELDS.map((f) => {
  const d = T.slice(0, -1).map((k, i) => (T[i + 1][f] - k[f]) / (T[i + 1].p - k.p));
  return [f, T.map((_, i) => (i === 0 || i === T.length - 1 || d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))];
}));
const TAN_W = tangents(WIDE), TAN_N = tangents(NARROW);
function hermite(T, TAN, p) {
  let i = 0;
  while (i < T.length - 2 && p > T[i + 1].p) i++;
  const a = T[i], b = T[i + 1], h = b.p - a.p, t = clamp((p - a.p) / h, 0, 1), t2 = t * t, t3 = t2 * t, out = {};
  for (const f of FIELDS) out[f] = (2 * t3 - 3 * t2 + 1) * a[f] + (t3 - 2 * t2 + t) * h * TAN[f][i] + (-2 * t3 + 3 * t2) * b[f] + (t3 - t2) * h * TAN[f][i + 1];
  return out;
}
/** 화면 비율에 맞는 구도. narrow: 0 = 가로로 넓은 화면, 1 = 세로로 긴 화면 */
function cameraAt(p, narrow, aspect = 1.6) {
  if (window.__CAM) return { vs: 0, ...window.__CAM };                                    // 확인용: 구도를 직접 넣어 본다
  const w = hermite(WIDE, TAN_W, p);
  /* 가로 구도는 16:10 을 기준으로 잡았다. 그보다 덜 넓은 화면에서는 세로 화각을 넓혀 좌우에 담기는 범위를 지킨다(기기가 옆으로 잘리지 않게) */
  if (aspect < 1.6) w.fov = (Math.atan(Math.tan((w.fov * Math.PI) / 360) * Math.min(1.3, 1.6 / aspect)) * 360) / Math.PI;
  if (narrow < 0.001) return w;
  const n = hermite(NARROW, TAN_N, p); if (narrow > 0.999) return n;
  for (const f of FIELDS) w[f] = lerp(w[f], n[f], narrow);
  return w;
}
/* 이동 거리(m): 천천히 출발해 일정한 속도로 달리고, 정류장에 감속해 서고, 다시 출발한다 */
function distanceAt(p) {
  const t = clamp((p - 0.15) / 0.85, 0, 1), V = 410 / 0.85;
  let d = 410 * (t < 0.25 ? (t * t) / 0.5 : t - 0.125);                                     // 0~1: 2차와 같은 주행(359m)
  if (p > 1) d += V * (Math.min(p, 1.197) - 1);                                             // 같은 속도로 조금 더
  if (p > 1.197) { const T = 0.183, u = Math.min(p - 1.197, T); d += V * (u - (u * u) / (2 * T)); }   // 정류장까지 감속해 1.38 에 정차
  if (p > TL.depart) d += 400 * (p - TL.depart) ** 2;                                       // 다시 출발
  return d;
}
export const STOP = { x: distanceAt(1.5), z: 3.3, dist: distanceAt(1.5) };   // 정류장에 선 버스의 위치(약 497.9m 지점, 바깥 차로)
/* 차로: 정류장에 대려고 바깥 차로로 옮겼다가, 출발한 뒤 안쪽 차로로 돌아온다 */
const laneZ = (p) => STOP.z * smooth(1.04, 1.3, p) * (1 - smooth(TL.depart + 0.06, TL.depart + 0.28, p));
/* 카메라 기준점이 버스에서 정류장 자리로 옮겨 가는 정도(정차 직전에 고정, 출발하면 다시 버스를 따라간다) */
const stopHold = (p) => smooth(1.265, 1.35, p) * (1 - smooth(TL.depart, TL.depart + 0.08, p));
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

/* ── 진행 방식: 휠 한 번(쓸어 넘기기 한 번, 방향키 한 번)에 한 장면씩 넘어간다. 여섯 지점은 내비게이션과 같다 ──
   지점 사이는 정해진 빠르기로 재생된다. 진행률이 정하는 것(구도·문구·주행·전달·기기 화면)은 그대로다.
   BIT 와 BIS 의 지점은 정보가 갱신된 뒤의 자리라서, 장면에 들어서면 빛이 가서 닿고 화면이 바뀌는 과정이 한 번 흐른 뒤 선다 */
/* WITH US(2026-12-21): 다시 출발한 버스가 유리 배너(withus.js 의 WU)의 한가운데 뒤에 오는 때가 다섯 번째 지점이다(약 2.18).
   wuPin: 카메라가 버스를 떠나 배너 앞의 정면 구도에 고정되는 정도. 버스는 그 사이에 왼쪽에서 들어와 배너 뒤로 지나간다 */
export const P_WU = TL.depart + Math.sqrt((WU.x - STOP.x) / 400);
const WU_BLUR = 0.3, WU_DIM = 0.42, WU_FROST = 24;   // WITH US 에서 배너 뒤의 장면을 흐리는 정도(스마트폰 장면을 1 로 본 비율)와 어둡게 하는 정도(0 이면 그대로), 유리 타일이 덮은 자리를 더 뿌옇게 하는 반지름(px)
const wuPin = (p) => smooth(1.97, 2.11, p) * (1 - smooth(P_WU + 0.025, P_WU + 0.12, p));
export const STOPS = [0, 0.9, 1.534, 1.872, P_WU, G];
/* ── 장면 이동 시간(초). 서비스별 빠르기는 여기 숫자만 바꾸면 된다 ──
   앞에서부터: 첫 화면→BMS, BMS→BIT, BIT→BIS, BIS→WITH US, WITH US→문의. 되돌아갈 때는 BACK_RATE 를 곱한 시간이 걸린다.
   FAST_RATE: 이동 중에 같은 방향으로 한 번 더 넘기면 남은 길을 이 배수로 빨리 감는다(1 이면 빨리 감지 않는다).
   FAST_MAX : 빨리 감는 중에 또 넘기면 이 배수가 된다(그 이상은 빨라지지 않는다). 몇 번을 넘겨도 다음 지점에서 선다. 장면을 건너뛰지 않는다 */
const STEP_SEC = [
  4.8,   // 02 BMS  : 출발, 측면 주행, 도시 진입
  7.6,   // 03 BIT  : 도시 위에서 정류장으로 내려가, 빛이 가서 닿고 '도착'
  6.1,   // 04 BIS  : 스마트폰이 올라오고, 빛이 가서 닿고 새 화면
  4.4,   // 05 WITH US : 스마트폰이 내려가고 버스가 다시 출발해, 유리 배너의 뒤로 지나간다
  3.8,   // 06 문의 : 배너를 떠나 다시 버스를 따라간다
];
const BACK_RATE = 0.65, FAST_RATE = 1.8, FAST_MAX = 3;
/* 한 장면 안에서의 시간 배분(비율만 쓴다): [이 진행률부터, 진행률 1 을 지나는 데 드는 상대 시간]. 예: BIT 는 정류장으로 내려가기 59% + 전달 41% */
const TCUTS = [[0, 3.56], [1.0, 7], [TL.bit[0], 14], [TL.bit[1], 11.8], [TL.bis[0], 12], [TL.bis[1], 5.24], [G, 0]];
const rawT = (p) => { let t = 0; for (let i = 0; i < TCUTS.length - 1; i++) t += (clamp(p, TCUTS[i][0], TCUTS[i + 1][0]) - TCUTS[i][0]) * TCUTS[i][1]; return t; };
const rawP = (t) => { let p = 0; for (let i = 0; i < TCUTS.length - 1; i++) { const len = (TCUTS[i + 1][0] - TCUTS[i][0]) * TCUTS[i][1]; p += clamp(t, 0, len) / TCUTS[i][1]; t -= len; } return p; };
/* 진행률 ↔ 재생 시간(초). 지점 i 와 i+1 사이가 정확히 STEP_SEC[i] 초가 되도록 장면마다 늘이거나 줄인다 */
const RAW_AT = STOPS.map(rawT), SEC_AT = STOPS.map((_, i) => STEP_SEC.slice(0, i).reduce((a, b) => a + b, 0));
const toT = (p) => { let k = 0; while (k < STOPS.length - 2 && p > STOPS[k + 1]) k++; return SEC_AT[k] + clamp((rawT(p) - RAW_AT[k]) / (RAW_AT[k + 1] - RAW_AT[k]), 0, 1) * STEP_SEC[k]; };
const fromT = (t) => { let k = 0; while (k < STOPS.length - 2 && t > SEC_AT[k + 1]) k++; return rawP(RAW_AT[k] + clamp((t - SEC_AT[k]) / STEP_SEC[k], 0, 1) * (RAW_AT[k + 1] - RAW_AT[k])); };
/* 한 번의 이동: 부드럽게 출발해(15%) 고른 빠르기로 가다가 부드럽게 선다(22%) */
const glide = (x) => { const a = 0.15, b = 0.22, v = 1 / (1 - a / 2 - b / 2); return x <= 0 ? 0 : x >= 1 ? 1 : x < a ? (v * x * x) / (2 * a) : x < 1 - b ? v * (x - a / 2) : 1 - (v * (1 - x) * (1 - x)) / (2 * b); };
/* 정보 노드의 높이(m): BMS 에서는 도시 위로 높이, 정류장에서는 버스 지붕 가까이. [가로 화면, 세로 화면] */
const NODE_Y = { city: 9.2, bit: [5.1, 5.6], bis: [5.1, 3.98] };   // 세로 화면의 BIS 에서는 위쪽 문구와 겹치지 않게 지붕 가까이 내린다

/* 이 버스의 운행 상태(시연용 예시). 노드의 표지가 쓰고, BIT·스마트폰 화면과 같은 기준이다.
   정류장의 자리(m): 시청 앞 0 → 중앙시장 300 → 라이브 정류장(정차하는 곳) → 도서관 */
const STOPS_AT = [0, 300, STOP.dist, STOP.dist + 160, STOP.dist + 420];
function busStatus(p) {
  const d = distanceAt(p), stopped = p >= 1.38 && p < TL.depart, soon = p >= 1.24 && p < 1.38;
  const next = stopped ? ROUTE.here : d < STOPS_AT[1] ? 1 : p < TL.depart ? 2 : 3;
  const seg = stopped ? 1 : clamp((d - STOPS_AT[next - 1]) / (STOPS_AT[next] - STOPS_AT[next - 1]), 0, 1);
  return { state: stopped ? '도착' : soon ? '곧 도착 예정' : '운행 중', code: stopped ? 'arrive' : soon ? 'soon' : 'run', next, seg, stopped };
}
const FIT_BOX = [[0.5, 0.71], [0.42, 0.7], [0.32, 0.84], [0.295, 0.365], null, [0.5, 0.72]];   // 세로 화면에서 장면마다 꼭 보여야 하는 세로 범위(기준 화면 390×800 에서의 위치, 0 = 맨 위): 버스 / 표지와 버스 / 표지에서 안내기 받침까지 / BIS 의 표지 줄 / (WITH US 는 배너에 맞춘 구도를 따로 계산한다) / 버스
const FIT_AT = [[0.075, 0.755], [1.002, 1.36], [1.535, 1.67], [1.88, 2.1], [2.2, 2.32]];                 // 장면 사이(문구가 없는 구간)에서 위의 맞춤을 이어 준다
/* 아래 내비게이션의 진행 막대와 켜진 항목(2026-12-22): 휠이 서는 지점(STOPS)과 재생 시간에 묶는다.
   지점에 서면 막대가 그 항목의 칸 끝까지 차 있다(첫 장면은 첫 칸, 마지막 장면은 끝까지). 지점 사이를 가는 동안에는 다음 칸이 재생 시간에 비례해 차오르고,
   켜진 항목은 어느 이동에서나 절반 지점에서 바뀐다(다음 장면의 문구가 그보다 먼저 나타나는 BIS 만은 문구와 함께 바뀐다: 문구와 항목이 어긋나 보이지 않게). 예전에는 따로 둔 경계값으로 계산해서, 지점에 섰을 때 막대 끝의 자리와 항목이 바뀌는 때가 장면마다 달랐다 */
const COPY_FROM = [...document.querySelectorAll('.copy[data-scene]')].map((el) => +el.dataset.from);   // 장면마다 문구가 나타나는 진행률(index.html 의 data-from)
const railAt = (p) => { const t = toT(p); let k = 0; while (k < STOPS.length - 2 && t >= SEC_AT[k + 1] - 1e-9) k++; const u = clamp((t - SEC_AT[k]) / STEP_SEC[k], 0, 1); return { now: u >= 0.5 || p >= COPY_FROM[k + 1] ? k + 1 : k, bar: (k + 1 + u) / STOPS.length }; };

/* 문구: 한 번에 하나만. 들어올 때는 글자마다 짧은 시간차, 나갈 때는 전체가 함께 */
function setupCopy() {
  const blocks = [...document.querySelectorAll('.copy')];
  blocks.forEach((el) => {
    let i = 0;
    el.querySelectorAll('[data-split]').forEach((node) => {
      const parts = [...node.childNodes].map((c) => (c.nodeName === 'BR' ? '\n' : c.textContent)).join('').split('\n').map((t) => t.trim());
      node.textContent = ''; node.setAttribute('aria-label', parts.join(' '));
      parts.forEach((line, li) => {
        if (li) node.appendChild(document.createElement('br'));
        for (const word of line.split(' ')) {
          const w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
          for (const ch of word) { const c = document.createElement('span'); c.className = 'ch'; c.style.setProperty('--i', i++); c.textContent = ch; w.appendChild(c); }
          node.appendChild(w); node.appendChild(document.createTextNode(' '));
        }
      });
    });
    el.style.setProperty('--n', i);
  });
  const timers = new Map();
  return (p) => {
    for (const el of blocks) {
      const on = p >= +el.dataset.from && p <= +el.dataset.to;
      if (on && !el.classList.contains('is-on')) { clearTimeout(timers.get(el)); el.classList.remove('is-out'); el.classList.add('is-on'); }
      else if (!on && el.classList.contains('is-on')) { el.classList.remove('is-on'); el.classList.add('is-out'); timers.set(el, setTimeout(() => el.classList.remove('is-out'), 300)); }
    }
  };
}

/* 이 탭 안에서만 쓰는 기억(개인정보 없음): 마지막으로 보던 장면 */
const memory = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* 저장소를 쓸 수 없으면 기억하지 않는다 */ } },
};

function start() {
  const THREE = window.THREE;
  const canvas = $('#scene'), stage = $('.stage');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const mobile = Math.min(window.innerWidth, window.innerHeight) < 600;
  if (!THREE) throw new Error('three.js 를 불러오지 못했습니다');

  /* 오프닝은 첫 로드에서 한 번만. 뒤로 가기로 돌아왔거나 보고 있던 장면으로 복원된 때에는 재생하지 않는다 */
  const navType = performance.getEntriesByType?.('navigation')[0]?.type || 'navigate';
  const restoring = navType === 'back_forward' || navType === 'reload';
  const forceOpening = new URLSearchParams(window.location.search).has('opening');        // 확인용: ?opening 을 붙이면 다시 본다
  const deepLineup = window.location.hash === '#lineup';                                   // 주소 끝이 #lineup 이면 장비 라인업이 열린 채로 시작한다(lineup.js). 닫았을 때 BIT 장면이 보이게 그 지점에 선다
  const savedStop = deepLineup ? 2 : restoring ? clamp(parseInt(memory.get('lb:journey-stop'), 10) || 0, 0, STOPS.length - 1) : 0;   // 새로고침·뒤로 가기: 보고 있던 장면에서 다시 선다
  const playOpening = forceOpening || (!reduce && navType !== 'back_forward' && savedStop === 0);
  root.classList.add('is-step');                                                          // 페이지는 스크롤되지 않는다(journey.css)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000105, 1);
  const scene = new THREE.Scene();
  scene.environment = buildEnvironment(THREE, renderer);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 1800);

  const shared = { city: { value: 0.3 }, sweep: { value: new THREE.Vector4(99, 0, 0, 0) }, cur: { value: new THREE.Vector3(0, -50, 0) }, curAmt: { value: 0 }, lamp: { value: new THREE.Vector3(0, 0, 0) } };
  const bus = buildBus(THREE, shared);
  scene.add(bus.group);
  const path = []; for (let g = 0.15; g <= G; g += 0.01) path.push([distanceAt(g), laneZ(g)]);
  const world = buildWorld(THREE, scene, { mobile, bodyGeometry, path });
  const stop = buildStop(THREE, scene, STOP);
  const node = buildNode(THREE, scene);
  /* WITH US 의 유리 배너와, 그 위에 얹는 타일별 요소: 타일의 내용(심벌·이름)을 HTML 로 그리고(withus.js 의 fill·place: 3D 의 해상도와 상관없이 또렷하다) 포인터를 받는다
     (주소가 있는 기관의 칸은 새 창으로 열고, 마지막 칸은 문의 양식을 연다) */
  const withus = buildWithus(THREE, scene, { mobile, sharpLayer: 1 }); let wuTall = false;   // sharpLayer 1 = 아래의 SHARP(빛 번짐 뒤에 그리는 층)
  const wuHot = document.createElement('div'); wuHot.className = 'wu-hot'; stage.appendChild(wuHot); let wuCells = [];
  const wuLayout = (tall) => { wuTall = tall; withus.setTall(tall); wuHot.textContent = '';
    wuCells = withus.cells().map((c) => { let el;
      if (c.org && c.org.url) { el = document.createElement('a'); el.href = c.org.url; el.target = '_blank'; el.rel = 'noopener'; el.setAttribute('aria-label', `${c.org.name} 서비스 화면 열기(새 창)`); }
      else if (c.org) { el = document.createElement('div'); }                                                           // 주소가 없는 기관: 포인터에만 반응한다(불이 켜진다)
      else { el = document.createElement('button'); el.type = 'button'; el.setAttribute('aria-label', c.next.sub); el.addEventListener('click', () => inquiry.show(el)); }
      el.className = 'wu-hot__a'; if (el.tagName !== 'DIV') el.tabIndex = -1; wuHot.appendChild(el); withus.fill(el, c.i, tall);   // 링크·버튼은 지점에 섰을 때만 Tab 으로 갈 수 있다
      el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') withus.hover(c.i, true); }); el.addEventListener('pointerleave', () => withus.hover(c.i, false));
      el.addEventListener('focus', () => withus.hover(c.i, true)); el.addEventListener('blur', () => withus.hover(c.i, false));
      return { c, el }; }); wuHotOn = false; wuHot.classList.remove('is-on'); };
  let wuHotOn = false, wuM = 0;                                                             // wuM: 타일이 제자리에 섰을 때 1m 가 화면에서 몇 px 인지(내용 요소의 크기 기준)
  wuLayout(stage.clientWidth / Math.max(1, stage.clientHeight) < 0.9);
  document.querySelectorAll('[data-withus-n]').forEach((el) => { el.textContent = WITHUS.orgs.length; });

  /* BIS 장면의 배경 흐림: 스마트폰이 올라오면 그 뒤의 장면을 한 번 그려 흐리게 깔고, 스마트폰·노드·전달의 빛만 그 위에 또렷하게 그린다.
     또렷하게 남길 것은 1번 층(layer)에 둔다. 흐림이 없을 때는 두 층을 한 번에 그린다 */
  const SHARP = 1;
  /* 화면 마감(FX.post)의 빛 번짐: 다 그린 화면을 그대로 떠서(장면을 다시 그리지 않는다) 밝은 곳만 1/4 크기로 남기고, 흐리게 해서, 화면에 더한다.
     가장자리 어둡게·입자·대비 보정은 캔버스 위의 CSS 로 한다(journey.css 의 .fx-post, .grade) */
  const post = FX.post ? { w: 0, h: 0, copy: null, a: null, b: null, size: new THREE.Vector2(), zero: new THREE.Vector2(0, 0), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene: new THREE.Scene(), quad: new THREE.Mesh(new THREE.PlaneGeometry(2, 2)) } : null;
  if (post) {
    root.classList.add('fx-post'); if (mobile) root.classList.add('fx-lite'); post.quad.frustumCulled = false;   // fx-lite: 작은 화면에서는 캔버스의 CSS 보정과 입자를 쓰지 않는다(화면 전체를 한 번 더 합성하는 비용) post.scene.add(post.quad);
    const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', flat = { depthTest: false, depthWrite: false };
    post.bright = new THREE.ShaderMaterial({ ...flat, uniforms: { tMap: { value: null }, uPx: { value: new THREE.Vector2() } }, vertexShader: vs, fragmentShader: `uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv;
      void main() { vec3 c = (texture2D(tMap, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, 1.0)).rgb) * 0.25;
        gl_FragColor = vec4(c * smoothstep(0.56, 0.9, dot(c, vec3(0.2126, 0.7152, 0.0722))), 1.0); }` });   // 밝기로 고른다: 차체의 파랑은 밝기가 낮아서 번지지 않고, 등·창·전광판만 번진다
    post.blur = new THREE.ShaderMaterial({ ...flat, uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: vs, fragmentShader: `uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
      void main() { vec3 c = texture2D(tMap, vUv).rgb * 0.227; c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316; c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }` });
    post.add = new THREE.ShaderMaterial({ ...flat, transparent: true, blending: THREE.AdditiveBlending, uniforms: { tMap: { value: null }, uK: { value: 0.6 } }, vertexShader: vs, fragmentShader: 'uniform sampler2D tMap; uniform float uK; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tMap, vUv).rgb * uK, 1.0); }' });
  }
  const bloom = () => {
    renderer.getDrawingBufferSize(post.size); const bw = post.size.x, bh = post.size.y;
    if (post.w !== bw || post.h !== bh) {                                                    // 화면 크기가 바뀌면 다시 만든다
      post.w = bw; post.h = bh; for (const t of [post.copy, post.a, post.b]) if (t) t.dispose();
      post.copy = new THREE.DataTexture(null, bw, bh, THREE.RGBFormat); post.copy.minFilter = post.copy.magFilter = THREE.LinearFilter; post.copy.generateMipmaps = false; post.copy.needsUpdate = true;
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false }; post.a = new THREE.WebGLRenderTarget(Math.ceil(bw / 4), Math.ceil(bh / 4), o); post.b = new THREE.WebGLRenderTarget(Math.ceil(bw / 4), Math.ceil(bh / 4), o);
    }
    renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(post.zero, post.copy);
    const pass = (m, target) => { post.quad.material = m; renderer.setRenderTarget(target); renderer.render(post.scene, post.cam); };
    post.bright.uniforms.tMap.value = post.copy; post.bright.uniforms.uPx.value.set(1 / bw, 1 / bh); pass(post.bright, post.a);
    for (const r of mobile ? [1.7] : [1, 2.4]) {                                              // 좁게 한 번, 넓게 한 번: 가까이는 또렷하게, 멀리까지 은은하게(작은 화면에서는 한 번만)
      post.blur.uniforms.tMap.value = post.a.texture; post.blur.uniforms.uDir.value.set(r / post.a.width, 0); pass(post.blur, post.b);
      post.blur.uniforms.tMap.value = post.b.texture; post.blur.uniforms.uDir.value.set(0, r / post.a.height); pass(post.blur, post.a);
    }
    post.add.uniforms.tMap.value = post.a.texture; renderer.autoClear = false; pass(post.add, null); renderer.autoClear = true;
  };
  const refl = FX.wet && !mobile ? new THREE.WebGLRenderTarget(1024, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }) : null, mir = new THREE.PerspectiveCamera();
  if (refl) world.U.uRefl.value = refl.texture;
  let reflOn = !!refl;                                                                       // 느린 기기에서는 frame 의 속도 판단이 끈다
  stop.phone.traverse((o) => o.layers.set(SHARP)); for (const m of stop.sharp) m.layers.set(SHARP); for (const m of node.parts) m.layers.set(SHARP);
  scene.traverse((o) => { if (o.isLight) o.layers.enableAll(); });
  const blurRT = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); blurRT.texture.encoding = THREE.sRGBEncoding;
  const blurRT2 = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); blurRT2.texture.encoding = THREE.sRGBEncoding;
  const blurRT3 = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); blurRT3.texture.encoding = THREE.sRGBEncoding;   // 흐리는 두 단계는 절반 해상도에서 한다(흐린 그림에는 충분하고 훨씬 가볍다)
  /* 초점이 가까운 스마트폰에 맞은 사진처럼 흐린다: 두 번에 나눠(원반 36점 × 2, 두 번째는 방향을 돌려서) 고르게 퍼뜨리고,
     첫 번째에서는 밝은 점에 무게를 더 줘서 창문과 조명이 둥근 빛망울로 남게 한다. 섞는 계산은 대략의 선형 공간에서 한다.
     배경은 통째로 어둡게 누르지 않고, 스마트폰에서 멀어질수록 조금씩 어두워지게 한다 */
  const blurU = { tMap: { value: blurRT.texture }, uPx: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uRot: { value: 0 }, uBoost: { value: 0 } };
  const outU = { tMap: { value: blurRT3.texture }, tSharp: { value: blurRT.texture }, uMix: { value: 1 }, uDim: { value: 0 }, uCen: { value: new THREE.Vector2(0.5, 0.5) }, uAsp: { value: 1.6 } };
  const blurScene = new THREE.Scene(), outScene = new THREE.Scene(), blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  { const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: blurU, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uK; uniform float uRot; uniform float uBoost;
        void main() { vec3 c0 = texture2D(tMap, vUv).rgb; c0 *= c0; float w0 = 0.6 * (1.0 + uBoost * dot(c0, vec3(0.3, 0.59, 0.11))); vec3 acc = c0 * w0; float wsum = w0;
          for (int i = 1; i <= 36; i++) { float fi = float(i), r = sqrt(fi / 36.0), a = fi * 2.39996323 + uRot; vec2 o = vec2(cos(a), sin(a)) * r * uK; vec3 c = texture2D(tMap, vUv + o * uPx).rgb; c *= c;
            float w = 1.0 + uBoost * dot(c, vec3(0.3, 0.59, 0.11)); acc += c * w; wsum += w; }
          gl_FragColor = vec4(sqrt(acc / wsum), 1.0); }` })); quad.frustumCulled = false; blurScene.add(quad);
    /* 마지막: 흐린 그림을 화면에 편다. 흐림이 막 시작될 때는 원래 그림과 섞어 해상도가 갑자기 달라 보이지 않게 한다 */
    const out = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: outU, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform sampler2D tSharp; uniform vec2 uCen; uniform float uMix; uniform float uDim; uniform float uAsp;
        void main() { vec3 col = texture2D(tMap, vUv).rgb; if (uMix < 0.999) col = mix(texture2D(tSharp, vUv).rgb, col, uMix);
          float v = smoothstep(0.12, 0.95, length((vUv - uCen) * vec2(uAsp, 1.0)));
          gl_FragColor = vec4(col * (1.0 - uDim * (0.3 + 0.7 * v)), 1.0); }` })); out.frustumCulled = false; outScene.add(out); }
  const updateCopy = setupCopy();

  /* 그리는 화소 수. 화소 배율이 1 을 넘는 화면에서는 PX_MAX 안쪽으로만 그리고(캔버스는 화면 크기로 늘어난다),
     그래도 프레임이 밀리는 기기에서는 quality 를 단계로 낮춘다(아래 frame 의 tune). 문구·내비게이션 같은 HTML 은 영향을 받지 않는다 */
  const PX_MAX = mobile ? 1.7e6 : 2.6e6, dprCap = mobile ? 1.5 : 2;
  let W = 1, H = 1, dpr = 1, quality = 1;
  /* BIS 문구가 차지하는 자리(글자 기준): 가운데에 서는 스마트폰이 문구를 덮지 않게 하고, 노드의 표지를 왼쪽에 둘 수 있는지 볼 때 쓴다 */
  const bisCopy = document.querySelector('.copy[data-scene="4"]'), copyBox = { right: 0, top: 0, bottom: 0, railTop: 1e9 }, rail = $('.rail'), copyBot = [0, 0, 0, 0, 0, 0];
  const measureCopy = () => { if (!bisCopy) return; const sr = stage.getBoundingClientRect(), rg = document.createRange(); let r = 0, t = 1e9, b = 0;
    bisCopy.querySelectorAll('.copy__name, .copy__head, .copy__desc').forEach((el) => { rg.selectNodeContents(el); for (const q of rg.getClientRects()) { if (q.width < 1) continue; r = Math.max(r, q.right - sr.left); t = Math.min(t, q.top - sr.top); b = Math.max(b, q.bottom - sr.top); } });
    copyBox.right = r; copyBox.top = t; copyBox.bottom = b; copyBox.railTop = rail ? rail.getBoundingClientRect().top - sr.top : 1e9;
    document.querySelectorAll('.copy[data-scene]').forEach((el, i) => { let bb = 0;                                    // 장면마다 문구(버튼 포함)의 아래 끝: 세로 화면에서 장면을 그 아래 빈 자리에 맞춘다(frame 의 fit)
      el.querySelectorAll('.copy__name, .copy__head, .copy__desc').forEach((q) => { rg.selectNodeContents(q); for (const k of rg.getClientRects()) if (k.width >= 1) bb = Math.max(bb, k.bottom - sr.top); });
      const cta = el.querySelector('.cta'); if (cta) bb = Math.max(bb, cta.getBoundingClientRect().bottom - sr.top);
      if (i < copyBot.length) copyBot[i] = bb; }); };
  const resize = () => { W = stage.clientWidth; H = stage.clientHeight; dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, dprCap, Math.max(1, Math.sqrt(PX_MAX / Math.max(1, W * H)))) * quality); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    blurRT.setSize(Math.max(4, Math.round(W * dpr)), Math.max(4, Math.round(H * dpr))); blurRT2.setSize(Math.max(4, Math.round(W * dpr * 0.5)), Math.max(4, Math.round(H * dpr * 0.5))); blurRT3.setSize(Math.max(4, Math.round(W * dpr * 0.5)), Math.max(4, Math.round(H * dpr * 0.5))); blurU.uPx.value.set(1 / Math.max(1, W), 1 / Math.max(1, H)); if ((W / Math.max(1, H) < 0.9) !== wuTall) wuLayout(!wuTall); measureCopy(); };
  new ResizeObserver(resize).observe(stage); resize();
  document.fonts?.ready.then(() => { stop.redraw(); bus.setSign(); measureCopy(); });
  window.addEventListener('journey:layout', () => requestAnimationFrame(measureCopy));

  /* 입력 */
  const ptr = { x: 0, y: 0, sx: 0, sy: 0, px: -100, py: -100, on: false };
  const dot = $('.cursor__dot'), ring = $('.cursor__ring'), ringPos = { x: -100, y: -100 };
  if (fine) root.classList.add('has-cursor');
  window.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    ptr.px = e.clientX; ptr.py = e.clientY; ptr.on = e.pointerType !== 'touch';
    if (fine) dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { ptr.on = false; });

  /* 진행률을 정하는 입력: 페이지는 스크롤되지 않고, 입력 한 번이 한 장면을 넘긴다 */
  let pTarget = STOPS[savedStop], p = pTarget;
  const nearest = (v) => STOPS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  /* 지점 사이의 재생. stopNow: 향하고 있는(또는 서 있는) 지점, play: 재생 중인 이동 { from, to(시간 좌표), dur, el, rate, dir } */
  let stopNow = savedStop, play = null, jumpTo = null;   // jumpTo: 두 장면 이상 떨어진 곳으로 갈 때(내비게이션, Home·End)는 사이를 재생하지 않고 짧게 어두워졌다가 그 장면에서 밝아진다
  const remember = () => memory.set('lb:journey-stop', String(stopNow));
  const goStop = (i, instant = false) => {
    i = clamp(Math.round(i), 0, STOPS.length - 1); stopNow = i;
    if (reduce || instant) { play = null; pTarget = STOPS[i]; if (instant) { p = pTarget; jumpTo = null; fadeTarget = 1; } return; }   // 동작 줄이기: 이동 없이 짧은 페이드로 바뀐다(frame 의 reduce 처리)
    const near = STOPS.reduce((k, v, n) => (Math.abs(v - pTarget) < Math.abs(STOPS[k] - pTarget) ? n : k), 0);
    if (Math.abs(i - near) >= 2) { play = null; jumpTo = STOPS[i]; return; }
    if (jumpTo !== null) { jumpTo = null; fadeTarget = 1; }                               // 건너뛰려고 어두워지던 중에 가까운 곳으로 바뀌었다: 건너뛰기를 거두고 화면을 다시 밝힌다(2026-12-22. 이 줄이 없어서 화면이 꺼진 채 남았다)
    const from = toT(pTarget), to = toT(STOPS[i]), dist = Math.abs(to - from);
    if (dist < 1e-4) { play = null; pTarget = STOPS[i]; return; }
    play = { from, to, dir: to > from ? 1 : -1, dur: Math.max(0.5, dist * (to > from ? 1 : BACK_RATE)), el: 0, rate: 1 };   // 되돌아갈 때는 조금 빠르게
  };
  /* 입력 한 번(d = 1 다음, -1 이전). 이동 중에 같은 방향으로 또 들어오면 남은 길을 빨리 감고(FAST_RATE), 한 번 더 들어오면 가장 빠르게 감는다(FAST_MAX).
     몇 번이 들어와도 다음 지점에서 선다: 여러 번 굴렸다고 장면을 건너뛰지 않는다(2026-12-22. 이전에는 세 번째부터 다음 지점으로 넘어가며 페이드로 건너뛰었다).
     반대 방향이면 그 자리에서 되돌아간다. busy: 첫 화면이 그려지기 전(불러오는 동안)과 문의 양식·장비 라인업이 열려 있는 동안에는 입력을 받지 않는다 */
  const busy = () => frames < 2 || modalOpen();
  const stepBy = (d) => {
    if (busy() || jumpTo !== null) return;                                                // 내비게이션으로 건너뛰는 짧은 페이드 동안에도 받지 않는다
    if (play && d === play.dir) { play.rate = play.rate === 1 ? FAST_RATE : Math.max(play.rate, FAST_MAX); return; }
    goStop(stopNow + d);
  };
  {
    /* 휠: 한 번의 굴림(트랙패드는 한 번의 쓸기)을 하나로 센다. 관성으로 이어지는 신호는 세지 않는다.
       묶음: 신호 사이가 0.16초 넘게 비면 새 묶음이다. 한 묶음 안에서 같은 방향으로 쌓인 양(wSum)이 4px 을 넘는 순간 한 번 넘긴다.
         첫 신호가 약한 쓸기(1, 2, 4 … 처럼 천천히 커지는 트랙패드)도 쌓여서 넘어간다(2026-12-22. 이전에는 첫 신호가 3 미만이면 그 쓸기 전체를 놓쳤다).
       방향이 바뀌면 그 방향으로 6px 이 쌓이는 순간 새 입력으로 본다(관성 중에 반대로 쓸거나, 굴리자마자 반대로 굴린 경우).
         관성 끝의 작은 흔들림(반대 방향 1px 뒤에 다시 원래 방향)으로는 넘어가지 않는다: 이미 넘긴 방향은 아래의 '다음 쓸기' 조건을 채워야 한다.
       같은 방향의 다음 쓸기(관성이 끝나기 전에 또 쓸었을 때): 넘긴 지 0.32초가 지났고, 세기가 직전의 1.6배 + 6 을 넘거나(갑자기 커짐)
         넘긴 뒤의 가장 약했던 세기의 2.5배 + 8 을 넘으면(줄어들다가 다시 천천히 커짐) 새 입력으로 본다.
       시각은 신호가 만들어진 때(timeStamp)로 잰다: 화면이 버벅여 신호가 늦게 처리되어도 한 번의 굴림이 여러 번으로 세어지지 않는다 */
    let wLast = 0, wLock = 0, wAbs = 0, wMin = 1e9, wSum = 0, wDir = 0, wFired = 0;      // wFired: 이 묶음에서 마지막으로 넘긴 방향(0 = 아직 없음)
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || modalOpen()) return;                                               // 확대·축소는 브라우저에 맡긴다. 문의 양식·장비 라인업 안에서는 그 화면이 스크롤된다
      e.preventDefault();
      const now = e.timeStamp || performance.now(), dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY, a = Math.abs(dy);
      if (now - wLast > 160) { wSum = 0; wDir = 0; wFired = 0; wAbs = 0; wMin = 1e9; }      // 새 묶음
      wLast = now;
      if (a < 1 || a < Math.abs(e.deltaX)) return;                                         // 세기가 없는 신호와 가로 쓸기는 세지 않는다(직전 세기도 그대로 둔다)
      const dir = dy > 0 ? 1 : -1;
      if (dir !== wDir) { wDir = dir; wSum = 0; }                                          // 방향이 바뀌었다: 그 방향으로 다시 쌓는다
      wSum += a;
      const first = wFired !== dir && wSum >= (wFired ? 6 : 4);                            // 이 묶음에서 이 방향으로는 아직 넘기지 않았다(반대로 돌아선 경우는 6px)
      const again = wFired === dir && now - wLock > 320 && (a > wAbs * 1.6 + 6 || a > wMin * 2.5 + 8);   // 같은 방향의 다음 쓸기
      if (first || again) { wFired = dir; wLock = now; wMin = a; stepBy(dir); }
      else if (wFired === dir) wMin = Math.min(wMin, a);
      wAbs = a;
    }, { passive: false });
    /* 키보드: 아래·위 방향키, PageDown·PageUp, 스페이스(버튼 위에서는 버튼의 동작이 먼저다), Home·End */
    window.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || busy()) return;
      const onCtl = !!e.target?.closest?.('a, button, input, textarea, select'), k = e.key;
      if (k === 'Home') { e.preventDefault(); if (!e.repeat) goStop(0); return; }
      if (k === 'End') { e.preventDefault(); if (!e.repeat) goStop(STOPS.length - 1); return; }
      const d = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey && !onCtl) ? 1 : k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey && !onCtl) ? -1 : 0;
      if (d) { e.preventDefault(); if (!e.repeat) stepBy(d); }                              // 키를 누르고 있을 때 오는 반복 신호는 세지 않는다(2026-12-22. 누르고 있으면 끝 장면까지 가 버렸다)
    });
    /* 터치: 위로 쓸면 다음, 아래로 쓸면 이전 */
    let ts = null;
    window.addEventListener('touchstart', (e) => { ts = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
    window.addEventListener('touchmove', (e) => { if (e.touches.length === 1 && e.cancelable && !modalOpen()) e.preventDefault(); }, { passive: false });   // 한 손가락 쓸기만 가로챈다(두 손가락 확대는 그대로)
    window.addEventListener('touchend', (e) => { if (!ts || busy()) { ts = null; return; } const c = e.changedTouches[0], dx = c.clientX - ts.x, dy = c.clientY - ts.y; ts = null; if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.2) stepBy(dy < 0 ? 1 : -1); }, { passive: true });
  }
  /* 마지막으로 보던 장면을 기억해 둔다(이 탭 안에서만, 개인정보 없음): 새로고침·뒤로 가기에서 그 장면으로 돌아온다 */
  window.addEventListener('pagehide', remember);
  window.addEventListener('pageshow', (e) => { if (e.persisted) last = performance.now(); });
  /* 아래 진행 내비게이션과 왼쪽 위 로고: 누르면 그 장면으로 간다(data-go = 지점 번호 0~5) */
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); if (frames >= 2) goStop(+b.dataset.go); }));

  const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), boxLocal = new THREE.Box3(new THREE.Vector3(-5.6, 0.2, -1.5), new THREE.Vector3(5.7, 3.4, 1.5)), boxW = new THREE.Box3();
  const railMark = $('.rail__mark'), railItems = [...document.querySelectorAll('.rail li')], railCount = $('.rail__count b'); let railNow = -1;
  let wuLeft = -1, wuBusX = 0, wuMove = 0;
  const look = new THREE.Vector3(), signal = new THREE.Vector3(), nodeAt = new THREE.Vector3(), pr = new THREE.Vector3(), boxHot = new THREE.Box3();

  /* 정보 노드의 표지(노선번호·운행 상태)와 선택: 버스나 노드에 올리기·키보드 초점·탭 → 노드·링크 선·노선이 함께 강조되고 짧은 정보가 펼쳐진다 */
  const tag = $('.node-tag'), tagNo = $('.node-tag__no'), tagSt = $('.node-tag__st'), tagDest = $('.node-tag__dest'), tagBar = $('.node-tag__bar i'), tagNextK = $('.node-tag__next span'), tagNextV = $('.node-tag__next b');
  const sel = { pinned: false, over: false, focus: false, bus: false, s: 0, w: 0, h: 0, text: '', shown: false, hot: false, compact: false, seg: -1 };
  if (tag) {
    tagNo.textContent = ROUTE.no; tagDest.textContent = ROUTE.dest;
    tag.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') sel.over = true; });
    tag.addEventListener('pointerleave', () => { sel.over = false; });
    tag.addEventListener('focus', () => { sel.focus = tag.matches(':focus-visible'); });
    tag.addEventListener('blur', () => { sel.focus = false; });
    tag.addEventListener('click', () => { sel.pinned = !sel.pinned; });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { sel.pinned = false; sel.focus = false; } });
    /* 탭: 버스를 누르면 선택, 다른 곳을 누르면 해제(끌어서 스크롤한 것은 탭으로 보지 않는다) */
    let down = null;
    window.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
    window.addEventListener('pointerup', (e) => {
      if (modalOpen() || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10 || performance.now() - down.t > 600 || e.target.closest?.('.node-tag, a, button')) return;
      const r = stage.getBoundingClientRect();
      ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) }, camera);
      const onBus = sel.shown && !!ray.ray.intersectBox(boxHot, hit);
      sel.pinned = e.pointerType === 'touch' ? (onBus ? !sel.pinned : false) : onBus ? sel.pinned : false;
    }, { passive: true });
  }
  let last = performance.now(), born = 0, time = 0, frames = 0, fade = 1, fadeTarget = 1, cursorAmt = 0, veilOn = false;
  if (playOpening && FX.descent) root.classList.add('is-opening');
  if (playOpening) root.classList.add('is-intro');                                             // 헤더 로고와 내비게이션은 로더 뒤에서 미리 숨겨 둔다(로더가 걷히는 동안 비쳐 보이지 않게)
  const tune = { t: 0, n: 0, skip: 0, trial: null, fail: 0, off: false };                    // 느린 기기에서 화소 수를 낮추는 판단
  let railDim = false;

  function frame(now) {
    if (lineup.covering) { last = now; requestAnimationFrame(frame); return; }               // 장비 라인업이 화면을 완전히 덮은 동안에는 그리지 않는다(뒤가 보이지 않는다). 닫으면 멈췄던 자리에서 이어진다
    const rawMs = now - last, dt = Math.min(0.05, rawMs / 1000); last = now;
    if (!born) born = now;                                                                  // 오프닝의 시계는 첫 장면이 그려지는 순간부터 간다
    const sec = playOpening ? (window.__JOURNEY_SEC ?? (now - born) / 1000) : 99;           // __JOURNEY_SEC: 오프닝의 한 순간을 멈춰서 확인할 때
    time += reduce ? 0 : dt;
    /* 느린 기기: 1.5초 동안의 평균 프레임 시간이 21ms(초당 약 48장)를 넘으면 그리는 화소 수를 한 단계 낮춘다(1 → 0.82 → 0.67 → 0.55).
       낮춰도 나아지지 않으면 화소 수 때문이 아니므로 되돌리고, 두 번 그러면 더 시도하지 않는다. 창이 가려져 프레임이 띄엄띄엄 올 때(250ms 이상)는 세지 않는다 */
    if (sec > 4 && !tune.off && !reduce && window.__JOURNEY_LOCK !== true) {
      if (rawMs >= 250) { tune.t = tune.n = 0; }
      else if (tune.skip > 0) tune.skip--;
      else { tune.t += rawMs; tune.n++;
        if (tune.t > 1500) { const avg = tune.t / tune.n; tune.t = tune.n = 0;
          if (tune.trial) { if (avg > tune.trial.avg * 0.9) { quality = tune.trial.q; if (++tune.fail >= 2) tune.off = true; tune.skip = 8; resize(); } tune.trial = null; }
          else if (avg > 21 && reflOn) { reflOn = false; world.U.uReflK.value = 0; tune.skip = 8; }   // 느리면 먼저 젖은 노면의 비친 장면(장면을 한 번 더 그린다)을 끈다. 그래도 느리면 아래에서 화소 수를 낮춘다
          else if (avg > 21 && quality > 0.56) { tune.trial = { avg, q: quality }; quality = Math.max(0.55, quality * 0.82); tune.skip = 8; resize(); } } }
    }

    /* 진행률. 동작 줄이기에서는 이동 없이 정해진 구도 사이를 짧은 페이드로 바꾼다 */
    if (reduce) {
      const want = nearest(pTarget);
      if (want !== p) { fadeTarget = 0; if (fade < 0.03) { p = want; fadeTarget = 1; } }
      fade += (fadeTarget - fade) * (1 - Math.exp(-dt * 12)); canvas.style.opacity = fade.toFixed(3);
    } else {                                                                               // 지점 사이를 정해진 빠르기로 재생한다
      if (jumpTo !== null) { fadeTarget = 0; if (fade < 0.03) { pTarget = jumpTo; jumpTo = null; fadeTarget = 1; } }
      else if (play) { play.el += dt * play.rate; const x = Math.min(1, play.el / play.dur); pTarget = fromT(play.from + (play.to - play.from) * glide(x)); if (x >= 1) { pTarget = STOPS[stopNow]; play = null; } }
      p = pTarget;
      if (fade !== fadeTarget) { fade += (fadeTarget - fade) * (1 - Math.exp(-dt * 12)); if (Math.abs(fadeTarget - fade) < 0.004) fade = fadeTarget; canvas.style.opacity = fade.toFixed(3); }
    }

    /* ── 오프닝(시간 기준, 약 2.5초). 스크롤 구도 위에 얹는 변화라서, 도중에 스크롤하면 그만큼 옅어지며 스크롤 구도로 합류한다 ──
       0.0 앞머리 모서리와 전조등이 화면 가까이. 버스가 굴러 들어오고 카메라가 붙어 간다(차선이 스쳐 지나간다)
       0.25~1.45 가는 빛이 차체 곡면을 따라 앞에서 뒤로 → 0.6~2.2 카메라가 물러나며 전면과 측면이 드러난다
       1.2~2.2 빛이 노면을 따라 짧게 흐른다 → 1.45 헤더 로고, 1.75 헤드라인 → 2.5 스크롤 시작 구도에 정착
       (첫 로드의 중앙 로고는 이 오프닝보다 앞, 불러오는 동안의 검정 화면에 있다: index.html 의 .loader) */
    const oJoin = 1 - smooth(0.015, 0.16, p);                                               // 스크롤로 떠나면 오프닝의 몫이 줄어든다
    /* 내려오는 오프닝(FX.descent). 불빛이 도시에서 버스로 옮겨 온다. 실제로 일어날 법한 것만 쓴다(차체를 가르는 빛, 노면을 달리는 빛은 뺐다):
       0~0.9   로딩 화면이 걷힌다. 길 건너 건물의 창에는 불이 켜져 있고, 버스는 불이 모두 꺼진 채 서 있다(길 건너 3층 높이에서 본다)
       0.9~2.9 건물의 창이 제각각의 때에 하나씩 꺼진다
       1.5~3.2 버스에 불이 들어온다. 등 하나하나는 짧게(0.2~0.3초) 켜지고, 차례에 박자가 있다: 실내등이 앞에서 뒤로 → 주간주행등·강조선 → 전조등 → 전광판
       0~5.2   카메라는 첫 프레임부터 아주 천천히 움직이기 시작해 내려오고, 끝에서 길게 속도를 줄인다. 버스는 내내 화면의 같은 자리에 있다
       4.55 헤더 로고 → 4.85 헤드라인 → 5.5 스크롤 시작 */
    const ign = FX.descent, live = ign && sec < 99, T = ign ? D_T : 0;                      // T: 이전 오프닝의 시각에 더하는 값(문구·시선 반응이 시작하는 때)
    const on = (t0, d) => smooth(t0, t0 + d, sec);
    const oCam = (ign ? (sec < 99 ? (1 - clamp(sec / D_END, 0, 1) ** 2.6) ** 3 : 0) : 1 - easeIO(clamp((sec - 0.1) / 2.4, 0, 1))) * oJoin;   // 시작 자리 쪽으로 물러나 있는 정도 1 → 0
    const oRoll = ign ? 0 : -10 * (1 - clamp(sec / 1.85, 0, 1)) ** 2.2 * oJoin;             // 이전 오프닝: 멈추기 전 마지막 10m 를 굴러 들어온다. 내려오는 오프닝: 서 있다
    const oSweep = ign ? 1 : easeIO(clamp((sec - 0.25) / 1.2, 0, 1));
    const oHead = ign ? on(D_HEAD, 0.3) : 0.82 + 0.18 * smooth(0, 0.6, sec) + 0.16 * Math.exp(-(((sec - 0.9) / 0.22) ** 2));
    const oDrl = ign ? on(D_DRL, 0.22) : oHead, oSign = ign ? on(D_SIGN, 0.22) : Math.min(1, oHead);
    const oCabin = sec >= 99 ? 1 : ign ? smooth(D_CABIN[0], D_CABIN[1] + 0.1, sec) : smooth(0.7, 1.7, sec);
    const oWake = live ? clamp((sec - D_CABIN[0]) / (D_CABIN[1] - D_CABIN[0]), 0, 1) : 1;      // 실내등이 앞에서 뒤로 들어온 정도
    const oLit = (ign ? 0.72 * (1 - smooth(D_CABIN[0], D_SIGN + 0.4, sec)) : 1 - smooth(1.2, 1.75, sec)) * oJoin;   // 내려오는 오프닝: 불이 꺼진 동안 차체 전체가 고르게 어둡다
    const oPulse = ign ? 1 : clamp((sec - 1.2) / 1.0, 0, 1);
    const oOpen = ign ? smooth(3.0, 4.8, sec) : smooth(1.1, 2.3, sec);                      // 도시의 시작점이 드러나는 정도
    const oSleep = live ? smooth(D_CITY[0], D_CITY[1], sec) * (1 - smooth(0.02, 0.12, p)) : 0;   // 건물의 창이 꺼진 정도. 스크롤로 떠나면 다시 켜진다(도시가 드러나는 장면)
    const oWave = live ? (1 - smooth(D_CITY[1] + 0.1, D_CITY[1] + 1.5, sec)) * oJoin : 0;      // 둘레의 건물이 보이는 정도: 창이 다 꺼진 뒤에 건물도 어둠에 잠긴다
    const oVeil = 1;                                                                        // 장면은 처음부터 보인다: 로더의 배경이 이 첫 프레임을 흐리게 만든 사진이라서, 로더가 걷히면 같은 구도가 그대로 또렷해진다(예전에는 검정에서 서서히 나타났다)

    const dist = distanceAt(p) + oRoll, busX = dist, busZ = laneZ(p);
    const ddx = distanceAt(p + 0.004) - distanceAt(p - 0.004), ddz = laneZ(p + 0.004) - laneZ(p - 0.004);
    const roadIn = smooth(0.08, 0.2, p);

    /* 버스: 이동 거리만큼만 바퀴가 돈다(미끄러짐 없음) */
    bus.group.position.set(busX, 0, busZ); bus.group.rotation.y = ddx > 0.02 ? -Math.atan2(ddz, ddx) : 0;   // 차로를 옮길 때 차체가 살짝 돈다
    for (const w of bus.wheels) w.rotation.z = -dist / BUS.wheelRadius;
    bus.group.updateMatrixWorld(true);
    signal.set(SIGNAL.x, SIGNAL.y, SIGNAL.z).applyMatrix4(bus.group.matrixWorld);
    const headK = oHead * (0.6 + 0.4 * smooth(0.05, 0.16, p));
    const drlK = oDrl * (0.6 + 0.4 * smooth(0.05, 0.16, p));
    bus.lamps.head.color.setRGB(0.9 * headK, 0.97 * headK, headK); bus.lamps.drl.color.setRGB(0.6 * drlK, 0.86 * drlK, drlK);
    bus.lamps.sign.color.setScalar(oSign); bus.lamps.cyan.color.setRGB(0.12 * oDrl, 0.6 * oDrl, 0.85 * oDrl);
    /* 제동등: 정류장으로 속도를 줄이기 시작할 때(1.197)부터 다시 출발할 때까지. 방향지시등: 바깥 차로로 옮길 때는 문 쪽, 출발해 안쪽 차로로 돌아올 때는 운전석 쪽 */
    const brake = FX.lamps ? smooth(1.19, 1.215, p) * (1 - smooth(TL.depart - 0.004, TL.depart + 0.012, p)) : 0;
    const blink = reduce ? 1 : (time * 1.45) % 1 < 0.55 ? 1 : 0;
    const sigR = FX.lamps ? smooth(1.025, 1.04, p) * (1 - smooth(1.3, 1.325, p)) * blink : 0, sigL = FX.lamps ? smooth(TL.depart + 0.005, TL.depart + 0.02, p) * (1 - smooth(TL.depart + 0.27, TL.depart + 0.3, p)) * blink : 0;
    bus.lamps.tail.color.setRGB((0.1 + 0.32 * Math.min(1, oDrl)) * (1 + 1.5 * brake), 0.012 + 0.05 * brake, 0.02 + 0.02 * brake); bus.lamps.haloTail.opacity = 0.8 * brake;
    bus.lamps.bars.visible = FX.bars; bus.lamps.barF.color.copy(bus.lamps.drl.color); bus.lamps.barR.color.copy(bus.lamps.tail.color).multiplyScalar(1.5); bus.lamps.mark.color.setRGB(1.0 * oDrl, 0.62 * oDrl, 0.2 * oDrl);
    bus.lamps.amberR.color.setRGB(0.07 + 0.93 * sigR, 0.016 + 0.5 * sigR, 0.001 + 0.06 * sigR); bus.lamps.haloR.opacity = 0.85 * sigR;
    bus.lamps.amberL.color.setRGB(0.07 + 0.93 * sigL, 0.016 + 0.5 * sigL, 0.001 + 0.06 * sigL); bus.lamps.haloL.opacity = 0.85 * sigL;
    bus.lamps.halo.opacity = 0.55 * Math.min(1.1, headK);

    /* 카메라 */
    const aspect = W / H, narrow = smooth(1.25, 0.6, aspect), c = cameraAt(p, narrow, aspect);
    if (oCam > 0.0005) {
      if (ign) { c.az += 15 * oCam; c.r *= 1 + 0.53 * oCam; c.h += lerp(9.3, 20, narrow) * oCam; c.ly += lerp(1.1, 1.7, narrow) * oCam; }   // 시작 자리(crane): 같은 쪽에서 조금 더 옆으로, 더 멀리, 3층 높이. 시선과 화면 안의 버스 자리는 그대로
      else { const o = OPEN.w, on2 = OPEN.n; for (const f of FIELDS) c[f] = lerp(c[f], lerp(o[f], on2[f], narrow), oCam); }
    }
    ptr.sx += ((ptr.on ? ptr.x : 0) - ptr.sx) * (1 - Math.exp(-dt * 3)); ptr.sy += ((ptr.on ? ptr.y : 0) - ptr.sy) * (1 - Math.exp(-dt * 3));
    const leave = smooth(1.02, 1.3, p), end = smooth(TL.depart + 0.04, 2.22, p);         // 도시 구도를 떠나는 정도, 마지막 장면으로 정리되는 정도
    const hold = stopHold(p);
    const far = Math.max((0.16 + (ign ? 0.45 * oWave : 0.3 * (1 - smooth(1.5, 2.6, sec)) * oJoin)) * (1 - leave), smooth(0.14, 0.36, p)) * (1 - 0.72 * end), net = smooth(0.64, 0.84, p) * (1 - leave), sig = smooth(0.52, 0.74, p) * (1 - leave), high = smooth(0.5, 0.74, p) * (1 - leave);
    const par = reduce ? 0 : (1 - 0.6 * high) * (1 - 0.86 * hold) * (1 - oCam);          // 정류장 구간에서는 전경의 기기가 흔들리지 않게 시선 반응을 줄인다
    /* 세로 화면 맞춤(2026-12-18): 세로 구도는 390×800 쯤을 기준으로 잡았다. 카카오톡 같은 앱 안 브라우저나 작은 휴대폰처럼 보이는 높이가 낮으면
       문구와 아래 내비게이션 사이의 빈 자리가 좁아져 장면이 문구·내비게이션과 겹친다. 그래서 장면마다 '꼭 보여야 하는 범위'(FIT_BOX, 기준 화면에서의 세로 위치)가
       지금 화면의 빈 자리 안에 들어오도록, 필요한 만큼만 물러나고(화각) 위아래로 옮긴다(vs). 자리가 넉넉하면 아무것도 바꾸지 않는다 */
    if (narrow > 0.001 && copyBot[0] > 0) {
      const a0 = 0.5 + c.vs, botAll = (Math.min(0.97 * H, copyBox.railTop) - 12) / H; let fz = 0, fd = 0;
      for (let i = 0; i < FIT_BOX.length; i++) {
        const wt = (i ? smooth(FIT_AT[i - 1][0], FIT_AT[i - 1][1], p) : 1) * (i < FIT_BOX.length - 1 ? 1 - smooth(FIT_AT[i][0], FIT_AT[i][1], p) : 1); if (wt <= 0) continue;
        if (!FIT_BOX[i]) { fz += wt; continue; }
        const top = (copyBot[i] + (i === 3 ? 6 : 10)) / H, bot = i === 3 ? (copyBot[i] + 60) / H : botAll, [s0, s1] = FIT_BOX[i];
        const z = clamp((bot - top) / (s1 - s0), 0.6, 1), b0 = a0 + (s0 - a0) * z, b1 = a0 + (s1 - a0) * z, d = b0 < top ? top - b0 : b1 > bot ? bot - b1 : 0;
        fz += wt * z; fd += wt * d; }
      const z = lerp(1, fz, narrow); c.fov = (Math.atan(Math.tan((c.fov * Math.PI) / 360) / z) * 360) / Math.PI; c.vs += fd * narrow;
    }
    /* WITH US: 카메라가 버스를 떠나 유리 배너의 정면에 선다. 배너가 문구 아래부터 내비게이션 위까지의 빈 자리에 꼭 들어오도록 거리와 위아래 자리를 그때그때 계산한다
       (화면의 비율이나 문구의 줄 수가 달라도 맞는다). 눈높이를 배너의 한가운데에 두어 기울지 않은 정면으로 본다 */
    const wuK = wuPin(p); let wuPose = null;
    if (p > 1.95) {                                                                        // 타일이 보일 수 있는 구간: 배너의 정면에 섰을 때의 구도와, 그때 1m 가 몇 px 인지
      const low = H < 520, top = (copyBot[4] > 0 ? copyBot[4] + (low ? 12 : 22) : 0.2 * H) / H, bot = (Math.min(0.97 * H, copyBox.railTop) - (wuTall || low ? 14 : 46)) / H;   // 가로 화면에서는 내비게이션 위의 '05 / 06' 자리만큼 더 띄운다(높이가 낮은 화면은 자리가 없어 붙인다)
      wuPose = poseOf(wuTall, aspect, top, Math.max(top + 0.2, bot), H); wuM = H / (wuPose.r * 2 * Math.tan((wuPose.fov * Math.PI) / 360));
    }
    if (wuK > 0) {
      const w = wuPose;
      c.az = lerp(c.az, 90, wuK); c.r = lerp(c.r, w.r, wuK); c.h = lerp(c.h, w.y, wuK); c.ly = lerp(c.ly, w.y, wuK); c.lx = lerp(c.lx, 0, wuK); c.lz = lerp(c.lz, 0, wuK);
      c.fov = lerp(c.fov, w.fov, wuK); c.shift = lerp(c.shift, 0, wuK); c.vs = lerp(c.vs, w.vs, wuK);
      const left = Math.round((W - (withus.layout.BW / (w.r * 2 * Math.tan((w.fov * Math.PI) / 360) * aspect)) * W) / 2); if (left !== wuLeft) { wuLeft = left; root.style.setProperty('--wu-left', `${Math.max(0, left)}px`); }   // 가로 화면에서 이 장면의 문구는 타일의 왼쪽 끝에 맞춘다(journey.css)
    }
    const ax = lerp(lerp(busX, STOP.x, hold), WU.x, wuK), az0 = lerp(lerp(busZ, STOP.z, hold), WU.z, wuK), parW = par * (1 - 0.85 * wuK);
    const az = ((c.az - ptr.sx * 2.6 * parW) * Math.PI) / 180, h = c.h + ptr.sy * 0.45 * parW;
    camera.position.set(ax + Math.cos(az) * c.r, Math.max(0.45, h), az0 + Math.sin(az) * c.r);
    look.set(ax + c.lx, c.ly, az0 + c.lz);
    const camFov = c.fov, shiftX = c.shift * (1 - narrow), shiftY = c.vs;
    camera.lookAt(look);
    camera.fov = camFov; camera.aspect = aspect;
    camera.setViewOffset(W, H, -W * shiftX, -H * shiftY, W, H);                            // 가로 화면: 문구는 왼쪽, 장면은 오른쪽 / 세로 화면: 문구는 위, 장면은 아래
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    /* 내려오는 오프닝: 불이 켜지기 전의 어둠(캔버스 전체를 어둡게 했다가 서서히 밝힌다) */
    if (oVeil < 1 || veilOn) { veilOn = oVeil < 1; canvas.style.transition = veilOn ? 'none' : ''; canvas.style.opacity = (fade * oVeil).toFixed(3); }
    /* 강조선을 흐르는 빛: 2.4초마다 뒤에서 앞으로. 도시 전체를 볼 때(BMS)와 정류장에서 정보가 전해지는 동안에는 더 밝다 */
    /* 측위의 빛의 때: 하나의 물결이 차체를 타고 내려가(PING_BODY 초, 4.45m) 그 빠르기 그대로 도로로 나간 뒤, 매끄럽게 빨라져서(PING_UP 초 동안) 도로를 따라 끝까지 간다(PING_ROAD 초). 나머지는 쉰다.
       빠르기가 끊기지 않게: 차체를 다 내려온 순간의 빠르기에서 출발해 PING_FAR 까지 부드럽게 올린다. 세기도 한 번에 이어진다: 지붕에서 서서히 나타나, 멀리 가면서 길게 사라진다 */
    const pingK = FX.ping && !reduce ? (sec < 99 ? smooth(1.3 + T, 2.0 + T, sec) : 1) : 0, pingT = (Number.isFinite(window.__JOURNEY_PING) ? window.__JOURNEY_PING : (time / PING_SEC) % 1) * PING_SEC;
    const pingB = clamp(pingT / PING_BODY, 0, 1), pingS = clamp(pingT - PING_BODY, 0, PING_ROAD), pingV = (1.5 * 4.45) / PING_BODY, pingA = Math.min(1, pingS / PING_UP);   // pingV: 차체를 다 내려왔을 때의 빠르기(m/s)
    const pingReach = 4.45 * pingB ** 1.5 + pingV * pingS + (PING_FAR - pingV) * (PING_UP * (pingA ** 3 - pingA ** 4 / 2) + Math.max(0, pingS - PING_UP)), pingFade = Math.min(1, pingT / 0.3) * (1 - pingS / PING_ROAD) ** 1.3;
    const wave = [pingReach, pingK * 0.4 * pingFade];
    {
      bus.setCity(FX.shine ? lerp(0.3, 1, Math.max(smooth(0.06, 0.2, p), oWave * (1 - oSleep))) : 0); bus.setPing(pingReach, pingK * 0.26 * pingFade, pingK * (0.25 + 0.75 * Math.exp(-pingT / 0.5))); }
    if (FX.flow) { const lit = sec < 99 ? smooth(1.3 + T, 2.0 + T, sec) : 1, strong = Math.max(net, smooth(TL.bit[0] - 0.01, TL.bit[0] + 0.01, p) * (1 - smooth(TL.bis[1], TL.bis[1] + 0.02, p)));
      bus.setFlow(lerp(-7, 7, (time / 2.4) % 1), reduce ? 0 : lit * (0.5 + 0.5 * strong)); }
    bus.cabin.setWake(oWake < 1 ? lerp(6.6, -7.6, oWake) : -99, oWake < 1 ? 0.1 : 1);
    bus.update(camera, oCabin);                                     // 유리의 반사, 실내등(오프닝에서는 빛이 지나간 뒤에 켜진다)
    /* 스마트폰이 설 화면 속 자리: 가로 화면은 한가운데, 기기 전체가 보이는 크기(높이의 80% 까지, 아래 내비게이션 위에 선다).
       정보가 갱신된 뒤에는 위쪽으로 4% 만큼만 다가간다(구도는 그대로). 왼쪽 문구와 겹치는 화면 비율에서는 겹치지 않을 만큼만 오른쪽으로 비킨다.
       세로 화면은 문구와 내비게이션 사이에 선다. 빛은 버스가 있는 쪽 테두리로 들어온다(가로: 오른쪽, 세로: 위쪽) */
    const stg = bisStage(p, reduce), PHONE_AR = 0.0764 / 0.1584, BODY = 0.1584 / 0.156;
    const topMin = 0.06 * H, botMax = Math.min(0.93 * H, copyBox.railTop - 34), bodyH = Math.max(0.4 * H, Math.min(0.8 * H, botMax - topMin)) * (1 + 0.04 * stg.zoom), cyW = botMax - bodyH / 2;
    const halfPhone = bodyH * PHONE_AR * 0.5, phoneCx = Math.max(W / 2, copyBox.right + Math.min(40, W * 0.025) + halfPhone);
    const pTop = copyBot[3] > 0 ? copyBot[3] + 70 : 0.37 * H, pBot = Math.max(pTop + 0.3 * H, Math.min(0.93 * H, copyBox.railTop - 14)), bodyN = Math.min(0.508 * H, pBot - pTop), cyN = (pTop + pBot) / 2;   // 세로 화면: 문구와 표지 한 줄 아래부터 내비게이션 위까지. 자리가 좁으면 그만큼 작아진다
    const slot = { nx: lerp((phoneCx / W) * 2 - 1, 0.0, narrow) - 2 * c.shift * (1 - narrow), ny: lerp(1 - (2 * cyW) / H, 1 - (2 * cyN) / H, narrow) + 2 * c.vs, size: lerp(bodyH / BODY / H, bodyN / BODY / H, narrow), side: narrow > 0.5 ? 0 : 1 };

    /* 조명은 버스를 따라간다. 오프닝에서는 빛이 지나간 곳부터 차체가 밝아진다(지나가기 전에도 형태는 보인다) */
    const { key, rim, glow } = world.lights;
    key.position.set(busX + 9, 12, busZ + 8); key.target.position.set(busX, 1, busZ);
    rim.position.set(busX - 10, 6, busZ - 9); rim.target.position.set(busX, 1.5, busZ);
    glow.position.set(busX + 7.5, 3.4, busZ + 6.5); glow.intensity = 0.7 * (1 - 0.5 * high) * (1 - 0.7 * smooth(1.2, 1.38, p) * (1 - end));   // 정류장 시설이 가까운 조명에 하얗게 뜨지 않게
    shared.sweep.value.set(busX + (ign ? 14 : lerp(3.5, -7.6, oSweep)), sec < 99 && oSweep > 0 && oSweep < 1 ? Math.sin(Math.PI * oSweep) ** 0.6 * oJoin : 0, time, oLit);
    shared.lamp.value.set(Math.round((busX + 80) / 32) * 32 - 80, roadIn * (1 - high), 0);    // 가까운 가로등 아래를 지날 때 차체에 스치는 빛

    /* 커서가 차체에 닿으면 그 작은 영역에만 약한 반사광이 돈다 */
    let near = 0;
    boxW.copy(boxLocal).translate(bus.group.position); boxHot.copy(boxW).expandByScalar(0.4 + 2.2 * high);   // 멀리서는 작은 버스를 가리키기 쉽게 조금 넉넉히
    sel.bus = false;
    if (ptr.on && sec > 2.5 + T) {
      ray.setFromCamera({ x: ptr.x, y: ptr.y }, camera);
      sel.bus = !!ray.ray.intersectBox(boxHot, hit);
      if (!reduce && ray.ray.intersectBox(boxW, hit)) { shared.cur.value.copy(hit); near = (1 - 0.8 * high) * (1 - 0.7 * hold); }
    }
    cursorAmt += (near - cursorAmt) * (1 - Math.exp(-dt * 5)); shared.curAmt.value = cursorAmt;

    /* ── 정보 노드: BMS 에서 나타나 정류장까지 같은 모습으로 버스와 함께 간다. 버스가 다시 떠날 때 물러난다 ──
       높이와 크기만 카메라가 다가오는 흐름에 맞춰 바뀐다(색·형태·노선번호는 그대로). 화면에서의 크기는 거의 일정하다 */
    const nodeK = node ? smooth(0.64, 0.84, p) * (1 - smooth(TL.depart + 0.02, TL.depart + 0.14, p)) : 0;
    const nearY = lerp(lerp(NODE_Y.bit[0], NODE_Y.bit[1], narrow), lerp(NODE_Y.bis[0], NODE_Y.bis[1], narrow), smooth(TL.bit[1], TL.bis[0], p));
    nodeAt.set(signal.x, lerp(NODE_Y.city, nearY, smooth(1.04, 1.3, p)), signal.z);
    const nodePx = lerp(11, 12, leave) * clamp(H / 900, 0.85, 1.2), nodeR = (nodePx * camera.position.distanceTo(nodeAt) * Math.tan((c.fov * Math.PI) / 360)) / (H / 2);
    const hotWant = nodeK > 0.5 && (sel.pinned || sel.over || sel.focus || sel.bus);
    sel.s += ((hotWant ? 1 : 0) - sel.s) * (1 - Math.exp(-dt * 9));
    const [uBit, uBis] = transferU(p), emph = reduce ? 0 : Math.max(nodeEmph(uBit), nodeEmph(uBis));
    /* 위치 갱신(BMS 에서만, 3.6초에 한 번): 지붕의 작은 신호 → 링크 선을 따라 올라가는 빛 → 노드의 반응 → 이 차량의 노선 일부가 잠깐 밝아진다 */
    const amb = reduce ? 0 : net, ph = time % 3.6;
    const upd = { roof: amb * gauss(ph, 0.16, 0.13), blip: amb > 0.01 && ph > 0.2 && ph < 0.95 ? (ph - 0.2) / 0.75 : -1, react: amb * gauss(ph, 1.04, 0.2), ping: amb * smooth(0.98, 1.22, ph) * (1 - smooth(1.5, 2.5, ph)) };
    node.update({ node: nodeAt, base: signal, k: nodeK, rad: nodeR, hot: sel.s, emph, roof: upd.roof, blip: upd.blip, react: upd.react, spin: dist * 0.012 + time * 0.22 });

    /* 세계는 버스에서 가까운 곳부터 열린다: 버스 주변 → 앞쪽 도로 → 길가 → 도시 전체 */
    const reveal = (20 + 8 * oOpen + 190 * oWave + 60 * smooth(0.07, 0.2, p) + 130 * smooth(0.2, 0.46, p) + 500 * smooth(0.44, 0.7, p) * (1 - 0.5 * leave)) * (1 - 0.6 * end);
    world.update({ busX, busZ, dist: distanceAt(p), time, reveal, low: (1 - smooth(0.06, 0.2, p)) * (1 - 0.92 * oWave), sleep: oSleep, wave, ahead: 9 * (1 - high), far, net, sig, head: headK * (1 - 0.6 * high) * (1 - 0.45 * leave) * (1 - 0.6 * hold), px: dpr * (H / 900), res: [W * dpr, H * dpr], routeK: Math.max(net, 0.5 * end, 0.85 * sel.s * nodeK) * (1 + 0.4 * sel.s), aheadK: Math.max(net, sel.s * nodeK), ping: upd.ping,
      pulseX: busX + 8 + 95 * easeIO(oPulse), pulse: sec < 99 ? Math.sin(Math.PI * oPulse) ** 0.8 * 0.55 * oJoin : 0 });
    /* 정류장 구간: 기기 화면과 정보의 빛. 상태는 모두 진행률로 정해진다 */
    stop.update({ g: p, time, dist, node: nodeAt, nodeR, camera, slot, reduce });
    /* WITH US: 타일은 버스가 다가오는 만큼 버스가 온 쪽에서 날아와 앉는다(withus.js 의 FLY. 버스의 자리로 정해진다). 누르는 영역은 지점에 섰을 때만 타일 위에 맞춰 둔다.
       wuMove: 버스가 움직이고 있는 정도. 버스가 타일 뒤를 '지나가는 동안'에만 타일이 빛을 받는다(지점에 서 있을 때는 모든 타일이 같게 보인다) */
    { const v = Math.abs(busX - wuBusX) / Math.max(0.001, dt); wuBusX = busX; wuMove += (clamp(v / 2.5, 0, 1) - wuMove) * (1 - Math.exp(-dt * 3.5)); }
    withus.update(reduce ? (p > 2 ? 1 : 0) : smooth(P_WU + 0.01, P_WU + 0.03, p), time, { bus: busX + 5.4, busK: smooth(1.96, 2.02, p) * wuMove, ptr: reduce ? [0, 0] : [ptr.sx, ptr.sy], frost: blurRT3.texture, frostK: smooth(0.02, 0.2, wuK), res: [canvas.width, canvas.height] }); withus.setSharp(p > TL.phoneOut[1] + 0.005);   // 스마트폰 장면이 끝난 뒤부터는 배너를 빛 번짐·배경 흐림 뒤에 그린다
    { const on = wuK > 0.985 && Math.abs(p - P_WU) < 0.02 && fade > 0.9;
      if (on !== wuHotOn) { wuHotOn = on; wuHot.classList.toggle('is-on', on); for (const { el } of wuCells) if (el.tagName !== 'DIV') el.tabIndex = on ? 0 : -1; }   // 누르는 것은 지점에 섰을 때만
      withus.place(wuCells, camera, W, H, { m: wuM, fade, dpr: window.devicePixelRatio || 1 }); }                        // 내용은 타일이 보이는 동안 늘 타일을 따라간다
    const status = busStatus(p);                                                           // 노드의 표지에 적는 운행 상태

    /* 젖은 노면(FX.wet): 땅을 거울로 삼아 뒤집은 자리에서 장면을 작게 한 번 그려 두고, 도로가 그것을 비춘다(world.js 의 uRefl).
       뒤집은 카메라는 위쪽이 아래를 향하므로 좌우가 바뀐다. 그래서 화면을 옆으로 미는 값(shiftX)의 부호만 반대다 */
    if (refl && reflOn) {
      mir.fov = camera.fov; mir.aspect = camera.aspect; mir.near = camera.near; mir.far = camera.far; mir.setViewOffset(W, H, W * shiftX, -H * shiftY, W, H);
      mir.position.set(camera.position.x, -camera.position.y, camera.position.z); mir.up.set(0, -1, 0); mir.lookAt(look.x, -look.y, look.z); mir.updateProjectionMatrix(); mir.updateMatrixWorld();
      world.U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mir.projectionMatrix).multiply(mir.matrixWorldInverse);
      world.U.uReflK.value = 0; world.U.uRefl.value = null; mir.layers.set(0); renderer.setRenderTarget(refl); renderer.render(scene, mir); renderer.setRenderTarget(null); world.U.uRefl.value = refl.texture; world.U.uReflK.value = 0.62;   // 그리는 동안에는 도로가 이 그림을 읽지 않게 한다
    }
    /* 그리기: 스마트폰이 올라와 있으면 배경을 흐리게 깔고 그 위에 또렷한 것만 다시 그린다 */
    const blurK = reduce ? (stop.phone.visible ? 1 : 0) : smooth(TL.phoneIn[0], TL.phoneIn[1], p) * (1 - smooth(TL.phoneOut[0], TL.phoneOut[1], p));
    dbg.blurK = blurK; dbg.dpr = dpr; dbg.quality = quality; dbg.scene = railNow; dbg.stage = stg; dbg.slot = slot;
    /* 배경 흐림: 스마트폰 장면(blurK)과, WITH US 에서 배너의 정면에 섰을 때(wuK). 배너만 또렷하고 뒤의 도시와 지나가는 버스는 흐리고 어두워진다 */
    const phoneB = blurK > 0.004 && stop.phone.visible ? blurK : 0, bgB = Math.max(phoneB, wuK);
    if (bgB > 0.004) {
      camera.layers.set(0); renderer.setRenderTarget(blurRT); renderer.render(scene, camera);
      const blurPx = (phoneB > 0 ? blurK : wuK * WU_BLUR) * lerp(15, 10, narrow) * clamp(H / 900, 0.8, 1.6);
      if (phoneB > 0) pr.copy(stop.phone.position); else pr.set(WU.x, withus.layout.y0 + withus.layout.BH / 2, WU.z);
      pr.project(camera); outU.uCen.value.set(pr.x * 0.5 + 0.5, pr.y * 0.5 + 0.5); outU.uAsp.value = aspect;
      blurU.tMap.value = blurRT.texture; blurU.uK.value = blurPx; blurU.uRot.value = 0; blurU.uBoost.value = 5; renderer.setRenderTarget(blurRT2); renderer.render(blurScene, blurCam);
      blurU.tMap.value = blurRT2.texture; blurU.uK.value = blurPx * 0.55; blurU.uRot.value = 1.1; blurU.uBoost.value = 0; renderer.setRenderTarget(blurRT3); renderer.render(blurScene, blurCam);
      outU.uMix.value = smooth(0, 0.3, bgB); outU.uDim.value = phoneB > 0 ? 0.42 * blurK : WU_DIM * wuK; renderer.setRenderTarget(null); renderer.render(outScene, blurCam);
      if (phoneB === 0) {                                                                    // WITH US: 유리 타일이 덮은 자리에 쓸 '더 뿌연 그림'을 한 번 더 만든다(화면에 그린 뒤라 blurRT3 을 다시 써도 된다)
        const fp = WU_FROST * clamp(H / 900, 0.8, 1.6);
        blurU.tMap.value = blurRT3.texture; blurU.uK.value = fp; blurU.uRot.value = 2.0; blurU.uBoost.value = 0; renderer.setRenderTarget(blurRT2); renderer.render(blurScene, blurCam);
        blurU.tMap.value = blurRT2.texture; blurU.uK.value = fp * 0.6; blurU.uRot.value = 0.6; renderer.setRenderTarget(blurRT3); renderer.render(blurScene, blurCam); renderer.setRenderTarget(null);
      }
      if (post) bloom();
      renderer.autoClear = false; renderer.clearDepth(); camera.layers.set(SHARP); renderer.render(scene, camera); renderer.autoClear = true;
    } else if (post) {
      /* 빛 번짐은 장면에만 건다. 스마트폰·안내기 화면·노드 표지(SHARP)는 그 뒤에 그려서 번지지 않게 한다:
         밝은 화면 전체가 번지면 하얗게 날아가 글자가 뭉개진다(BIS 의 밝은 스마트폰 화면에서 그랬다, 2026-12-18) */
      camera.layers.set(0); renderer.render(scene, camera); bloom();
      renderer.autoClear = false; camera.layers.set(SHARP); renderer.render(scene, camera); renderer.autoClear = true;
    } else { camera.layers.set(0); camera.layers.enable(SHARP); renderer.render(scene, camera); }

    /* 노드의 표지(상태 카드): 3D 노드의 화면 위치 옆에 붙는다. 화면 밖이거나, 버스 안에 들어와 있거나, 스마트폰에 가려지는 자리에서는 숨긴다.
       BMS 에서는 크게(노선번호·상태·구간 진행·다음 정류장), 세로 화면의 정류장 장면에서는 자리가 좁아 번호와 상태만 남긴다 */
    if (tag) {
      const nextName = ROUTE.stops[status.next], nextKey = status.stopped ? '현재 정류장' : '다음 정류장', text = `${status.code}|${nextName}`;
      if (text !== sel.text) { sel.text = text; tag.dataset.state = status.code; tagSt.textContent = status.state; tagNextK.textContent = nextKey; tagNextV.textContent = nextName; sel.w = 0;
        tag.setAttribute('aria-label', `${ROUTE.no}번 버스 정보(시연용 예시): ${status.state}, ${ROUTE.dest}, ${nextKey} ${nextName}`); }
      const segQ = Math.round(status.seg * 100); if (segQ !== sel.seg) { sel.seg = segQ; tagBar.style.transform = `scaleX(${(segQ / 100).toFixed(2)})`; }
      const compact = narrow > 0.5 && leave > 0.5 && !hotWant;
      if (compact !== sel.compact) { sel.compact = compact; tag.classList.toggle('is-compact', compact); sel.w = 0; }
      if (hotWant !== sel.hot) { sel.hot = hotWant; tag.classList.toggle('is-hot', hotWant); tag.setAttribute('aria-expanded', hotWant ? 'true' : 'false'); sel.w = 0; }
      pr.copy(nodeAt).project(camera);
      const sx = (pr.x * 0.5 + 0.5) * W, sy = (-pr.y * 0.5 + 0.5) * H;
      let show = nodeK > 0.5 && pr.z < 1 && sx > 4 && sx < W - 4 && sy > 28 && sy < H - 28, tagSide = 0;
      if (!sel.w) { sel.w = tag.offsetWidth; sel.h = tag.offsetHeight; }
      const gap = nodePx + 4, up = sel.h - 6 + nodePx * 0.5 * (1 - narrow), tagY = clamp(lerp(sy - sel.h / 2, sy - up, leave), narrow > 0.5 && stop.phone.visible ? copyBot[3] + 8 : 6, H - sel.h - 6);   // 정류장에서는 카드를 노드 위쪽으로 올려, 노드에서 떠나는 빛의 경로가 카드를 지나지 않게 한다
      if (show && stop.phone.visible) {                                                     // 스마트폰과 겹치면: 노드가 가려지면 표지를 내리고, 표지만 겹치면 노드의 왼쪽에 둔다. 왼쪽에도 자리가 없으면(문구) 내린다
        const hh = slot.size * H * 0.5 * BODY, hw = hh * PHONE_AR; pr.copy(stop.phone.position).project(camera);
        const cx = (pr.x * 0.5 + 0.5) * W, cy = (-pr.y * 0.5 + 0.5) * H, hits = (x0) => x0 + sel.w > cx - hw - 8 && x0 < cx + hw + 8 && tagY + sel.h > cy - hh - 8 && tagY < cy + hh + 8;
        if (sx > cx - hw - 6 && sx < cx + hw + 6 && sy > cy - hh - 6 && sy < cy + hh + 6) show = false;
        else if (hits(sx + gap)) { const x0 = sx - gap - sel.w; tagSide = -1; if (x0 < 6 || hits(x0) || (x0 < copyBox.right + 8 && tagY + sel.h > copyBox.top - 8 && tagY < copyBox.bottom + 8)) show = false; }
      }
      if (show !== sel.shown) { sel.shown = show; tag.classList.toggle('is-on', show); tag.tabIndex = show ? 0 : -1; if (!show) { sel.pinned = false; if (document.activeElement === tag) tag.blur(); } }
      if (show) {
        const right = tagSide === 0 && sx + gap + sel.w < W - 6;                            // 기본은 노드 오른쪽. 자리가 없으면 왼쪽
        tag.style.transform = `translate3d(${(right ? sx + gap : sx - gap - sel.w).toFixed(1)}px, ${tagY.toFixed(1)}px, 0)`;
      }
    }

    /* 스마트폰이 아래에서 올라오거나 내려가는 동안에는 그 길에 있는 내비게이션을 잠깐 옅게 한다(글자가 기기 위에 겹쳐 보이지 않게) */
    if (rail) { const moving = blurK > 0.02 && blurK < 0.98; if (moving !== railDim) { railDim = moving; rail.classList.toggle('is-dim', moving); } }

    updateCopy(sec < 1.75 + T && p < 0.02 ? -9 : p);
    root.classList.toggle('is-intro', sec < 1.45 + T && p < 0.02);                             // 헤더 로고는 차체가 드러난 뒤에 들어온다
    const { now: sceneNow, bar: railBar } = railAt(p);
    railMark.style.transform = `scaleX(${railBar.toFixed(4)})`;
    if (sceneNow !== railNow) { railNow = sceneNow; railItems.forEach((li, i) => { li.classList.toggle('is-now', i === sceneNow); li.classList.toggle('is-done', i < sceneNow); li.querySelector('button').setAttribute('aria-current', i === sceneNow ? 'step' : 'false'); }); if (railCount) railCount.textContent = `0${sceneNow + 1}`; }
    root.classList.toggle('at-start', p < 0.03 && sec > 2.4 + T);

    if (fine) { const k = 1 - Math.exp(-dt * 16); ringPos.x += (ptr.px - ringPos.x) * k; ringPos.y += (ptr.py - ringPos.y) * k; ring.style.transform = `translate3d(${ringPos.x.toFixed(1)}px, ${ringPos.y.toFixed(1)}px, 0)`; }
    if (++frames === 2) root.classList.add('is-ready');
    requestAnimationFrame(frame);
  }
  /* 버스 실내 모델을 기다렸다가 첫 장면을 그린다(그동안은 가운데 로고가 보인다). 2.5초 안에 오지 않으면 코드로 만든 실내로 먼저 시작하고, 모델은 도착하는 대로 바뀐다 */
  /* 로딩 화면의 진행률: 실내 모델을 받은 정도(80%) + 서체(12%) + 미리 그려 두기(8%). 숫자와 막대는 그 값을 향해 고르게 따라간다(다 받아 둔 재방문에서는 0.4초쯤에 지나간다) */
  const load = { model: 0, fonts: 0, warm: 0, shown: 0, last: 0 }, loaderEl = $('.loader');
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const cabinModel = bus.cabin.loadModel((k) => { load.model = Math.max(load.model, k * 0.97); });
  /* 스마트폰의 도착 카드에 넣을 버스 그림: 이 페이지의 3D 버스를 한 번 찍어 둔다(실내 모델이 온 뒤). 실패하면 간단한 그림이 쓰인다 */
  const snapBus = () => { try {
    const w = 640, h = 320, rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true }); rt.texture.encoding = THREE.sRGBEncoding;
    const sc = new THREE.Scene(); sc.environment = scene.environment;
    sc.add(new THREE.HemisphereLight(0xbfd6ff, 0x0a1020, 0.6)); const k1 = new THREE.DirectionalLight(0xffffff, 1.5); k1.position.set(8, 9, -9); sc.add(k1); const k2 = new THREE.DirectionalLight(0x4fb8ff, 1.0); k2.position.set(-8, 5, 6); sc.add(k2);
    const cam = new THREE.PerspectiveCamera(19, w / h, 1, 120), a = (-33 * Math.PI) / 180; cam.position.set(Math.cos(a) * 36, 3.6, Math.sin(a) * 36); cam.lookAt(0.3, 1.66, 0); cam.updateMatrixWorld();
    const keep = { parent: bus.group.parent, pos: bus.group.position.clone(), rot: bus.group.rotation.y }, bg = renderer.getClearColor(new THREE.Color()), bgA = renderer.getClearAlpha();
    sc.add(bus.group); bus.group.position.set(0, 0, 0); bus.group.rotation.y = 0; bus.group.updateMatrixWorld(true); bus.update(cam, 1, 0);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
    renderer.setRenderTarget(null); renderer.setClearColor(bg, bgA);
    keep.parent.add(bus.group); bus.group.position.copy(keep.pos); bus.group.rotation.y = keep.rot; bus.group.updateMatrixWorld(true); rt.dispose();
    let x0 = w, x1 = 0, y0 = h, y1 = 0; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g2 = cv.getContext('2d'), im = g2.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, al = px[i + 3];
      if (al > 10) { const k = 255 / al; im.data[o] = Math.min(255, px[i] * k); im.data[o + 1] = Math.min(255, px[i + 1] * k); im.data[o + 2] = Math.min(255, px[i + 2] * k); im.data[o + 3] = al; if (al > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } }
    if (x1 - x0 < 80) throw new Error('빈 그림'); g2.putImageData(im, 0, 0);
    const out = document.createElement('canvas'); out.width = x1 - x0 + 13; out.height = y1 - y0 + 13; out.getContext('2d').drawImage(cv, x0 - 6, y0 - 6, out.width, out.height, 0, 0, out.width, out.height);
    stop.setBusImage(out); dbg.busImage = [out.width, out.height];
  } catch (err) { console.warn('버스 그림을 만들지 못해 간단한 그림을 씁니다.', err); } };
  /* 미리 그려 두기: 장면에 처음 나오는 물건(실내, 정류장, 스마트폰, 노드, 배경 흐림)의 shader 를 그때 가서 만들면 그 프레임이 수십~백여 ms 멈춘다.
     첫 장면을 그리기 전(가운데 로고가 보이는 동안)에 숨겨 둔 것까지 모두 켜고 화면 밖 그림판에 한 번 그려서, shader·텍스처·도형을 미리 올려 둔다 */
  let warmed = false;
  const warmUp = () => { try {
    const hid = [], cull = [], mask = camera.layers.mask;
    scene.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
    camera.layers.enableAll(); renderer.setRenderTarget(blurRT); renderer.render(scene, camera);
    blurU.tMap.value = blurRT.texture; renderer.setRenderTarget(blurRT2); renderer.render(blurScene, blurCam);
    renderer.setRenderTarget(blurRT2); renderer.render(outScene, blurCam);
    renderer.setRenderTarget(null); camera.layers.mask = mask;
    for (const o of hid) o.visible = false; for (const o of cull) o.frustumCulled = true;
    dbg.warmed = renderer.info.programs.length;
  } catch (err) { console.warn('미리 그려 두지 못했습니다(장면에 처음 들어설 때 잠깐 멈출 수 있습니다).', err); } };
  cabinModel.then(() => { snapBus(); if (warmed) warmUp(); });                              // 실내 모델이 늦게 온 경우: 온 직후에 한 번 더(장면이 넘어갈 때 멈추지 않게)
  /* 모두 준비된 뒤에 첫 장면으로 넘어간다: 실내 모델(10초 안에 오지 않으면 코드로 만든 실내로 시작하고, 모델은 도착하는 대로 바뀐다), 서체(3초까지만 기다린다), 미리 그려 두기.
     망이 끊겨도 로딩 화면에 갇히지 않는다 */
  Promise.resolve(document.fonts?.ready).then(() => { load.fonts = 1; }); wait(3000).then(() => { load.fonts = 1; });
  Promise.race([cabinModel, wait(10000)]).then(() => { load.model = 1; });
  const tickLoad = (now) => {
    const dtl = Math.min(0.05, (now - (load.last || now)) / 1000); load.last = now;
    if (load.model === 1 && load.fonts === 1 && !load.warm && load.shown >= 0.915) { warmUp(); warmed = true; load.warm = 1; }   // 막대가 92% 에 닿은 뒤에 한다(이 일을 하는 동안에는 화면이 잠깐 멈춘다)
    load.shown = Math.min(0.8 * load.model + 0.12 * load.fonts + 0.08 * load.warm, load.shown + dtl / 0.9);
    if (loaderEl) loaderEl.style.setProperty('--k', `${(load.shown * 100).toFixed(1)}%`);                 // 로고가 받은 만큼 왼쪽부터 밝아진다(journey.css 의 .loader__logo)
    if (load.warm && load.shown >= 0.999) { last = performance.now(); requestAnimationFrame(frame); } else requestAnimationFrame(tickLoad);
  };
  requestAnimationFrame(tickLoad);
  const dbg = { blurK: 0, scene: 0, stage: null };
  window.__journey = { dbg, FX, get reflOn() { return reflOn; }, cabinModel, stop, inquiry, lineup, G, TL, STOPS, goStop, stepBy, seek(v) { play = null; jumpTo = null; fadeTarget = 1; pTarget = clamp(v, 0, G); p = reduce ? nearest(pTarget) : pTarget; }, get t() { return toT(pTarget); }, get stopNow() { return stopNow; }, get playing() { return !!play || jumpTo !== null || fade < 0.999; }, get rate() { return play ? play.rate : 0; }, transferU, busStatus, sel, nodeAt, playOpening, withus, P_WU, minGap: world.minGap, get p() { return p; }, get frames() { return frames; }, get dist() { return distanceAt(p); }, set born(v) { born = v; }, bus, camera, renderer, signal };
}

/* 글꼴이 실제로 불러와졌는지 확인해 화면에 알린다 */
function reportFonts() {
  if (!document.fonts) return;
  document.fonts.ready.then(() => {
    const loaded = (re) => [...document.fonts].some((f) => re.test(f.family) && f.status === 'loaded');
    const termina = loaded(/termina/i), free = loaded(/freesentation/i);
    root.dataset.termina = termina ? 'loaded' : 'fallback'; root.dataset.freesentation = free ? 'loaded' : 'fallback';
    const note = $('.fontnote');
    if (note && (!termina || !free)) { root.classList.add('has-fontnote'); note.textContent = `대체 서체 표시 중(${[!termina && 'Termina', !free && 'Freesentation'].filter(Boolean).join(', ')} 미적용)`; window.dispatchEvent(new Event('journey:layout')); }   // 안내가 생기면 내비게이션이 올라가므로 자리를 다시 잰다
  });
}

/* 도입 문의 양식: 위쪽의 '도입 문의'와 마지막 장면의 '도입 문의하기'로 연다. 3D 를 쓸 수 없는 환경에서도 열린다. 열려 있는 동안에는 장면이 넘어가지 않는다 */
const inquiry = setupInquiry();
/* BIT 장비 라인업: BIT 장면의 '장비 라인업 보기'로 여는 전체 화면(lineup.js). 문의 양식과 마찬가지로 열려 있는 동안에는 장면이 넘어가지 않는다 */
const lineup = setupLineup({ inquiry });
const modalOpen = () => inquiry.open || lineup.open;
try { start(); } catch (err) { console.error(err); root.classList.add('no-gl', 'is-ready'); }
reportFonts();
