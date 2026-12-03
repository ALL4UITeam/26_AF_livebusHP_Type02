/**
 * 정류장 구간(6차): 태양광 BIT 안내기, 쉘터, 스마트폰, 그리고 정보 노드에서 두 기기로 전해지는 빛.
 *
 * BIT 는 브로슈어(올포랜드 AI LIVEBUS, eBIT 태양광형)의 구조를 따른다:
 * 둥근 받침 → 각진 지주 → 지주 앞에 붙은 세로형 화면 → 지주 꼭대기의 기울어진 직사각형 태양광 패널.
 * 재질과 화면 색은 이 3D 세계(검정·남색·시안)에 맞췄다. 치수는 브로슈어 그림의 비례를 따른 값이며 실측값이 아니다.
 *
 * 정보 전달은 버스 위의 '정보 노드'에서 출발한다. 같은 버스의 정보가 BIT 와 BIS 에 각각 제공되는 모습이며,
 * BIT 에서 스마트폰으로 가는 선은 없다. 노드는 날아가지 않고 버스 위에 남는다.
 * 전달의 모든 상태는 '그 구간 안에서의 스크롤 진행률' 하나로 정해진다: 멈추면 그 자리에 멈추고, 올리면 그대로 되돌아가고,
 * 빠르게 지나가도 도착한 상태가 맞게 나온다. 시간으로 흐르는 것은 빛의 아주 약한 밝기 변화뿐이다.
 *
 * 9차·10차(2026-12-02): 스마트폰 장면. 피그마 시안 두 장(30:70 밝은 화면 / 30:71 어두운 화면)은 참고만 하고 이 페이지의 흐름에 맞게 다시 잡았다.
 * 스마트폰은 화면 가운데에 정면으로 서고, 버스와 정보 노드는 그 오른쪽 멀리에 있다. 노드의 빛이 스마트폰의 오른쪽 테두리에 닿으면
 * 그 테두리에서부터 새 화면(어두운 화면)이 쓸려 들어오고(bisStage 의 wipe), 버스 표시가 정류장으로 옮겨 가며 '곧 도착' → '도착' 으로 바뀐다. 버스가 떠나면 '출발'.
 */
import { fatLines, dots, RES } from './lines.js';

const FONT = '"Freesentation", "Pretendard Variable", Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
export const ROUTE = { no: '01', dest: 'LIVEBUS행', stops: ['시청 앞', '중앙시장', '라이브 정류장', '도서관', '터미널'], here: 2 };

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ramp = (a, b, x) => clamp01((x - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);

/**
 * 진행률 위의 구간들. main.js 는 bit·bis 두 구간에 스크롤을 더 길게 배정한다(큰 카메라 이동은 이 구간 밖에 있다).
 */
export const TL = {
  bit: [1.385, 1.545],                      // BIT 전달 구간: 버스가 정류장에 선 뒤(1.38) ~ BIT 구도의 끝
  phoneIn: [1.57, 1.655],                   // 스마트폰이 올라오는 구간(BIT 는 중경으로 물러난다)
  bis: [1.655, 1.885],                      // BIS 전달 구간: 스마트폰이 자리를 잡은 뒤 ~ 버스가 떠나기 전
  depart: 1.9, phoneOut: [1.885, 1.96],
  bisWipe: [0.6, 0.73], bisZoom: [0.6, 0.88],     // BIS 구간 안에서의 진행률(u): 빛이 닿은 테두리에서 새 화면이 쓸려 들어오는 구간, 조금 다가가는 구간
};
/**
 * 한 번의 전달 안에서의 단계(구간 진행률 u, 0~1).
 * 0~0.2 구도 정착, 노드 강조, 경로 형성 → 0.2~0.6 빛의 묶음이 이동 → 0.6~0.8 수신 반응과 정보 갱신 → 0.8~1 갱신된 정보 확인, 바깥 경로 정리
 */
export const PH = { path: [0.05, 0.2], flow: [0.2, 0.6], done: 0.62, clear: [0.8, 0.96] };
/** 진행률 → [BIT 전달의 u, BIS 전달의 u] */
export const transferU = (p) => [ramp(TL.bit[0], TL.bit[1], p), ramp(TL.bis[0], TL.bis[1], p)];
/**
 * BIS 장면의 진행. wipe: 빛이 닿은 테두리에서부터 새 화면(갱신된 정보)이 덮어 가는 정도 0~1, zoom: 조금 다가가는 정도 0~1.
 * 동작 줄이기에서는 움직임 없이 마지막 상태를 보여 준다.
 */
export const bisStage = (p, reduce = false) => {
  const u = ramp(TL.bis[0], TL.bis[1], p);
  if (reduce) return { zoom: 1, wipe: 1 };
  return { zoom: ease(ramp(TL.bisZoom[0], TL.bisZoom[1], u)), wipe: ramp(TL.bisWipe[0], TL.bisWipe[1], u) };
};
/** 전달을 앞두고 노드가 약간 밝아지는 정도(빛이 떠난 뒤에는 원래대로) */
export const nodeEmph = (u) => ease(ramp(0.0, 0.14, u)) * (1 - ease(ramp(0.5, 0.66, u)));

export function buildStop(THREE, scene, STOP) {
  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const rr = (w, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  };
  const slab = (w, h, d, r, mat, bevel = 0.012) => new THREE.Mesh(new THREE.ExtrudeGeometry(rr(w, h, r), { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 }), mat);
  const screenTex = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return { c, g: c.getContext('2d'), t }; };
  const glassOver = new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.14, envMapIntensity: 1.1 });
  /* 정류장 시설의 재질: 버스 재질과 따로 둔다(버스의 오프닝 효과가 묻어나지 않게) */
  const S = {
    frame: new THREE.MeshStandardMaterial({ color: 0x0a0e15, metalness: 0.7, roughness: 0.42, envMapIntensity: 0.9 }),
    pole: new THREE.MeshStandardMaterial({ color: 0x0c1118, metalness: 0.75, roughness: 0.36, envMapIntensity: 1.0 }),
    matte: new THREE.MeshStandardMaterial({ color: 0x030405, metalness: 0.1, roughness: 0.85, envMapIntensity: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x525b6b, metalness: 1, roughness: 0.3, envMapIntensity: 1.0 }),
    cyan: new THREE.MeshBasicMaterial({ color: 0x1f9bd8 }),
  };
  const Y = 0.12;                                                     // 인도 높이

  /* ── BIT 안내기(브로슈어의 태양광형) ── */
  const BIT_AT = { x: STOP.x + 15.8, z: 7.5, yaw: 0.5 };             // 선 버스의 앞머리에서 10m 남짓 앞, 인도 위
  const bit = new THREE.Group(); bit.position.set(BIT_AT.x, Y, BIT_AT.z); bit.rotation.y = BIT_AT.yaw; bit.scale.setScalar(1.3); scene.add(bit);   // 장면의 주인공으로 보이도록 1.3배(비례는 그대로)
  add(new THREE.CylinderGeometry(0.34, 0.37, 0.07, 40), S.pole, 0, 0.035, 0, bit);                                     // 둥근 받침
  add(new THREE.CylinderGeometry(0.2, 0.26, 0.08, 32), S.pole, 0, 0.11, 0, bit);
  add(new THREE.BoxGeometry(0.15, 3.02, 0.15), S.pole, 0, 1.51, 0, bit);                                                // 각진 지주
  const body = slab(0.86, 1.46, 0.085, 0.07, S.frame, 0.016); body.position.set(0, 1.78, 0.08); bit.add(body);        // 세로형 화면 몸체(지주 앞)
  add(new THREE.BoxGeometry(0.3, 0.5, 0.06), S.pole, 0, 1.78, 0.06, bit);                                               // 지주와 몸체를 잇는 받침
  const bitScr = screenTex(512, 912);
  add(new THREE.PlaneGeometry(0.74, 1.318), new THREE.MeshBasicMaterial({ map: bitScr.t }), 0, 1.78, 0.1825, bit);
  add(new THREE.PlaneGeometry(0.78, 1.36), glassOver, 0, 1.78, 0.185, bit);
  add(new THREE.BoxGeometry(0.11, 0.2, 0.11), S.metal, 0, 3.06, 0, bit);                                                // 패널 받침대
  const panel = new THREE.Group(); panel.position.set(0, 3.2, 0.03); panel.rotation.x = 0.42; bit.add(panel);          // 꼭대기의 기울어진 태양광 패널(화면 쪽으로 숙인다)
  const pFrame = slab(1.3, 0.76, 0.03, 0.02, S.metal, 0.005); pFrame.rotation.x = -Math.PI / 2; pFrame.position.y = -0.03; panel.add(pFrame);
  const sol = screenTex(384, 224); sol.g.fillStyle = '#060b1a'; sol.g.fillRect(0, 0, 384, 224);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { sol.g.fillStyle = (i + j) % 2 ? '#0c1838' : '#0a1430'; sol.g.fillRect(i * 64 + 2, j * 74.6 + 2, 60, 70.6); }
  sol.g.strokeStyle = 'rgba(150,175,225,0.28)'; sol.g.lineWidth = 1;
  for (let i = 0; i < 6; i++) for (const dx of [21, 43]) { sol.g.beginPath(); sol.g.moveTo(i * 64 + dx, 0); sol.g.lineTo(i * 64 + dx, 224); sol.g.stroke(); }
  sol.t.needsUpdate = true;
  /* 패널은 빛을 내지 않는다. 주변 빛을 반사할 뿐이라 수신 장치처럼 보이지 않는다 */
  const cells = add(new THREE.PlaneGeometry(1.24, 0.7), new THREE.MeshPhysicalMaterial({ map: sol.t, metalness: 0.2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.1 }), 0, 0.012, 0, panel); cells.rotation.x = -Math.PI / 2;
  const cellsUnder = add(new THREE.PlaneGeometry(1.24, 0.7), S.matte, 0, -0.045, 0, panel); cellsUnder.rotation.x = Math.PI / 2;
  bit.updateMatrixWorld(true);
  const bitPort = new THREE.Vector3(-0.475, 2.08, 0.1).applyMatrix4(bit.matrixWorld);     // 빛이 닿는 곳: 몸체의 버스 쪽 옆면(패널이 아니다)
  const bitCenter = new THREE.Vector3(0, 1.78, 0.1).applyMatrix4(bit.matrixWorld);
  const bitEdge = [new THREE.Vector3(-0.475, 2.42, 0.1).applyMatrix4(bit.matrixWorld), new THREE.Vector3(-0.475, 1.74, 0.1).applyMatrix4(bit.matrixWorld)], pEdge = [new THREE.Vector3(), new THREE.Vector3()];

  /* ── 쉘터: BIT 바로 뒤(브로슈어 표지의 배치). 가는 기둥, 얇은 지붕, 어두운 유리 뒷면, 벤치 ── */
  const shelter = new THREE.Group(); shelter.position.set(BIT_AT.x + 4.9, Y, 7.55); scene.add(shelter);
  const roof = slab(4.6, 1.7, 0.07, 0.12, S.frame); roof.rotation.x = -Math.PI / 2; roof.position.set(0, 2.55, 0); shelter.add(roof);
  for (const x of [-2.1, 2.1]) for (const z of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.07, 2.55, 0.07), S.pole, x, 1.275, z, shelter);
  add(new THREE.BoxGeometry(4.2, 1.7, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x05080f, metalness: 0, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.32, envMapIntensity: 1.0 }), 0, 1.35, 0.72, shelter);
  add(new THREE.BoxGeometry(3.0, 0.06, 0.4), S.frame, 0, 0.48, 0.35, shelter);
  for (const x of [-1.2, 1.2]) add(new THREE.BoxGeometry(0.06, 0.48, 0.34), S.pole, x, 0.24, 0.35, shelter);
  add(new THREE.BoxGeometry(4.3, 0.02, 0.025), S.cyan, 0, 2.52, -0.83, shelter);   // 지붕 끝의 가는 시안색 선

  /* ── 스마트폰: 화면 가운데에 정면으로 서는 큰 기기. 어두운 금속 테두리(장면의 조명과 주변 빛을 받는다), 옆 버튼, 둥근 모서리의 화면.
     화면은 밝은 것(직전 정보) 위에 어두운 것(갱신된 정보)을 겹쳐 두고, 빛이 닿은 테두리에서부터 쓸어 넣는다.
     화면 색은 톤 매핑 없이 그린 그대로 나온다(밝기와 대비를 지키려고) ── */
  const phone = new THREE.Group(); scene.add(phone);
  const pMetal = new THREE.MeshStandardMaterial({ color: 0x7f93b8, metalness: 1, roughness: 0.3, envMapIntensity: 1.5, emissive: 0x0a1c40, emissiveIntensity: 0.45 });
  const pBody = slab(0.074, 0.156, 0.0075, 0.012, pMetal, 0.0012); pBody.position.z = -0.0075; phone.add(pBody);
  const pBack = slab(0.071, 0.153, 0.001, 0.011, S.frame, 0.0005); pBack.position.z = -0.0096; phone.add(pBack);
  for (const [x, y, h] of [[0.0386, 0.022, 0.016], [-0.0386, 0.03, 0.009], [-0.0386, 0.016, 0.009]]) add(new THREE.BoxGeometry(0.0012, h, 0.0028), pMetal, x, y, -0.0038, phone);   // 전원·음량 버튼
  const SW = 0.0684, SH = 0.1482, PW = 540, PH2 = 1170, SS = (() => { const need = (window.innerHeight * Math.min(window.devicePixelRatio || 1, 2) * 0.76) / 1170; return Math.min(window.innerWidth, window.innerHeight) < 600 || need <= 1.05 ? 1 : need <= 1.55 ? 1.5 : 2; })();   // 화면 그림은 540×1170 좌표로 그리고, 화면에 보이는 크기가 그보다 클 때만 더 크게 굽는다(스마트폰 화면의 높이는 창 높이의 76% 안쪽)
  const pScr = [screenTex(PW * SS, PH2 * SS), screenTex(PW * SS, PH2 * SS)];                                                // [밝은 화면, 어두운 화면]
  const scrGeo = new THREE.ShapeGeometry(rr(SW, SH, 0.0096), 10);
  { const pos = scrGeo.attributes.position, uv = scrGeo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / SW + 0.5, pos.getY(i) / SH + 0.5); }
  add(new THREE.ShapeGeometry(rr(0.0712, 0.1532, 0.0108), 10), S.matte, 0, 0, 0.00135, phone);                              // 화면 둘레의 검은 테
  const pScrA = add(scrGeo, new THREE.MeshBasicMaterial({ map: pScr[0].t, toneMapped: false }), 0, 0, 0.0015, phone);
  /* 위에 겹치는 새 화면: uWipe(0~1)만큼만 보인다. uDir 0 = 오른쪽에서 왼쪽으로, 1 = 위에서 아래로. 앞 가장자리에 가는 빛이 따라간다 */
  const wipeU = { map: { value: pScr[1].t }, uWipe: { value: 0 }, uDir: { value: 0 } };
  const pScrB = add(scrGeo, new THREE.ShaderMaterial({ uniforms: wipeU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform float uWipe; uniform float uDir;
      void main() { float t = mix(1.0 - vUv.x, 1.0 - vUv.y, uDir), e = uWipe * 1.16 - 0.08;                 // t: 빛이 닿은 테두리에서 잰 거리(0~1), e: 쓸려 온 앞 가장자리
        float a = 1.0 - smoothstep(e - 0.012, e + 0.012, t); if (a < 0.003) discard;
        float line = exp(-pow((t - e) / 0.03, 2.0)) * step(0.001, uWipe) * (1.0 - smoothstep(0.92, 1.0, uWipe));
        gl_FragColor = vec4(texture2D(map, vUv).rgb + vec3(0.25, 0.75, 1.0) * line * 0.9, a); }` }), 0, 0, 0.00156, phone);
  add(new THREE.ShapeGeometry(rr(0.0712, 0.1532, 0.0108), 10), new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.05, envMapIntensity: 0.9, depthWrite: false }), 0, 0, 0.0018, phone);
  add(new THREE.CircleGeometry(0.0015, 16), S.matte, 0, 0.0668, 0.0019, phone);
  /* 기기 뒤의 빛: 테두리에 바짝 붙은 가는 빛과 아래쪽의 낮은 빛. 그림의 가장자리에서는 완전히 0 이 되게 그린다(사각 경계가 보이지 않게) */
  const halo = screenTex(512, 768);
  { const g = halo.g; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 768);
    g.save(); g.translate(256, 596); g.scale(1, 0.22); const fl = g.createRadialGradient(0, 0, 0, 0, 0, 210); fl.addColorStop(0, 'rgba(70,150,255,0.55)'); fl.addColorStop(0.5, 'rgba(40,110,235,0.2)'); fl.addColorStop(1, 'rgba(10,40,160,0)'); g.fillStyle = fl; g.beginPath(); g.arc(0, 0, 210, 0, 7); g.fill(); g.restore();
    g.strokeStyle = 'rgba(110,185,255,1)'; g.lineWidth = 6; g.shadowColor = 'rgba(70,150,255,1)';
    for (const b of [22, 9]) { g.shadowBlur = b; g.beginPath(); const x = 256 - 99, y = 384 - 204, w = 198, h = 408, r = 32; g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.stroke(); }
    g.shadowBlur = 0; g.globalCompositeOperation = 'destination-in';                                                          // 가장자리 60px 은 0 으로 떨어뜨린다
    const mx = g.createLinearGradient(0, 0, 512, 0); mx.addColorStop(0, 'rgba(0,0,0,0)'); mx.addColorStop(0.12, '#000'); mx.addColorStop(0.88, '#000'); mx.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = mx; g.fillRect(0, 0, 512, 768);
    const my = g.createLinearGradient(0, 0, 0, 768); my.addColorStop(0, 'rgba(0,0,0,0)'); my.addColorStop(0.08, '#000'); my.addColorStop(0.92, '#000'); my.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = my; g.fillRect(0, 0, 512, 768);
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 768); g.globalCompositeOperation = 'source-over'; halo.t.needsUpdate = true; }
  const pHalo = add(new THREE.PlaneGeometry(0.074 * 2.6, 0.156 * 1.9), new THREE.MeshBasicMaterial({ map: halo.t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 0, -0.012, phone);
  phone.visible = false;
  const PHONE_D = 1.55;                                               // 카메라에서 스마트폰까지의 거리(m). 손에 든 것처럼 화면 속 정해진 자리에 선다

  /* ── 정보의 전달(서비스의 핵심 효과). 발사가 아니라 '눈으로 따라갈 수 있는 흐름'이다:
     ① 노드가 약간 밝아진다 → ② 노드에서 기기까지 가느다란 경로가 낮은 밝기로 드러난다 → ③ 부드러운 빛의 구간이 경로를 따라 고른 속도로 간다
     → ④ 수신 지점이 밝아지고 기기 테두리에 얇은 빛이 짧게 퍼진다 → ⑤ 화면 속 정보가 반응하고 갱신된다 → ⑥ 바깥 경로와 잔광이 사라지고 갱신된 정보만 남는다.
     깊이 판정을 하므로 차체나 기기 뒤로 가면 가려진다 ── */
  const NS = 44;
  const mkFx = () => {
    const path = fatLines(THREE, NS, { px: [0.9, 2.0], cap: 0, order: 6, frag: 'vec4 shade() { return vec4(mix(vec3(0.1, 0.42, 0.95), vec3(0.5, 0.86, 1.0), vE.y) * vE.x * lineA(), 1.0); }' });
    const edge = fatLines(THREE, 2, { px: [0.9, 1.8], cap: 1, order: 7, frag: 'vec4 shade() { return vec4(vec3(0.36, 0.8, 1.0) * vE.x * (1.0 - along()) * lineA(), 1.0); }' });   // 테두리를 따라 퍼지는 얇은 빛
    path.mesh.visible = edge.mesh.visible = false; scene.add(path.mesh, edge.mesh);
    return { path, edge, u: 0, on: false, done: false };
  };
  const fx = [mkFx(), mkFx()];
  const sig = dots(THREE, 2, { px: [4, 12], order: 7 }); scene.add(sig.mesh);      // 도착점의 수신
  const sharp = [fx[1].path.mesh, fx[1].edge.mesh, sig.mesh];                        // BIS 에서 배경을 흐릴 때에도 또렷하게 남길 것

  /* ── 화면 그리기 ── */
  const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  /* 작은 버스 그림(정면): 화면 속 아이콘으로 쓴다 */
  const busIcon = (g, x, y, s, col, win = 'rgba(2,8,20,0.85)') => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; rrect(g, -20, -24, 40, 40, 8); g.fill();
    g.fillStyle = win; rrect(g, -15, -18, 30, 16, 3); g.fill(); g.beginPath(); g.arc(-11, 8, 3.2, 0, 7); g.arc(11, 8, 3.2, 0, 7); g.fill();
    g.fillStyle = col; g.fillRect(-15, 16, 8, 7); g.fillRect(7, 16, 8, 7); g.restore(); };
  /**
   * BIT 화면(시연용 예시 정보): 머리글(현재 정류장) + 노선 카드 세 장. 첫 번째 도착 버스의 카드가 가장 크고 밝다.
   * st: { status(첫 카드의 도착 상태), on(정보가 갱신되었는가), hit(빛이 닿은 직후의 반응 0~1) }
   */
  function drawBit(st) {
    const g = bitScr.g, W = 512, H = 912;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#061124'); bg.addColorStop(1, '#02060f'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const hd = g.createLinearGradient(0, 0, W, 170); hd.addColorStop(0, '#0d3f9a'); hd.addColorStop(1, '#0a2460'); g.fillStyle = hd; g.fillRect(0, 0, W, 170);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#46cfff'; g.fillRect(34, 36, 5, 28); g.fillStyle = '#b9d6ff'; g.font = `600 27px ${FONT}`; g.fillText('현재 정류장', 50, 51);
    g.fillStyle = '#ffffff'; g.font = `700 54px ${FONT}`; g.fillText(ROUTE.stops[ROUTE.here], 34, 116);
    const soon = st.status === '곧 도착', arr = st.status === '도착', hot = soon || arr;
    /* 첫 번째 카드: 이 정류장에 가장 먼저 오는 버스 */
    { const y = 192, h = 250;
      const cg = g.createLinearGradient(0, y, 0, y + h); cg.addColorStop(0, hot ? 'rgba(31,155,216,0.42)' : '#0c1c3c'); cg.addColorStop(1, hot ? 'rgba(12,52,120,0.5)' : '#0a1730'); g.fillStyle = cg; rrect(g, 20, y, W - 40, h, 24); g.fill();
      if (st.hit > 0) { g.fillStyle = `rgba(110,225,255,${(0.34 * st.hit).toFixed(3)})`; rrect(g, 20, y, W - 40, h, 24); g.fill(); }
      g.lineWidth = hot ? 5 : 2; g.strokeStyle = hot ? '#46cfff' : 'rgba(120,160,230,0.28)'; if (hot) { g.shadowColor = '#46cfff'; g.shadowBlur = 22; } rrect(g, 20, y, W - 40, h, 24); g.stroke(); g.shadowBlur = 0;
      g.fillStyle = '#1f9bd8'; rrect(g, 44, y + 26, 118, 72, 14); g.fill(); g.fillStyle = '#fff'; g.font = `700 54px ${FONT}`; g.textAlign = 'center'; g.fillText(ROUTE.no, 103, y + 64);
      g.textAlign = 'left'; g.fillStyle = '#d4e6ff'; g.font = `600 34px ${FONT}`; g.fillText(ROUTE.dest, 184, y + 64);
      busIcon(g, 78, y + 176, 1.5, arr ? '#7fe3ff' : '#eaf4ff');
      g.fillStyle = arr ? '#7fe3ff' : '#ffffff'; g.font = `700 88px ${FONT}`; g.fillText(st.status, 128, y + 176);
      if (hot) { g.strokeStyle = '#7fe3ff'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'; for (const dx of [0, 20]) { g.beginPath(); g.moveTo(424 + dx, y + 156); g.lineTo(442 + dx, y + 176); g.lineTo(424 + dx, y + 196); g.stroke(); } }
    }
    [['12', '시청 방면', '8분 후'], ['30', '터미널 방면', '15분 후']].forEach(([no, dest, eta], i) => {
      const y = 462 + i * 204, h = 186; g.fillStyle = '#0a1730'; rrect(g, 20, y, W - 40, h, 22); g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(120,160,230,0.22)'; g.stroke();
      g.fillStyle = '#22355c'; rrect(g, 44, y + 22, 100, 60, 12); g.fill(); g.fillStyle = '#fff'; g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.fillText(no, 94, y + 54);
      g.textAlign = 'left'; g.fillStyle = '#a9bddc'; g.font = `600 30px ${FONT}`; g.fillText(dest, 164, y + 54);
      busIcon(g, 70, y + 132, 1.15, '#c9d6ea'); g.fillStyle = '#e6eefb'; g.font = `700 60px ${FONT}`; g.fillText(eta, 112, y + 134);
      g.strokeStyle = 'rgba(160,190,240,0.5)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(446, y + 118); g.lineTo(460, y + 134); g.lineTo(446, y + 150); g.stroke();
    });
    g.fillStyle = '#5f7396'; g.font = `500 21px ${FONT}`; g.fillText('시연용 예시 정보', 34, 890);
    bitScr.t.needsUpdate = true;
  }
  /* 스마트폰 화면의 두 가지 색 구성: [밝은 화면(시안 30:70), 어두운 화면(시안 30:71)] */
  const PAL = [
    { bg: ['#f8fbff', '#e8f0fb'], ink: '#0e1a2c', name: '#2a394f', sub: '#5d6c84', dim: '#a8b4c6', track: '#d3e0f0', line: '#1e90f2', acc: '#157ae6', acc2: '#36a9f7', rowBg: '#d6eaff', rowLine: '', chev: '#157ae6',
      card: ['#ffffff', '#ffffff'], cardLine: 'rgba(120,150,190,0.2)', div: '#e4ebf4', soon: '#157ae6', arrive: '#0b9a66', okBg: '#dcf5e8', ok: '#0b9a66', etaBg: '#e6eef9', eta: '#0e1a2c',
      busA: '#cfe3fa', busB: '#a5c8f2', win: '#f4f9ff', wheel: '#6f8fbd', hub: '#e3eefc', ring: '#ffffff', dotBg: '#f4f8fe', hit: '21,122,230' },
    { bg: ['#081a36', '#030916'], ink: '#ffffff', name: '#d5e2f7', sub: '#a3b7d8', dim: '#62769a', track: '#1a2b4d', line: '#2aa8ff', acc: '#1f9bf0', acc2: '#46c0ff', rowBg: 'rgba(31,155,240,0.2)', rowLine: 'rgba(90,205,255,0.85)', chev: '#cfe6ff',
      card: ['#0f2854', '#091633'], cardLine: 'rgba(90,205,255,0.42)', div: 'rgba(140,170,220,0.22)', soon: '#52d2ff', arrive: '#4fe3a4', okBg: 'rgba(79,227,164,0.16)', ok: '#4fe3a4', etaBg: '#13294f', eta: '#eaf4ff',
      busA: '#3b8fe6', busB: '#1b55a8', win: '#071730', wheel: '#030a16', hub: '#2b5ea8', ring: '#e8f6ff', dotBg: '#04070f', hit: '70,207,255' },
  ];
  /* 도착 카드의 버스 그림(옆모습). 글자·로고는 넣지 않는다 */
  const busArt = (g, cx, cy, C, dark) => { g.save(); g.translate(cx, cy);
    if (dark) { g.shadowColor = 'rgba(60,170,255,0.85)'; g.shadowBlur = 26 * SS; }
    const bg = g.createLinearGradient(0, -42, 0, 34); bg.addColorStop(0, C.busA); bg.addColorStop(1, C.busB); g.fillStyle = bg; rrect(g, -78, -42, 156, 76, 14); g.fill(); g.shadowBlur = 0;
    g.fillStyle = C.win; rrect(g, -70, -32, 28, 32, 6); g.fill(); for (let i = 0; i < 4; i++) { rrect(g, -36 + i * 27, -32, 22, 24, 4); g.fill(); }
    g.fillStyle = dark ? 'rgba(130,220,255,0.9)' : '#ffffff'; rrect(g, -78, 8, 156, 5, 2); g.fill();
    g.fillStyle = C.wheel; g.beginPath(); g.arc(-44, 34, 13, 0, 7); g.arc(44, 34, 13, 0, 7); g.fill(); g.fillStyle = C.hub; g.beginPath(); g.arc(-44, 34, 5, 0, 7); g.arc(44, 34, 5, 0, 7); g.fill();
    if (dark) { g.shadowColor = '#9fe8ff'; g.shadowBlur = 18 * SS; } g.fillStyle = dark ? '#c9f3ff' : '#ffffff'; rrect(g, -78, 15, 13, 8, 3); g.fill(); g.shadowBlur = 0;
    g.restore(); };
  /**
   * 스마트폰 화면(시연용 예시 정보). 실제 버스정보 앱처럼 위에는 노선의 정류장과 버스 위치, 아래에는 도착 카드.
   * 정보의 순서: 노선번호(머리글) → 버스의 현재 위치(노선 위의 버스 표시) → 정류장(강조된 줄) → 도착 상태(카드의 큰 글자) → 다음 정류장과 예정 시간.
   * k: 0 밝은 화면, 1 어두운 화면
   * st: { hit(테두리에 빛이 닿은 직후), edge(빛이 들어오는 테두리: 1 오른쪽, -1 왼쪽, 0 위쪽), busT(정류장 순번으로 잰 버스 위치), prog(이 정류장까지의 진행 0~1),
   *       sw(큰 글자가 바뀌는 정도 0~1), rip(위치가 갱신되는 순간의 물결 0~1), phase(1 정류장으로 오는 중·도착, 2 출발) }
   */
  /* 스마트폰 화면은 세 겹으로 그린다. 움직이지 않는 것(바탕 한 장 + 그 위의 정류장·카드 한 장)은 한 번만 그려 두고,
     값이 바뀔 때는 두 장을 그대로 옮긴 뒤 움직이는 것(노선의 지나온 구간, 버스 표시, 큰 글자, 진행 막대)만 다시 그린다. 번지는 빛(shadowBlur)의 대부분이 움직이지 않는 쪽에 있다 */
  const layer = () => { const c = document.createElement('canvas'); c.width = PW * SS; c.height = PH2 * SS; return { c, g: c.getContext('2d'), key: null }; };
  const pBase = [layer(), layer()], pOver = [layer(), layer()];
  function drawPhone(k, st) {
    const C = PAL[k], dark = k === 1, W = PW, H = PH2;
    const x = 110, yS = [672, 578, 467, 356, 262], yAt = (t) => { const i = Math.min(3, Math.max(0, Math.floor(t))); return yS[i] + (yS[i + 1] - yS[i]) * (t - i); }, yBus = yAt(st.busT);
    const y = 750, h = 382;                                                // 도착 카드의 자리
    let g, glow, noGlow;
    const use = (ctx, clear) => { g = ctx; glow = (col, b) => { if (dark) { g.shadowColor = col; g.shadowBlur = b * SS; } }; noGlow = () => { g.shadowBlur = 0; g.shadowOffsetY = 0; g.shadowColor = 'transparent'; };
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; noGlow(); if (clear) g.clearRect(0, 0, PW * SS, PH2 * SS); g.setTransform(SS, 0, 0, SS, 0, 0); g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineCap = 'round'; g.lineJoin = 'round'; };
    /* ① 바탕: 배경, 빛이 닿은 가장자리, 상태 표시줄, 머리글, 노선의 바탕 선 */
    const base = pBase[k], bKey = `${st.hit}|${st.edge}`;
    if (base.key !== bKey) { base.key = bKey; use(base.g, false);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, C.bg[0]); bg.addColorStop(1, C.bg[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (dark) { const top = g.createRadialGradient(W / 2, 430, 0, W / 2, 430, 460); top.addColorStop(0, 'rgba(31,120,255,0.2)'); top.addColorStop(1, 'rgba(31,120,255,0)'); g.fillStyle = top; g.fillRect(0, 0, W, H); }
    if (st.hit > 0) {                                                      // 빛이 닿은 쪽 가장자리의 짧은 반응
      const gr = st.edge === 0 ? g.createLinearGradient(0, 0, 0, 170) : st.edge > 0 ? g.createLinearGradient(W, 0, W - 170, 0) : g.createLinearGradient(0, 0, 170, 0); gr.addColorStop(0, `rgba(${C.hit},${((dark ? 0.4 : 0.34) * st.hit).toFixed(3)})`); gr.addColorStop(1, `rgba(${C.hit},0)`);
      g.fillStyle = gr; if (st.edge === 0) g.fillRect(0, 0, W, 170); else if (st.edge > 0) g.fillRect(W - 170, 0, 170, H); else g.fillRect(0, 0, 170, H);
    }
    /* 상태 표시줄 */
    g.fillStyle = C.ink; g.strokeStyle = C.ink; g.font = `700 27px ${FONT}`; g.fillText('9:41', 46, 57);
    for (let i = 0; i < 4; i++) g.fillRect(386 + i * 9, 66 - 6 - i * 4, 6, 6 + i * 4);
    g.lineWidth = 3.4; for (const r of [7, 13.5, 20]) { g.beginPath(); g.arc(442, 68, r, Math.PI * 1.25, Math.PI * 1.75); g.stroke(); } g.beginPath(); g.arc(442, 67, 2.4, 0, 7); g.fill();
    g.lineWidth = 2.6; rrect(g, 464, 46, 38, 20, 6); g.stroke(); rrect(g, 468, 50, 28, 12, 3); g.fill(); g.fillRect(504, 52, 3, 8);
    /* 머리글: 화면 이름과 노선번호 */
    g.lineWidth = 4.5; g.beginPath(); g.moveTo(72, 157); g.lineTo(44, 157); g.moveTo(58, 143); g.lineTo(44, 157); g.lineTo(58, 171); g.stroke();
    g.font = `700 40px ${FONT}`; g.fillText('버스 위치', 98, 158);
    { const pg = g.createLinearGradient(0, 123, 0, 191); pg.addColorStop(0, C.acc2); pg.addColorStop(1, C.acc); g.fillStyle = pg; glow('rgba(60,170,255,0.8)', 16); rrect(g, 370, 123, 137, 68, 34); g.fill(); noGlow();
      g.fillStyle = '#fff'; g.font = `700 33px ${FONT}`; g.textAlign = 'center'; g.fillText(ROUTE.no + '번', 427, 158); g.textAlign = 'left';
      g.lineWidth = 3.6; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(467, 152); g.lineTo(475, 161); g.lineTo(483, 152); g.stroke(); }
      g.lineWidth = 8; g.strokeStyle = C.track; g.beginPath(); g.moveTo(x, yS[0]); g.lineTo(x, yS[4]); g.stroke();
    }
    /* ② 그 위에 놓이는 것: 강조된 줄, 정류장 이름, 도착 카드의 틀과 바뀌지 않는 글자, 버스 그림 */
    const over = pOver[k], oKey = busImg ? 'img' : 'art';
    if (over.key !== oKey) { over.key = oKey; use(over.g, true);
    { g.fillStyle = C.rowBg; rrect(g, 178, 407, 329, 120, 24); g.fill(); if (C.rowLine) { g.lineWidth = 2.5; g.strokeStyle = C.rowLine; glow('rgba(70,190,255,0.7)', 14); g.stroke(); noGlow(); } }
    ROUTE.stops.forEach((name, i) => {
      const y = yS[i], sel = i === ROUTE.here, far = i === ROUTE.stops.length - 1;
      g.fillStyle = C.dotBg; g.beginPath(); g.arc(x, y, sel ? 13 : 11, 0, 7); g.fill(); g.strokeStyle = far ? C.dim : C.line; g.lineWidth = sel ? 6 : 5; g.stroke();
      if (!sel) { g.fillStyle = far ? C.dim : C.name; g.font = `500 30px ${FONT}`; g.fillText(name, 160, y + 1); return; }
      g.fillStyle = C.ink; g.font = `700 37px ${FONT}`; g.fillText(name, 204, 450);
      g.fillStyle = C.acc; rrect(g, 204, 477, 132, 34, 17); g.fill(); g.fillStyle = '#fff'; g.font = `600 20px ${FONT}`; g.textAlign = 'center'; g.fillText('현재 정류장', 270, 495); g.textAlign = 'left';
      g.strokeStyle = C.chev; g.lineWidth = 4; g.beginPath(); g.moveTo(468, 455); g.lineTo(480, 467); g.lineTo(468, 479); g.stroke();
    });
    /* 도착 카드: 노선·행선 → 도착 상태(가장 크게) → 다음 정류장과 예정 시간 */
      { const cg = g.createLinearGradient(0, y, 0, y + h); cg.addColorStop(0, C.card[0]); cg.addColorStop(1, C.card[1]); g.fillStyle = cg;
      if (dark) glow('rgba(50,150,255,0.5)', 22); else { g.shadowColor = 'rgba(30,70,130,0.2)'; g.shadowBlur = 30 * SS; g.shadowOffsetY = 10 * SS; }
      rrect(g, 27, y, W - 54, h, 32); g.fill(); noGlow(); g.lineWidth = 2.5; g.strokeStyle = C.cardLine; g.stroke();
      g.fillStyle = C.acc; rrect(g, 52, y + 24, 54, 54, 14); g.fill(); busIcon(g, 79, y + 54, 0.9, '#ffffff', C.acc);
      g.fillStyle = C.ink; g.font = `700 29px ${FONT}`; g.fillText(`${ROUTE.no}번 · ${ROUTE.dest}`, 122, y + 52);
      g.fillStyle = C.okBg; rrect(g, 378, y + 29, 118, 46, 23); g.fill(); g.fillStyle = C.ok; g.font = `700 22px ${FONT}`; g.fillText('운행 중', 395, y + 53); glow(C.ok, 10); g.beginPath(); g.arc(477, y + 52, 5.5, 0, 7); g.fill(); noGlow();
      g.fillStyle = C.div; g.fillRect(52, y + 98, W - 104, 2); g.fillRect(52, y + 292, W - 104, 2);
      g.fillStyle = C.track; rrect(g, 52, y + 260, 250, 8, 4); g.fill();
      if (busImg) { const bw = 196, bh = bw * busImg.height / busImg.width; g.shadowColor = dark ? 'rgba(60,160,255,0.55)' : 'rgba(30,70,130,0.22)'; g.shadowBlur = (dark ? 20 : 14) * SS; g.shadowOffsetY = (dark ? 0 : 6) * SS; g.drawImage(busImg, 412 - bw / 2, y + 192 - bh / 2, bw, bh); noGlow(); }   // 이 페이지의 3D 버스를 찍은 그림
      else busArt(g, 408, y + 186, C, dark);
      const fy = y + 338; g.fillStyle = C.acc; g.beginPath(); g.arc(66, fy - 4, 10, Math.PI, 0); g.quadraticCurveTo(76, fy + 5, 66, fy + 14); g.quadraticCurveTo(56, fy + 5, 56, fy - 4); g.fill(); g.fillStyle = C.card[1]; g.beginPath(); g.arc(66, fy - 4, 4, 0, 7); g.fill();
      g.fillStyle = C.sub; g.font = `500 26px ${FONT}`; g.fillText('다음 정류장', 90, fy + 1); g.fillStyle = C.ink; g.font = `700 28px ${FONT}`; g.fillText(ROUTE.stops[ROUTE.here + 1], 230, fy + 1);
      g.fillStyle = C.etaBg; rrect(g, 372, fy - 25, 122, 50, 25); g.fill(); g.fillStyle = C.eta; g.font = `700 25px ${FONT}`; g.textAlign = 'center'; g.fillText(st.eta, 433, fy + 1); g.textAlign = 'left'; }
    g.fillStyle = C.dim; g.font = `500 17px ${FONT}`; g.textAlign = 'center'; g.fillText('시연용 예시 정보', W / 2, 1151); g.textAlign = 'left';
    }
    /* ③ 화면: 바탕 → 지나온 구간 → 정류장·카드 → 버스 표시 → 큰 글자와 진행 막대 */
    use(pScr[k].g, false); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base.c, 0, 0); g.setTransform(SS, 0, 0, SS, 0, 0);
    /* 노선: 위가 앞으로 갈 정류장. 버스가 지나온 구간은 진하게, 다음 정류장까지는 옅게 */
    g.lineWidth = 8; g.globalAlpha = 0.5; g.strokeStyle = C.line; g.beginPath(); g.moveTo(x, yBus); g.lineTo(x, yS[3]); g.stroke(); g.globalAlpha = 1;
    glow('rgba(42,168,255,0.9)', 12); g.beginPath(); g.moveTo(x, yS[0]); g.lineTo(x, yBus); g.stroke(); noGlow();
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(over.c, 0, 0); g.setTransform(SS, 0, 0, SS, 0, 0);
    /* 버스의 현재 위치: 노선 위를 움직이는 버스 표시. 위치가 갱신되는 순간 물결이 한 번 퍼진다 */
    { if (st.rip > 0 && st.rip < 1) { g.globalAlpha = (1 - st.rip) * 0.8; g.strokeStyle = C.acc2; g.lineWidth = 4; g.beginPath(); g.arc(x, yBus, 38 + 46 * st.rip, 0, 7); g.stroke(); g.globalAlpha = 1; }
      g.fillStyle = dark ? 'rgba(70,192,255,0.26)' : 'rgba(21,122,230,0.16)'; g.beginPath(); g.arc(x, yBus, 49, 0, 7); g.fill();
      if (dark) glow('rgba(70,192,255,1)', 26); else { g.shadowColor = 'rgba(20,60,120,0.3)'; g.shadowBlur = 10 * SS; g.shadowOffsetY = 3 * SS; }
      g.fillStyle = C.ring; g.beginPath(); g.arc(x, yBus, 36, 0, 7); g.fill(); noGlow();
      const mg = g.createLinearGradient(0, yBus - 28, 0, yBus + 28); mg.addColorStop(0, C.acc2); mg.addColorStop(1, C.acc); g.fillStyle = mg; g.beginPath(); g.arc(x, yBus, 28, 0, 7); g.fill();
      busIcon(g, x, yBus + 3, 0.8, '#ffffff', C.acc); }
    /* 도착 상태(가장 크게)와 이 정류장까지의 진행 */
    {
      const here = ROUTE.stops[ROUTE.here], A = { label: `${here} 도착까지`, big: '곧 도착', col: C.soon }, B = st.phase === 2 ? { label: `${here}에서`, big: '출발', col: C.soon } : { label: `${here}에`, big: '도착', col: C.arrive };
      for (const [v, a] of [[A, 1 - st.sw], [B, st.sw]]) { if (a < 0.01) continue; g.globalAlpha = a;
        g.fillStyle = C.sub; g.font = `500 26px ${FONT}`; g.fillText(v.label, 52, y + 140);
        g.fillStyle = v.col; g.font = `700 78px ${FONT}`; glow(v.col, 18); g.fillText(v.big, 48, y + 206); noGlow(); }
      g.globalAlpha = 1;
      const pc = st.sw > 0.5 ? B.col : A.col; g.fillStyle = pc; glow(pc, 10); rrect(g, 52, y + 260, Math.max(8, 250 * st.prog), 8, 4); g.fill(); noGlow(); }
    pScr[k].t.needsUpdate = true;
  }

  let bitKey = '', phoneKey = '', busImg = null; const drawn = ['', ''];
  const from = new THREE.Vector3(), to = new THREE.Vector3(), mid = new THREE.Vector3(), tmp = new THREE.Vector3(), qx = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0);
  /* 빛 한 번: t(0~1) 가 0→0.22 신호가 켜지고, 0.2→1 머리가 떠나 도착하고, 꼬리가 따라 들어가 사라진다 */
  /* 경로 위의 위치는 '화면에서의 길이'로 잰다: 멀리 있는 구간에서 느리고 카메라 가까이에서 갑자기 빨라지는 일이 없다 */
  const SM = 32, sp = [], sl = new Float32Array(SM + 1), pr = new THREE.Vector3(), pa = [0, 0, 0], pb = [0, 0, 0], e0 = new THREE.Vector3(), e1 = new THREE.Vector3();
  for (let i = 0; i <= SM; i++) sp.push(new THREE.Vector3());
  const at = (f, out) => { const x = clamp01(f) * sl[SM]; let i = 1; while (i < SM && sl[i] < x) i++; const k = sl[i] > sl[i - 1] ? (x - sl[i - 1]) / (sl[i] - sl[i - 1]) : 0; tmp.lerpVectors(sp[i - 1], sp[i], k); out[0] = tmp.x; out[1] = tmp.y; out[2] = tmp.z; return out; };
  /**
   * 전달 한 건을 그린다. from(노드)·to(기기의 수신 지점)는 이미 채워져 있다. 상태는 u 하나로 정해진다(시간에 따라 쌓이는 값이 없다).
   * @param u 이 전달 구간 안에서의 진행률 0~1  @param lift 경로 가운데를 들어 올리는 높이(m, 낮게)
   * @returns { hit(수신 직후의 짧은 반응 0~1), done(정보가 갱신되었는가) }
   */
  const runFx = (i, s, u, lift, edgeA, edgeB) => {
    const f = fx[i], on = !s.reduce && u > 0.002 && u < 0.998;
    f.u = u; f.on = on; f.done = s.reduce ? u > 0 : u >= PH.done;                              // 동작 줄이기: 움직임 없이 갱신된 정보만 보인다
    f.path.mesh.visible = f.edge.mesh.visible = on;
    const hit = on ? ease(ramp(0.57, 0.63, u)) * (1 - ease(ramp(0.66, 0.82, u))) : 0;
    if (on) {
      mid.lerpVectors(from, to, 0.5); mid.y += lift;
      let px = 0, py = 0;
      for (let k = 0; k <= SM; k++) { const v = k / SM, w = 1 - v; sp[k].set(w * w * from.x + 2 * w * v * mid.x + v * v * to.x, w * w * from.y + 2 * w * v * mid.y + v * v * to.y, w * w * from.z + 2 * w * v * mid.z + v * v * to.z);
        pr.copy(sp[k]).project(s.camera); const x = pr.x * RES.value.x * 0.5, y = pr.y * RES.value.y * 0.5; sl[k] = k ? sl[k - 1] + Math.hypot(x - px, y - py) : 0; px = x; py = y; }
      const out = 1 - ease(ramp(PH.clear[0], PH.clear[1], u));                                  // 바깥 경로의 정리
      const front = ramp(PH.path[0], PH.path[1], u) * 1.12;                                     // 경로가 드러나는 앞 가장자리(부드럽게)
      const c = -0.07 + 1.12 * ramp(PH.flow[0], PH.flow[1], u);                                 // 빛의 중심: 화면에서 고른 속도
      const flowOn = ease(ramp(PH.flow[0] - 0.01, PH.flow[0] + 0.05, u)) * (1 - ease(ramp(PH.flow[1] - 0.01, PH.flow[1] + 0.05, u))) * (0.93 + 0.07 * Math.sin(s.time * 2.4));
      const val = (v) => { const base = 0.2 * (1 - ease(ramp(front - 0.12, front, v))) * out; const d = v - c, g = Math.exp(-((d > 0 ? d / 0.045 : d / 0.17) ** 2)) * flowOn; return [base + 0.95 * g, g]; };
      for (let j = 0; j < NS; j++) { const u0 = j / NS, u1 = (j + 1) / NS, a = val(u0), b = val(u1); f.path.set(j, at(u0, pa), at(u1, pb), [a[0], a[1], 0, 0], [b[0], b[1], 0, 0], 0.04); }
      f.path.done();
      const spread = 0.25 + 0.75 * ease(ramp(0.57, 0.7, u));                                    // 수신 지점에서 테두리를 따라 양쪽으로 짧게 퍼진다
      for (let k = 0; k < 2; k++) { const e = k ? edgeB : edgeA; e0.copy(to); e1.lerpVectors(to, e, spread); f.edge.set(k, [e0.x, e0.y, e0.z], [e1.x, e1.y, e1.z], [hit, 0, 0, 0], [hit, 0, 0, 0], 0.03); }
      f.edge.done();
    }
    sig.set(i, [to.x, to.y, to.z], 0.24, [0.36, 0.82, 1.0], hit * 0.85, 0.24, 0.9);
    return { hit, done: f.done };
  };

  return {
    phone, bit, bitCenter, bitPort, BIT_AT, sharp,
    get fxState() { return fx.map((f) => ({ u: +f.u.toFixed(3), on: f.on, done: f.done })); },   // 확인용: 두 전달의 진행 상태
    get keys() { return [bitKey, phone.visible ? phoneKey : '']; },   // 확인용: 두 화면의 현재 상태(스마트폰이 없을 때는 빈 값)
    /** 화면 속 문구는 글꼴이 준비된 뒤 다시 그린다 */
    redraw() { bitKey = phoneKey = ''; drawn[0] = drawn[1] = ''; for (const l of [...pBase, ...pOver]) l.key = null; },
    /** 도착 카드에 넣을 버스 그림(이 페이지의 3D 버스를 찍은 캔버스). 없으면 간단한 그림을 쓴다 */
    setBusImage(img) { busImg = img; drawn[0] = drawn[1] = ''; for (const l of pOver) l.key = null; },
    /**
     * @param s { g(진행률), time, reduce(동작 줄이기), node(정보 노드의 위치, 세계 좌표), nodeR(노드 반지름 m), dist, px,
     *            camera, slot: { nx, ny(화면 속 자리 -1~1), size(화면 높이에서 차지하는 비율), side(빛이 닿는 테두리: -1 왼쪽, 0 위쪽) } }
     */
    update(s) {
      const g = s.g;
      /* 스마트폰: 화면 아래에서 올라와 자리를 잡고, 버스가 떠날 때 내려간다. 카메라가 움직여도 화면 속 자리는 그대로다 */
      const pin = ease(ramp(TL.phoneIn[0], TL.phoneIn[1], g)) * (1 - ease(ramp(TL.phoneOut[0], TL.phoneOut[1], g)));
      phone.visible = pin > 0.002;
      if (phone.visible) {
        const cam = s.camera, e = cam.matrixWorld.elements, halfH = Math.tan((cam.fov * Math.PI) / 360) * PHONE_D, halfW = halfH * cam.aspect;
        const scale = (s.slot.size * 2 * halfH) / 0.156, drop = (1 - pin) * (1.3 + s.slot.size + s.slot.ny) * halfH;
        phone.position.copy(cam.position)
          .addScaledVector(tmp.set(e[8], e[9], e[10]), -PHONE_D)                                  // 앞
          .addScaledVector(tmp.set(e[0], e[1], e[2]), s.slot.nx * halfW)                          // 오른쪽
          .addScaledVector(tmp.set(e[4], e[5], e[6]), s.slot.ny * halfH - drop);                  // 위
        phone.quaternion.copy(cam.quaternion).multiply(qx.setFromAxisAngle(xAxis, (1 - pin) * 0.45));   // 자리를 잡으면 정면을 본다
        phone.scale.setScalar(scale); phone.updateMatrixWorld(true);
        const stg = bisStage(g, s.reduce);
        pScrA.visible = stg.wipe < 0.999; pScrB.visible = stg.wipe > 0.001; wipeU.uWipe.value = stg.wipe; wipeU.uDir.value = s.slot.side ? 0 : 1;
        pHalo.material.opacity = pin * 0.8;
      }

      const [u0, u1] = transferU(g);
      /* ① 정보 노드 → BIT 몸체 옆면(태양광 패널이 아니다). 수신 뒤에는 몸체 옆 테두리를 따라 위아래로 얇은 빛이 퍼진다 */
      const startAt = (dst) => { from.copy(s.node); tmp.subVectors(dst, from).normalize(); from.addScaledVector(tmp, (s.nodeR || 0) * 1.25); };   // 빛은 노드의 가장자리에서 떠난다(노드는 그 자리에 남는다)
      to.copy(bitPort); startAt(to);
      const fb = runFx(0, s, u0, 0.22, bitEdge[0], bitEdge[1]);
      /* ② 같은 노드 → 스마트폰 테두리(BIT 에서 오는 선이 아니다). 바깥의 빛은 테두리에서 끝나고(화면 위를 지나지 않는다), 그 다음은 화면 안에서 이어진다 */
      const side = s.slot.side !== 0, sx = s.slot.side * 0.0405;                                 // 빛이 닿는 테두리: 가로 화면은 버스가 있는 쪽(오른쪽), 세로 화면은 위쪽
      if (side) to.set(sx, 0.03, -0.002); else to.set(-0.012, 0.0815, -0.002);
      to.applyMatrix4(phone.matrixWorld);
      if (side) { tmp.set(sx, 0.066, -0.002).applyMatrix4(phone.matrixWorld); e0.set(sx, -0.012, -0.002).applyMatrix4(phone.matrixWorld); }
      else { tmp.set(-0.031, 0.0815, -0.002).applyMatrix4(phone.matrixWorld); e0.set(0.014, 0.0815, -0.002).applyMatrix4(phone.matrixWorld); }
      pEdge[0].copy(tmp); pEdge[1].copy(e0); startAt(to);
      const fp = runFx(1, s, phone.visible ? u1 : 0, 0.12, pEdge[0], pEdge[1]);
      sig.done();

      /* BIT 화면: 빛이 닿으면 해당 노선의 줄만 반응하고(화면 전체가 번쩍이지 않는다) 도착정보가 바뀐다 */
      const status = g >= TL.depart + 0.02 ? '14분 후' : fb.done ? '도착' : g < 1.1 ? '3분 후' : g < 1.24 ? '2분 후' : '곧 도착';
      const on = fb.done && g < TL.depart + 0.02, hitQ = Math.round(Math.max(fb.hit, s.reduce ? 0 : ease(ramp(0.6, 0.64, u0)) * (1 - ramp(0.64, 0.8, u0))) * 8) / 8;
      const key = `${status}|${on ? 1 : 0}|${hitQ}`;
      if (key !== bitKey) { bitKey = key; drawBit({ status, on, hit: hitQ }); }

      /* 스마트폰 화면. 아래 장(밝은 화면): 직전에 받은 정보('곧 도착', 버스 표시는 정류장 바로 앞)와 빛이 닿은 테두리의 반응.
         위 장(어두운 화면, 쓸려 들어온다): 버스 표시가 정류장으로 옮겨 가고 진행 막대가 차며 '도착' → 버스가 떠나면 '출발'(위치는 실제 이동 거리만큼) */
      if (phone.visible) {
        const q = (v, n = 24) => Math.round(v * n) / n, z = s.reduce ? (u1 > 0 ? 1 : 0) : u1, gl = ease(ramp(0.7, 0.86, z)), gone = g >= TL.depart + 0.005, edge = s.slot.side;
        const stA = { here: '곧 도착', hit: Math.round(fp.hit * 8) / 8, edge, busT: 1.7, prog: 0.72, sw: 0, rip: 0, phase: 1, eta: '약 8분 후' };
        const stB = { here: gone ? '출발' : z >= 0.83 ? '도착' : '곧 도착', hit: 0, edge, busT: q(1.7 + 0.3 * gl + clamp01((s.dist - STOP.dist) / 160), 80), prog: q(0.72 + 0.28 * gl, 50),
          sw: gone ? 1 : q(ramp(0.8, 0.86, z), 6), rip: q(ramp(0.74, 0.94, z), 12), phase: gone ? 2 : 1, eta: '약 8분 후' };
        phoneKey = JSON.stringify(stB);
        const kA = JSON.stringify(stA); if (pScrA.visible && drawn[0] !== kA) { drawn[0] = kA; drawPhone(0, stA); }
        if (pScrB.visible && drawn[1] !== phoneKey) { drawn[1] = phoneKey; drawPhone(1, stB); }
      }
    },
  };
}
