/**
 * WITH US(도입 기관) 장면의 배너: 기관마다 한 장씩인 유리 타일이 줄지어 떠 있다.
 * 정류장 다음 구간의 인도 바깥(광장 가장자리)에서 카메라 쪽을 본다. 버스는 이 타일들의 뒤로 지나간다.
 * 내용(기관·로고·주소)은 withus.config.js, 카메라가 배너 앞에 서는 방법과 배경 흐림은 main.js 의 'WITH US' 부분.
 *
 * 타일은 그림 두 장(캔버스)에 그려 두고, 타일마다 사각형 하나씩으로 그린다: 유리 타일과, 불이 켜진 타일(같은 유리가 더 밝은 것. style: 'white' 에서는 흰 바탕).
 * 타일에 넣는 내용은 withus.config.js 의 logo 로 고른다: 로고 그림 그대로 / 심벌 + 글자로 쓴 이름 / 이름만.
 * - 나타나기: 버스가 다가오는 만큼, 버스가 오는 쪽 뒤편에서 한 장씩 천천히 미끄러져 들어와 제자리에 선다(돌거나 튀지 않는다).
 *   버스의 앞머리가 닿기 조금 전에 서고, 버스의 자리로 정해지므로 되돌리면 다시 물러난다(update 의 o.bus, FLY).
 * - 유리: 타일이 덮은 자리만 뒤의 장면이 더 뿌옇게 보인다(main.js 가 만든 흐린 그림 frost 를 화면 좌표로 읽는다).
 * - 버스: 뒤로 지나가는 버스의 앞머리(bus)에 가까운 타일은 뒤에서 빛을 받은 것처럼 밝아지고 테두리가 빛난다.
 * - 포인터: 올린 타일은 유리가 밝아지고 테두리가 빛나며 조금 앞으로 나온다(hover). 내용은 같은 자리에 있고, 주소가 있으면 아래에 '서비스 화면 보기'가 더해진다.
 *   포인터를 움직이면 타일마다 깊이에 따라 아주 조금 어긋나게 움직인다(ptr).
 * 화면이 세로로 길면 2장씩 놓는 배치로 바꾼다(setTall).
 */
import { WITHUS } from './withus.config.js';

export const WU = { x: 529.3, z: 9.6 };                     // 배너의 자리(m): 정류장(약 498m)에서 31m 앞, 인도 바깥
const CELL = { wide: [4.3, 1.72, 4], tall: [4.5, 1.42, 2] };   // [타일 한 칸의 너비, 높이(사이 간격 포함), 한 줄의 타일 수]
const LOGO_BOX = { wide: [0.5, 0.33], tall: [0.64, 0.44] };   // 로고가 타일에서 차지하는 틀(타일에 대한 비율: 너비, 높이). 세로 배치는 타일이 작아서 조금 더 크게 넣는다
/* 날아오기: 버스의 앞머리가 타일보다 FLY.from m 뒤에 왔을 때 움직이기 시작해 FLY.len m 를 더 오는 동안 제자리에 선다(len 이 길수록 느긋하다).
   wave: 왼쪽 타일과 오른쪽 타일의 시간 차이(1 = 버스가 지나가는 그대로, 작을수록 한꺼번에. 카메라가 자리를 잡은 뒤에 시작하도록 줄여 두었다)
   start: 움직이기 시작하는 곳(제자리에서 본 x, y, z m: 버스가 오는 쪽으로, 조금 아래, 뒤로), turn: 처음에 버스 쪽으로 돌아가 있는 각도(rad), small: 처음 크기 */
const FLY = { from: 7.6, len: 9, wave: 0.6, start: [-1.1, -0.1, -4.0], turn: 0.18, small: 0.96 };
const GAP = 0.3, Y0 = 0.85, PAD = 0.16;                     // 타일 사이의 간격, 땅에서 떠 있는 높이, 타일 둘레에 빛이 번질 여백(m)
const F = '"Freesentation", "Noto Sans KR", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

/* i 번째 타일의 자리(몇 번째 줄, 왼쪽에서 몇 칸째). 마지막 줄이 다 차지 않으면 그 줄은 가운데로 모은다 */
const cellAt = (L, i) => { const r = Math.floor(i / L.cols), inRow = Math.min(L.cols, L.n - r * L.cols); return { r, c: (i % L.cols) + (L.cols - inRow) / 2 }; };
/** 배너 전체의 크기와 타일 수(카메라 구도와 누르는 영역이 같이 쓴다) */
export function layoutOf(tall) {
  const [cw, ch, cols] = CELL[tall ? 'tall' : 'wide'], n = WITHUS.orgs.length + (WITHUS.next ? 1 : 0), rows = Math.max(1, Math.ceil(n / cols));
  return { cols, rows, cw, ch, n, tw: cw - GAP, th: ch - GAP, BW: cw * cols - GAP, BH: ch * rows - GAP, y0: Y0 };
}
/* 화면에 보이는 배너의 너비 한계(px). 화면이 이보다 넉넉하면 배너는 더 커지지 않고 이 크기로 가운데에 선다(큰 모니터에서 로고가 지나치게 커지지 않게).
   화면이 좁으면 그 화면에 맞게 줄어든다. 크기를 바꾸려면 이 숫자만 고친다: [가로 화면, 세로 화면] */
export const MAX_PX = [1360, 440];
/** 배너가 화면의 빈 자리(top~bottom, 화면 높이에 대한 비율)에 정면으로 들어오는 카메라: 거리, 눈높이, 화각, 아래로 내리는 비율. H: 화면 높이(px) */
export function poseOf(tall, aspect, top, bottom, H = 0) {
  const L = layoutOf(tall), fov = 30, t = 2 * Math.tan((fov * Math.PI) / 360), band = Math.min(0.85, Math.max(0.2, bottom - top));
  const visH = Math.max(L.BW / ((tall ? 0.92 : 0.86) * aspect), (L.BH + 0.6) / (0.96 * band), H > 0 ? (L.BW * H) / MAX_PX[tall ? 1 : 0] : 0);
  return { r: visH / t, y: Y0 + L.BH / 2, fov, vs: (top + bottom) / 2 - 0.5 };
}

const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
/* 로고 그림을 다듬는다: 둘레의 여백을 잘라 내고, 유리 타일에서는 흰색 한 가지로 바꾼다.
   바탕이 투명한 그림은 투명도를, 바탕이 흰 그림은 흰색에서 먼 정도를 '잉크'로 본다.
   그림이 작으면(높이 160px 미만: 화면 캡처에서 오려낸 것 등) 3배로 키운 뒤 가장자리를 또렷하게 다시 세운다. 흐릿한 그림도 선으로 그린 것처럼 보인다 */
function prepLogo(img, mono) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); let d; try { d = x.getImageData(0, 0, w, h); } catch (e) { return c; }
  const px = d.data, clear = px[3] < 250 || px[(w - 1) * 4 + 3] < 250 || px[(h - 1) * w * 4 + 3] < 250; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0, p = 0; p < px.length; i++, p += 4) {
    const a = px[p + 3] / 255, ink = clear ? a : a * Math.min(1, ((255 - Math.min(px[p], px[p + 1], px[p + 2])) / 255) * 1.35) ** 0.85;
    if (ink > 0.12) { const u = i % w, v = (i / w) | 0; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    if (mono) { px[p] = px[p + 1] = px[p + 2] = 255; px[p + 3] = Math.round(ink * 255); }
  }
  if (mono) x.putImageData(d, 0, 0);
  if (x1 <= x0 || y1 <= y0) return c;
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0);
  if (!mono || h >= 160) return o;
  const K = 3, m = 6, W = o.width * K + 2 * m, H = o.height * K + 2 * m, s = document.createElement('canvas'); s.width = W; s.height = H;
  const sx = s.getContext('2d'); sx.imageSmoothingEnabled = true; sx.imageSmoothingQuality = 'high'; sx.drawImage(o, m, m, o.width * K, o.height * K);
  const sd = sx.getImageData(0, 0, W, H), sp = sd.data; let A = new Float32Array(W * H), B = new Float32Array(W * H); for (let i = 0; i < W * H; i++) A[i] = sp[i * 4 + 3] / 255;
  for (let pass = 0; pass < 1; pass++) {                                                                       // 살짝 흐린 뒤(가로·세로로 한 번씩) 가장자리를 세운다
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { let t = 0, n = 0; for (let k = -2; k <= 2; k++) { const u = xx + k; if (u >= 0 && u < W) { t += A[y * W + u]; n++; } } B[y * W + xx] = t / n; }
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { let t = 0, n = 0; for (let k = -2; k <= 2; k++) { const v = y + k; if (v >= 0 && v < H) { t += B[v * W + xx]; n++; } } A[y * W + xx] = t / n; }
  }
  /* 문턱을 넓게 잡는다(0.2~0.7): 좁게 잡으면 더 또렷하지만 안쪽 무늬가 뭉개져 원래 로고와 달라진다 */
  for (let i = 0; i < W * H; i++) { const t = Math.min(1, Math.max(0, (A[i] - 0.2) / 0.5)), a = t * t * (3 - 2 * t); sp[i * 4] = sp[i * 4 + 1] = sp[i * 4 + 2] = 255; sp[i * 4 + 3] = Math.round(a * 255); }
  sx.putImageData(sd, 0, 0); return s;
}

/* 가로형 로고에서 왼쪽의 심벌만 오려 낸다: 잉크가 없는 세로줄이 처음으로 넓게(높이의 12% 이상) 이어지는 곳까지가 심벌이다. 못 찾으면 null */
function cutMark(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); let d; try { d = x.getImageData(0, 0, w, h).data; } catch (e) { return null; }
  const clear = d[3] < 250, col = new Uint8Array(w);
  for (let u = 0; u < w; u++) for (let v = 0; v < h; v++) { const p = (v * w + u) * 4, a = d[p + 3] / 255, ink = clear ? a : a * (255 - Math.min(d[p], d[p + 1], d[p + 2])) / 255; if (ink > 0.25) { col[u] = 1; break; } }
  let s = 0; while (s < w && !col[s]) s++; let run = 0;
  for (let u = s; u < w; u++) { if (col[u]) run = 0; else if (++run >= Math.max(4, h * 0.12)) { const o = document.createElement('canvas'); o.width = u - run + 1; o.height = h; o.getContext('2d').drawImage(c, 0, 0); return o; } }
  return null;
}

export function buildWithus(THREE, scene, { mobile = false, sharpLayer = 0 } = {}) {
  const glass = WITHUS.style !== 'white', group = new THREE.Group(); group.position.set(WU.x, 0, WU.z); scene.add(group);
  const logos = WITHUS.orgs.map(() => null), colors = WITHUS.orgs.map(() => null), marks = WITHUS.orgs.map(() => null), markC = WITHUS.orgs.map(() => null), MODE = WITHUS.logo || 'logo', made = {}, MAXN = 24, hov = new Float32Array(MAXN), hovTo = new Float32Array(MAXN); let cur = null, k = 0, lastT = 0;

  /* 타일 한 장의 몸체를 그린다(a, b: 그림에서의 왼쪽 위, tw·th: 타일의 크기 px, S: 1m 가 몇 px 인지). 내용(심벌·이름)은 여기에 그리지 않는다: 아래의 'HTML 로 그리는 내용'.
     lit = false: 유리 타일 / true: 불이 켜진 타일(같은 유리가 더 밝다. style: 'white' 에서는 흰 타일) */
  function tile(x, a, b, tw, th, S, i, lit) {
    const org = WITHUS.orgs[i], R = 0.17 * S, f = S / 241, dark = glass, hi = glass && lit, m = hi ? 1.6 : 1, al = (v) => Math.min(1, v * m).toFixed(3);
    if (dark) {                                                                                                                                                  // 유리 타일. 불이 켜진 쪽(hi)은 같은 유리가 더 밝을 뿐이다
      x.save(); x.shadowColor = hi ? 'rgba(110,175,255,0.5)' : 'rgba(70,130,255,0.22)'; x.shadowBlur = (hi ? 0.14 : 0.11) * S; rr(x, a, b, tw, th, R); x.fillStyle = hi ? 'rgba(14,26,58,0.4)' : 'rgba(7,12,28,0.4)'; x.fill(); x.restore();   // 타일 둘레로 옅게 번지는 빛
      x.save(); rr(x, a, b, tw, th, R); x.clip();
      let g = x.createLinearGradient(0, b, 0, b + th); g.addColorStop(0, `rgba(150,180,255,${al(0.2)})`); g.addColorStop(0.55, `rgba(90,120,210,${al(0.08)})`); g.addColorStop(1, `rgba(60,95,190,${al(0.13)})`); x.fillStyle = g; x.fillRect(a, b, tw, th);
      g = x.createLinearGradient(a, b, a + tw * 0.7, b + th); g.addColorStop(0, `rgba(255,255,255,${al(0.1)})`); g.addColorStop(0.42, `rgba(255,255,255,${al(0.015)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(a, b, tw, th);   // 왼쪽 위에서 비스듬히 드는 빛
      x.restore();
      const e = Math.max(1.5, 2.4 * f), g2 = x.createLinearGradient(a, b, a + tw, b + th); g2.addColorStop(0, `rgba(225,238,255,${al(0.75)})`); g2.addColorStop(0.35, `rgba(160,195,255,${al(0.28)})`); g2.addColorStop(0.7, `rgba(120,160,240,${al(0.12)})`); g2.addColorStop(1, `rgba(150,200,255,${al(0.4)})`);
      x.strokeStyle = g2; x.lineWidth = e; rr(x, a + e / 2, b + e / 2, tw - e, th - e, R - e / 2); x.stroke();                                                    // 유리의 모서리: 왼쪽 위가 밝다
    } else {
      x.save(); x.shadowColor = 'rgba(170,210,255,0.5)'; x.shadowBlur = 0.12 * S; const g = x.createLinearGradient(0, b, 0, b + th); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e7eef8'); rr(x, a, b, tw, th, R); x.fillStyle = org || lit ? g : '#0b1326'; x.fill(); x.restore();
    }
  }

  function make(tall) {
    const L = layoutOf(tall), g = new THREE.Group(), S = (mobile ? 512 : 1024) / (L.cw + 2 * PAD - GAP), cellW = Math.round((L.tw + 2 * PAD) * S), cellH = Math.round((L.th + 2 * PAD) * S);
    const cv = document.createElement('canvas'), cl = document.createElement('canvas'); cv.width = cl.width = cellW * L.cols; cv.height = cl.height = cellH * L.rows;
    const tex = new THREE.CanvasTexture(cv), texL = new THREE.CanvasTexture(cl); tex.anisotropy = texL.anisotropy = 8;
    /* 타일마다 사각형 하나: 자리, 그림에서의 자리(uv), 사각형 안에서의 자리(aQ), 타일의 한가운데(aC), 나타나는 순서(aD), 번호(aI), 깊이(aZ: 0~1, 클수록 앞) */
    const pos = [], uv = [], qq = [], cen = [], dl = [], ids = [], zz = [], idx = [], tiles = [];
    for (let i = 0; i < L.n; i++) { const at = cellAt(L, i), x0 = -L.BW / 2 + at.c * L.cw - PAD, x1 = x0 + L.tw + 2 * PAD, y1 = Y0 + L.BH - at.r * L.ch + PAD, y0 = y1 - L.th - 2 * PAD;
      const u0 = (i % L.cols) / L.cols, u1 = u0 + 1 / L.cols, v1 = 1 - Math.floor(i / L.cols) / L.rows, v0 = v1 - 1 / L.rows, d = (0.62 * (at.r + (at.c + 0.5) / L.cols)) / L.rows, o = i * 4, z = (Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1, dz = Math.abs(z);
      pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); qq.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      tiles.push({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, d, dz });                              // place() 가 shader 와 같은 계산으로 화면에서의 자리를 구한다
      for (let v = 0; v < 4; v++) { cen.push((x0 + x1) / 2, (y0 + y1) / 2); dl.push(d); ids.push(Math.min(i, MAXN - 1)); zz.push(dz); } }
    const geo = new THREE.BufferGeometry(), attr = (name, arr, n) => geo.setAttribute(name, new THREE.Float32BufferAttribute(arr, n));
    attr('position', pos, 3); attr('uv', uv, 2); attr('aQ', qq, 2); attr('aC', cen, 2); attr('aD', dl, 1); attr('aI', ids, 1); attr('aZ', zz, 1); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, extensions: { derivatives: true },
      uniforms: { uMap: { value: tex }, uLit: { value: texL }, uGlass: { value: glass ? 1 : 0 }, uFrost: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uFrostK: { value: 0 }, uK: { value: 0 }, uTime: { value: 0 }, uHalf: { value: L.BW / 2 },
        uFly: { value: new THREE.Vector4(FLY.from, FLY.len, FLY.turn, FLY.wave) }, uFrom: { value: new THREE.Vector4(FLY.start[0], FLY.start[1], FLY.start[2], FLY.small) },
        uBus: { value: new THREE.Vector2(0, 0) }, uPtr: { value: new THREE.Vector2(0, 0) }, uH: { value: hov }, uSize: { value: new THREE.Vector4(L.tw, L.th, PAD, 0.17) } },
      vertexShader: `attribute float aD; attribute float aI; attribute float aZ; attribute vec2 aQ; attribute vec2 aC;
        uniform float uK; uniform float uH[${MAXN}]; uniform vec2 uPtr; uniform vec2 uBus; uniform vec4 uFly; uniform vec4 uFrom;
        varying vec2 vUv; varying vec2 vQ; varying float vK; varying float vX; varying float vH;
        void main() { vUv = uv; vQ = aQ; vH = uH[int(aI + 0.5)]; vX = aC.x;
          float t = max(uK, clamp((uBus.x - (aC.x * uFly.w - uFly.x) + aD * 1.2) / uFly.y, 0.0, 1.0));       // 버스의 앞머리가 다가온 정도(같은 줄에서는 윗줄이 조금 먼저)
          float u = 1.0 - t, e = 1.0 - u * u * u;                                                  // 처음에 빠르고 끝으로 갈수록 느려져 조용히 선다(지나치지 않는다)
          vK = smoothstep(0.0, 0.55, t);
          float sc = mix(uFrom.w, 1.0, e) * (1.0 + 0.03 * vH), an = (1.0 - e) * uFly.z, cs = cos(an), sn = sin(an);
          vec2 l = (position.xy - aC) * sc;                                                        // 타일의 한가운데에서 본 자리: 조금 작게, 버스 쪽으로 조금 돌려서 시작한다
          vec3 p = vec3(aC, 0.0) + uFrom.xyz * (1.0 - e) + vec3(l.x * cs, l.y, l.x * sn);          // 제자리 + 아직 남은 거리
          p.xy -= uPtr * (0.02 + 0.045 * aZ) * e; p.z += (0.3 * aZ + 0.25 * vH) * e;               // 포인터를 따라 깊이만큼 조금 어긋난다. 포인터를 올린 타일은 앞으로 나온다
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform sampler2D uLit; uniform sampler2D uFrost; uniform vec2 uRes; uniform float uFrostK; uniform float uGlass; uniform float uTime; uniform float uHalf; uniform vec2 uBus; uniform vec4 uSize;
        varying vec2 vUv; varying vec2 vQ; varying float vK; varying float vX; varying float vH;
        void main() {
          vec4 lit = texture2D(uLit, vUv), art = mix(texture2D(uMap, vUv), lit, vH * uGlass);            // 유리 타일: 포인터를 올리면 더 밝은 유리 그림으로 바뀐다(내용의 자리는 같다)
          vec2 q = (vQ - 0.5) * (uSize.xy + 2.0 * uSize.z), e = abs(q) - (uSize.xy * 0.5 - uSize.w); float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - uSize.w;   // 둥근 사각형의 가장자리까지의 거리(m, 안쪽이 음수)
          float aa = max(fwidth(d), 0.0005), mask = 1.0 - smoothstep(-aa, aa, d), rim = (1.0 - smoothstep(0.0, 0.05, abs(d + 0.03))) * mask;
          float bus = exp(-pow((vX - uBus.x) / 2.9, 2.0)) * uBus.y;                                     // 뒤로 지나가는 버스의 앞머리에 가까운 정도
          vec3 frost = texture2D(uFrost, gl_FragCoord.xy / uRes).rgb * (0.6 + 0.4 * bus + 0.5 * vH * uGlass) + vec3(0.012, 0.026, 0.06) * (1.0 + 2.2 * vH * uGlass);   // 타일 뒤의 장면(더 뿌옇게 만든 것). 버스가 뒤에 오면 밝아진다
          vec3 inRgb = mix(art.rgb, frost * (1.0 - art.a) + art.rgb * art.a, uFrostK); float inA = mix(art.a, 1.0, uFrostK);
          float sh = exp(-pow((vX / uHalf * 0.5 + 0.5 + vQ.y * 0.04 - fract(uTime / 9.0) * 2.4 + 0.7) / 0.07, 2.0)) * 0.06;   // 타일들을 천천히 스치는 빛
          inRgb += vec3(0.7, 0.85, 1.0) * sh + vec3(0.55, 0.78, 1.0) * rim * (bus * 0.7 + vH * uGlass * 0.22) + art.rgb * art.a * bus * 0.22;
          float wh = vH * (1.0 - uGlass); inRgb = mix(inRgb, lit.rgb, wh * 0.96); inA = mix(inA, 1.0, wh);   // 흰 타일(style: 'white')에서만: 불이 켜진 그림으로 덮는다
          vec4 outside = mix(art, lit, wh);                                                             // 타일 바깥: 둘레로 번지는 빛
          gl_FragColor = vec4(mix(outside.rgb, inRgb, mask), mix(outside.a * (1.0 + 0.6 * bus), inA, mask) * vK); }` });
    const face = new THREE.Mesh(geo, mat); face.frustumCulled = false; face.renderOrder = 5; g.add(face);
    /* 바닥에 번지는 빛 */
    const gc = document.createElement('canvas'); gc.width = 256; gc.height = 64; const q = gc.getContext('2d'), gg = q.createRadialGradient(128, 0, 0, 128, 0, 128); gg.addColorStop(0, glass ? 'rgba(70,140,255,0.42)' : 'rgba(210,228,255,0.6)'); gg.addColorStop(1, 'rgba(70,150,255,0)'); q.fillStyle = gg; q.scale(1, 0.5); q.fillRect(0, 0, 256, 128);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(L.BW * 1.45, 6.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.rotation.x = -Math.PI / 2; gl.position.set(0, 0.14, 3.1); g.add(gl);
    const paint = (c, t, lit) => { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      for (let i = 0; i < L.n; i++) tile(x, (i % L.cols) * cellW + PAD * S, Math.floor(i / L.cols) * cellH + PAD * S, L.tw * S, L.th * S, S, i, lit); t.needsUpdate = true; };
    const m = { L, g, mat, tiles, glow: gl.material, redraw() { paint(cv, tex, false); paint(cl, texL, true); } };
    m.redraw(); g.visible = false; group.add(g); return m;
  }
  /* ── HTML 로 그리는 내용(2026-12-22): 심벌·이름·화살표·'서비스 화면 보기' ──
     3D 장면은 기기에 따라 화면보다 낮은 해상도로 그려진다(화소 수의 상한, 느린 기기에서 스스로 낮추는 해상도). 내용을 타일 그림에 넣으면 로고와 이름이 그만큼 흐려진다.
     그래서 유리 타일(몸체·테두리·빛)만 3D 로 그리고, 내용은 그 위에 얹는 HTML 요소로 그린다: 3D 의 해상도와 상관없이 화면의 화소 그대로 또렷하다.
     요소는 main.js 가 타일마다 만든 영역(.wu-hot__a)이다. fill() 이 내용을 넣고, place() 가 매 프레임 타일의 네 꼭짓점을 화면으로 옮겨 그 자리에 맞춘다(모양은 journey.css 의 .wu-t).
     크기는 모두 m 로 적는다: 요소의 --m(1m 가 몇 px 인지)에 곱해진다. 글자 크기·간격은 예전에 타일 그림에 그리던 값 그대로다 */
  const doms = new Map(), urls = new WeakMap(), meas = document.createElement('canvas').getContext('2d'), st = { bus: 0, px: 0, py: 0 }, v3 = new THREE.Vector3(), QX = [0, 0, 0, 0], QY = [0, 0, 0, 0];
  const urlOf = (c) => { let u = urls.get(c); if (u === undefined) { try { u = c.toDataURL('image/png'); } catch (e) { u = ''; } urls.set(c, u); } return u; };
  const picOf = (i) => (MODE === 'logo' ? (glass ? logos[i] : colors[i]) : MODE === 'name' ? null : glass && MODE === 'mark' ? marks[i] : markC[i]);   // 타일에 넣는 그림: 로고 전체 / 없음 / 심벌(흰색 한 가지) / 심벌(원래 색)
  const mk = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text != null) n.textContent = text; return n; };
  const paintDom = (i) => {
    const d = doms.get(i), org = WITHUS.orgs[i]; if (!d || !org) return;
    const { el, tall } = d, L = layoutOf(tall), box = LOGO_BOX[tall ? 'tall' : 'wide'], pic = el.querySelector('.wu-t__pic'), name = el.querySelector('.wu-t__name'), src = picOf(i), url = src ? urlOf(src) : '';
    const logo = MODE === 'logo' && !!url, chip = MODE === 'chip' && glass && !!url, fs = ((MODE === 'name' ? 60 : 56) / 241) * (box[1] / 0.33);   // 글자 크기(m)
    el.classList.toggle('is-logo', logo); pic.classList.toggle('is-chip', chip); pic.hidden = !url; name.hidden = logo;
    if (url) { let im = pic.firstChild; if (!im) { im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.draggable = false; pic.append(im); } if (im.getAttribute('src') !== url) im.src = url; pic.style.setProperty('--ar', (src.width / src.height).toFixed(4)); }
    if (logo) { const q = Math.min((L.tw * box[0]) / src.width, (L.th * box[1]) / src.height); pic.style.setProperty('--lw', (src.width * q).toFixed(4)); pic.style.setProperty('--lh', (src.height * q).toFixed(4)); el.style.setProperty('--fit', '1'); return; }
    meas.font = `600 100px ${F}`;                                                              // 이름이 길면 심벌·간격·이름이 타일 너비의 80% 안에 들어오게 함께 줄인다
    const eh = chip ? fs * 1.95 : fs * 1.72, tot = (url ? (chip ? eh : (src.width / src.height) * eh) + fs * 0.42 : 0) + (meas.measureText(org.name).width / 100) * fs;
    el.style.setProperty('--fsm', fs.toFixed(4)); el.style.setProperty('--fit', Math.min(1, (L.tw * 0.8) / tot).toFixed(4));
  };
  const redrawAll = () => { for (const key in made) made[key].redraw(); for (const i of doms.keys()) paintDom(i); };
  WITHUS.orgs.forEach((org, i) => { if (!org.logo) return; const im = new Image(); im.onload = () => { logos[i] = prepLogo(im, glass); colors[i] = prepLogo(im, false); const m = cutMark(im); if (m) { marks[i] = prepLogo(m, glass); markC[i] = prepLogo(m, false); } redrawAll(); }; im.src = org.logo; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redrawAll);

  return {
    group,
    get layout() { return cur ? cur.L : layoutOf(false); },
    /** 화면이 세로로 길면 true: 2장씩 놓는 배치로 바꾼다 */
    setTall(tall) { const key = tall ? 'tall' : 'wide'; if (cur && cur.key === key) return; if (cur) cur.g.visible = false; cur = made[key] || (made[key] = Object.assign(make(tall), { key })); cur.g.visible = true; cur.mat.uniforms.uK.value = k; cur.sharp = undefined; },
    /** 배너를 '빛 번짐과 배경 흐림 뒤에 그리는 층'에 둘지(main.js 의 SHARP). 로고의 가장자리가 번지지 않고, 배경만 흐려진다. 스마트폰 장면에서는 끈다 */
    setSharp(on) { if (!cur || !sharpLayer || cur.sharp === on) return; cur.sharp = on; cur.g.traverse((o) => o.layers.set(on ? sharpLayer : 0)); },
    /** 포인터가 i 번째 타일에 올라왔는지(main.js 가 타일 위에 얹은 영역에서 알려 준다) */
    hover(i, on) { if (i >= 0 && i < MAXN) hovTo[i] = on ? 1 : 0; },
    /** k: 타일을 버스와 상관없이 제자리에 두는 정도(0~1. 동작 줄이기에서 쓴다), time: 초. o: { bus: 버스 앞머리의 x(세계 좌표), busK: 그 빛의 세기, ptr: [x, y](-1~1), frost: 뿌옇게 만든 장면 그림, frostK: 그것을 쓰는 정도, res: [그리는 화소 너비, 높이] } */
    update(kk, time, o = {}) { k = kk; const dt = Math.min(0.1, Math.max(0, time - lastT)); lastT = time; for (let i = 0; i < MAXN; i++) hov[i] += (hovTo[i] - hov[i]) * (1 - Math.exp(-dt * 9));
      if (!cur) return; const u = cur.mat.uniforms; u.uK.value = kk; u.uTime.value = time; cur.glow.opacity = 0.3 + 0.7 * Math.max(kk, Math.min(1, Math.max(0, ((o.bus || 0) - WU.x + (cur.L.BW / 2) * FLY.wave + FLY.from) / (cur.L.BW * FLY.wave + FLY.len))));
      st.bus = (o.bus || 0) - WU.x; if (o.ptr) { st.px = o.ptr[0]; st.py = o.ptr[1]; }
      u.uBus.value.set(st.bus, o.busK || 0); if (o.ptr) u.uPtr.value.set(o.ptr[0], o.ptr[1]); u.uFrost.value = o.frost || null; u.uFrostK.value = glass && o.frost ? o.frostK || 0 : 0; if (o.res) u.uRes.value.set(o.res[0], o.res[1]); },
    /** 타일 위에 얹는 요소(el)에 i 번째 타일의 내용을 넣는다. tall: 세로 배치인지. 로고 그림이나 서체가 나중에 불러와지면 알아서 다시 맞춘다 */
    fill(el, i, tall) {
      const org = WITHUS.orgs[i], next = !org && i === WITHUS.orgs.length && WITHUS.next;
      el.textContent = ''; el.classList.add('wu-t'); el.classList.toggle('wu-t--white', !glass); doms.set(i, { el, tall });
      if (!org) { if (next) el.append(mk('span', 'wu-t__next', `${next.label}  ·  ${next.sub}`)); return; }
      const row = mk('span', 'wu-t__row'); row.append(mk('span', 'wu-t__pic'), mk('span', 'wu-t__name', org.name)); el.append(row);
      if (org.url && glass) {                                                                // 주소가 있는 기관: 이름의 오른쪽 위에 작은 화살표, 포인터를 올리면 아래에 '서비스 화면 보기'
        const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
        svg.setAttribute('class', 'wu-t__go'); svg.setAttribute('viewBox', '-1 -1 2 2'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', 'M-1 1 1-1M-.5-1H1V.5'); path.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(path); row.append(svg);
        el.append(mk('span', 'wu-t__label', '서비스 화면 보기'));
      } else if (org.url) { el.classList.add('has-label'); el.append(mk('span', 'wu-t__label', '서비스 화면 보기  ↗')); }
      paintDom(i);
    },
    /** 내용 요소를 타일의 지금 자리에 맞춘다(매 프레임). cells: [{ c: cells() 의 항목, el }], W·H: 화면 크기(px),
        m: 타일이 제자리에 섰을 때 1m 가 몇 px 인지(요소의 크기와 글자 크기의 기준), fade: 장면 전체의 투명도, dpr: 기기의 화소 배율.
        자리는 위의 vertexShader 와 같은 계산이다(날아오는 동안의 자리·기울기, 포인터에 따른 어긋남, 포인터를 올렸을 때 앞으로 나오는 것까지).
        제자리에 선 타일은 화소 경계에 맞춰 놓는다(반 화소 걸치면 글자가 무뎌진다) */
    place(cells, camera, W, H, { m = 0, fade = 1, dpr = 1 } = {}) {
      if (!cur || !cells.length || !(m > 0)) return;
      const L = cur.L, w = L.tw * m, h = L.th * m, hw = L.tw / 2, hh = L.th / 2, host = cells[0].el.parentNode, ms = `${m.toFixed(3)}px`, size = `${w.toFixed(2)}|${h.toFixed(2)}`;
      if (host.__m !== ms) { host.__m = ms; host.style.setProperty('--m', ms); }
      for (const { c, el } of cells) {
        const T = cur.tiles[c.i]; if (!T) continue;
        const hv = hov[Math.min(c.i, MAXN - 1)], t = Math.max(k, Math.min(1, Math.max(0, (st.bus - (T.cx * FLY.wave - FLY.from) + T.d * 1.2) / FLY.len))), u = 1 - t, e = 1 - u * u * u, a = Math.min(1, t / 0.55), vk = a * a * (3 - 2 * a) * fade;
        const sc = (FLY.small + (1 - FLY.small) * e) * (1 + 0.03 * hv), an = (1 - e) * FLY.turn, cs = Math.cos(an), sn = Math.sin(an), par = (0.02 + 0.045 * T.dz) * e;
        const ox = T.cx + FLY.start[0] * (1 - e) - st.px * par, oy = T.cy + FLY.start[1] * (1 - e) - st.py * par, oz = FLY.start[2] * (1 - e) + (0.3 * T.dz + 0.25 * hv) * e;
        let see = vk >= 0.004;
        for (let q = 0; q < 4 && see; q++) { const lx = (q === 0 || q === 3 ? -hw : hw) * sc, ly = (q < 2 ? hh : -hh) * sc;      // 왼쪽 위, 오른쪽 위, 오른쪽 아래, 왼쪽 아래
          v3.set(group.position.x + ox + lx * cs, group.position.y + oy + ly, group.position.z + oz + lx * sn).project(camera); if (!(v3.z > -1 && v3.z < 1)) see = false; QX[q] = (v3.x * 0.5 + 0.5) * W; QY[q] = (0.5 - v3.y * 0.5) * H; }
        if (see && (Math.max(QX[0], QX[1], QX[2], QX[3]) < 0 || Math.min(QX[0], QX[1], QX[2], QX[3]) > W || Math.max(QY[0], QY[1], QY[2], QY[3]) < 0 || Math.min(QY[0], QY[1], QY[2], QY[3]) > H)) see = false;   // 화면 밖
        if (!see) { if (el.__see !== 0) { el.__see = 0; el.style.visibility = 'hidden'; } continue; }
        let tr;
        if (an < 1e-4) {                                                                     // 정면: 옮기고 크기만 맞춘다. 가만히 선 타일은 화소 경계에 맞춘다
          const snap = hv < 0.003 && e > 0.9995, x0 = snap ? Math.round(QX[0] * dpr) / dpr : QX[0], y0 = snap ? Math.round(QY[0] * dpr) / dpr : QY[0];
          tr = `translate(${x0.toFixed(3)}px, ${y0.toFixed(3)}px) scale(${((QX[1] - QX[0]) / w).toFixed(5)}, ${((QY[3] - QY[0]) / h).toFixed(5)})`;
        } else {                                                                             // 날아오는 중: 네 꼭짓점에 맞는 투영 변환
          const dx1 = QX[1] - QX[2], dx2 = QX[3] - QX[2], sx = QX[0] - QX[1] + QX[2] - QX[3], dy1 = QY[1] - QY[2], dy2 = QY[3] - QY[2], sy = QY[0] - QY[1] + QY[2] - QY[3], den = dx1 * dy2 - dx2 * dy1 || 1e-9;
          const g = (sx * dy2 - dx2 * sy) / den, hq = (dx1 * sy - sx * dy1) / den, f6 = (n) => n.toFixed(6);
          tr = `matrix3d(${f6((QX[1] - QX[0] + g * QX[1]) / w)}, ${f6((QY[1] - QY[0] + g * QY[1]) / w)}, 0, ${(g / w).toExponential(6)}, ${f6((QX[3] - QX[0] + hq * QX[3]) / h)}, ${f6((QY[3] - QY[0] + hq * QY[3]) / h)}, 0, ${(hq / h).toExponential(6)}, 0, 0, 1, 0, ${QX[0].toFixed(3)}, ${QY[0].toFixed(3)}, 0, 1)`;
        }
        const op = vk.toFixed(3), hs = hv.toFixed(3);
        if (el.__size !== size) { el.__size = size; el.style.width = `${w.toFixed(2)}px`; el.style.height = `${h.toFixed(2)}px`; }
        if (el.__tr !== tr) { el.__tr = tr; el.style.transform = tr; }
        if (el.__op !== op) { el.__op = op; el.style.opacity = op; }
        if (el.__h !== hs) { el.__h = hs; el.style.setProperty('--h', hs); el.classList.toggle('is-hot', hv > 0.5); }
        if (el.__see !== 1) { el.__see = 1; el.style.visibility = 'visible'; }
      }
    },
    /** 타일의 자리(세계 좌표의 왼쪽 위·오른쪽 아래)와 내용. main.js 가 타일마다 요소를 만들어 내용을 얹고(fill·place) 포인터를 받는다(주소가 있으면 링크) */
    cells() { const L = this.layout, out = [];
      for (let i = 0; i < L.n; i++) { const org = WITHUS.orgs[i], next = !org && i === WITHUS.orgs.length && WITHUS.next; if (!org && !next) continue;
        const at = cellAt(L, i), x0 = -L.BW / 2 + at.c * L.cw, y1 = Y0 + L.BH - at.r * L.ch; out.push({ i, org, next, x0: WU.x + x0, x1: WU.x + x0 + L.tw, y1, y0: y1 - L.th, z: WU.z }); }
      return out; },
  };
}
