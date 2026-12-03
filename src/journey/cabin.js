/**
 * 버스 실내와 차량 내 단말기(OBE).
 *
 * 실내(좌석·손잡이·운전석·내장재)는 모델 파일 `bus-cabin.glb` 를 불러와 쓴다(2026-12-02).
 *   - 만든 방법: `tools/make_cabin.py`(Blender 스크립트). 따뜻한 천장등 아래의 밝기와 그늘을 미리 계산해 질감에 구웠다.
 *   - 그래서 페이지에서는 조명 계산 없이 그 질감을 '스스로 빛나는 색'으로 그린다. 실내등의 밝기(setLight)만 곱한다.
 *   - 모델을 불러오지 못하면 아래의 '코드로 만든 실내'(상자와 원통)가 그대로 보인다.
 * 단말기(OBE)와 그 화면, 노면에 번지는 빛은 여기서 코드로 만든다(화면이 진행에 따라 바뀌어야 하므로).
 *
 * 차체(bus.js)의 유리가 실제로 비치므로 밖에서도 불 켜진 실내가 보이고, OBE 장면에서는 카메라가 이 안으로 들어온다.
 * 좌표는 차체 기준(앞 +x, 위 +y, 문 쪽 +z). 치수는 저상 시내버스의 일반적인 비례를 따른 값이며 특정 차종의 실측값이 아니다.
 * 단말기 화면은 시연용 예시 화면이다.
 */
import { installGLTFLoader } from './vendor/gltf-loader.r128.js';

const CABIN_URL = new URL('./bus-cabin.glb', import.meta.url).href;
const CABIN_BYTES = 1.58e6;                                // bus-cabin.glb 의 크기(어림). 로딩 화면의 진행률을 셀 때, 서버가 전체 크기를 알려 주지 않으면 쓴다
const FONT = '"Freesentation", "Pretendard Variable", Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
/** 단말기의 자리(차체 기준): 핸들 오른쪽 봉에 달려 운전자를 본다 */
export const OBE = { x: 4.02, y: 1.5, z: -0.04, nx: -0.94, ny: 0.12, nz: -0.3 };

export function buildCabin(THREE, group, inject, { YB }) {
  const root = new THREE.Group(); group.add(root);
  const fallback = new THREE.Group(); root.add(fallback);                           // 코드로 만든 실내: 모델을 불러오면 숨긴다
  const baked = [];                                                                // 모델의 재질(구운 질감)
  const lit = [];                                                                  // 실내등에 따라 밝기가 바뀌는 재질
  /* 실내의 재질은 대부분 스스로 내는 빛(실내등에 비친 색)으로 보인다. 장면의 바깥 조명은 벽을 지나 들어오므로 조금만 받게 한다 */
  const mat = (hex, emissiveK = 0.5, rough = 0.7, metal = 0) => { const base = new THREE.Color(hex).convertSRGBToLinear(), m = inject(new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.3), emissive: base, emissiveIntensity: emissiveK, roughness: rough, metalness: metal, envMapIntensity: 0.2 })); m.userData.e = emissiveK; lit.push(m); return m; };
  const M = {
    floor: mat(0x23262d, 0.9, 0.9), seat: mat(0x2459d6, 0.95, 0.8), seatDark: mat(0x1b2a4c, 0.9, 0.85), pole: mat(0xf0b92a, 0.95, 0.35, 0.4),
    dash: mat(0x1c2029, 0.9, 0.7), panel: mat(0x3a404b, 0.9, 0.8), steel: mat(0x7c8594, 0.5, 0.45, 0.5), device: mat(0x0d1016, 0.9, 0.8, 0),
  };
  const strip = new THREE.MeshBasicMaterial({ color: 0xffffff });                  // 천장등(스스로 빛난다)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  /** 같은 모양을 여러 개: [x, y, z, sx, sy, sz, rz = 0, ry = 0] */
  const many = (geo, material, list, keep = false) => { const im = new THREE.InstancedMesh(geo, material, list.length); list.forEach(([x, y, z, sx, sy, sz, rz = 0, ry = 0], i) => { m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry, rz)), s.set(sx, sy, sz)); im.setMatrixAt(i, m4); }); im.frustumCulled = false; (keep ? root : fallback).add(im); return im; };
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
  const FL = YB + 0.05;                                                            // 바닥 높이

  /* 바닥, 바퀴집 덮개, 뒤쪽 단 */
  many(box, M.floor, [[-0.1, FL - 0.02, 0, 9.9, 0.04, 2.34], [-3.9, FL + 0.13, 0, 2.3, 0.26, 2.34]]);
  many(box, M.panel, [[2.8, 1.19, 0.84, 1.5, 0.06, 0.68], [2.8, 1.19, -0.84, 1.5, 0.06, 0.68], [-2.6, 1.19, 0.84, 1.6, 0.06, 0.68], [-2.6, 1.19, -0.84, 1.6, 0.06, 0.68]]);   // 바퀴집 위의 덮개(통 자체는 차체 쪽의 어두운 통이 보인다)

  /* 좌석: [x, 바닥에서의 높이, z, 보는 방향(0 = 앞)] */
  const seats = [];
  for (const x of [1.72, 0.9, 0.08, -0.74]) seats.push([x, 0, -0.86]);            // 운전석 쪽 창가(앞바퀴 뒤)
  for (const x of [1.72, 0.9]) seats.push([x, 0, 0.86]);                           // 문 쪽: 앞문과 중간문 사이
  for (const x of [2.72]) { seats.push([x, 0.56, -0.86]); seats.push([x, 0.56, 0.86]); }   // 앞바퀴집 위
  for (const x of [-1.62]) seats.push([x, 0.02, -0.86]);
  for (const x of [-2.5]) { seats.push([x, 0.56, -0.86]); seats.push([x, 0.56, 0.86]); } // 뒷바퀴집 위
  for (const x of [-3.4, -4.2]) for (const z of [-0.86, -0.4, 0.4, 0.86]) seats.push([x, 0.26, z]);
  for (const z of [-0.9, -0.45, 0, 0.45, 0.9]) seats.push([-4.92, 0.26, z]);       // 맨 뒤 긴 의자
  many(box, M.seat, seats.map(([x, h, z]) => [x, FL + h + 0.44, z, 0.42, 0.1, 0.4]));
  many(box, M.seat, seats.map(([x, h, z]) => [x - 0.2, FL + h + 0.74, z, 0.08, 0.56, 0.4, 0.14]));
  many(box, M.seatDark, seats.map(([x, h, z]) => [x - 0.03, FL + h + 0.2, z, 0.3, 0.4, 0.3]));
  many(box, M.pole, seats.filter(([, , z]) => Math.abs(z) > 0.8).map(([x, h, z]) => [x - 0.25, FL + h + 1.02, z, 0.045, 0.035, 0.3]));   // 등받이 위 손잡이

  /* 손잡이 기둥(바닥~천장)과 천장을 따라가는 봉 */
  const poles = [];
  for (const x of [2.1, 0.48, -1.2, -2.05, -3.0]) for (const z of [-0.55, 0.55]) poles.push([x, FL, z, 2.62]);
  for (const x of [3.5, 0.42, -1.12]) poles.push([x, FL, 1.02, 2.5]);              // 문 옆
  many(cyl, M.pole, poles.map(([x, y, z, h]) => [x, y + h / 2, z, 0.017, h, 0.017]));
  many(cyl, M.pole, [[-0.7, 2.62, -0.55, 0.015, 8.3, 0.015, Math.PI / 2], [-0.7, 2.62, 0.55, 0.015, 8.3, 0.015, Math.PI / 2]]);
  /* 손잡이(고리) */
  const straps = []; for (let x = -4.4; x <= 3.0; x += 0.46) for (const z of [-0.55, 0.55]) straps.push([x, 2.45, z, 0.012, 0.3, 0.012]);
  many(box, M.panel, straps);
  /* 천장등: 좌우 두 줄 */
  many(box, strip, [[-0.7, 2.93, -0.42, 8.4, 0.02, 0.13], [-0.7, 2.93, 0.42, 8.4, 0.02, 0.13], [4.1, 2.9, -0.3, 0.5, 0.02, 0.2]]);

  /* 운전석: 단, 좌석, 뒤 칸막이, 계기판, 핸들 */
  many(box, M.floor, [[3.55, FL + 0.1, -0.6, 1.9, 0.2, 1.2]]);
  many(box, M.seatDark, [[3.36, FL + 0.66, -0.62, 0.5, 0.12, 0.5], [3.1, FL + 1.06, -0.62, 0.1, 0.74, 0.48, 0.12], [3.06, FL + 1.5, -0.62, 0.09, 0.2, 0.26, 0.12], [3.38, FL + 0.38, -0.62, 0.18, 0.44, 0.18]]);
  many(box, M.panel, [[2.74, FL + 0.75, -0.66, 0.05, 1.5, 1.06], [2.74, FL + 0.6, -0.1, 0.05, 1.2, 0.06]]);
  many(box, M.dash, [[4.72, FL + 0.45, -0.42, 0.62, 0.9, 1.6], [4.52, FL + 0.93, -0.62, 0.3, 0.16, 0.62, -0.5], [4.86, FL + 0.5, 0.62, 0.34, 1.0, 0.5]]);
  const col = new THREE.Mesh(cyl, M.dash); col.scale.set(0.035, 0.42, 0.035); col.position.set(4.34, 1.2, -0.62); col.rotation.z = 1.0; fallback.add(col);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 10, 40), M.dash); wheel.position.set(4.16, 1.31, -0.62); wheel.rotation.set(0, Math.PI / 2, 0); wheel.rotateX(-0.57); fallback.add(wheel);
  for (const a of [0.5, 2.6, 4.7]) { const sp = new THREE.Mesh(box, M.dash); sp.scale.set(0.2, 0.022, 0.03); sp.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0); sp.rotation.z = a; wheel.add(sp); }

  /* ── 차량 내 단말기(OBE): 핸들 오른쪽 봉, 받침, 화면 ── */
  many(cyl, M.steel, [[OBE.x + 0.07, FL + 1.28, OBE.z + 0.03, 0.019, 2.56, 0.019]], true);
  const dev = new THREE.Group(); dev.position.set(OBE.x, OBE.y, OBE.z);
  dev.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(OBE.nx, OBE.ny, OBE.nz).normalize());
  { const yAx = new THREE.Vector3(0, 1, 0).applyQuaternion(dev.quaternion), up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(OBE.nx, OBE.ny, OBE.nz).normalize();
    const want = up.clone().addScaledVector(nrm, -up.dot(nrm)).normalize(), ang = Math.atan2(yAx.clone().cross(want).dot(nrm), yAx.dot(want)); dev.rotateZ(ang); }   // 화면의 위쪽이 실제 위를 향하게 바로 세운다
  root.add(dev);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.232, 0.028), M.device); shell.position.z = -0.016; dev.add(shell);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.1), M.device); arm.position.set(0, 0, -0.07); dev.add(arm);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 640; const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.206), new THREE.MeshBasicMaterial({ map: tex })); screen.position.z = 0.0005; dev.add(screen);
  const screenAt = new THREE.Vector3(), BAKED_GAIN = 1.25; let model = false;

  /* 실내의 빛이 밖으로 새어 노면에 번지는 자리: 창마다 따뜻한 빛이 노면에 길게 비친다(젖은 노면의 반사처럼).
     그림의 가로 = 차체의 길이(x), 세로 = 좌우(z). 위쪽이 운전석 쪽(-z), 아래쪽이 문 쪽(+z) */
  const gc = document.createElement('canvas'); gc.width = 512; gc.height = 320; const gg = gc.getContext('2d');
  const PW = 12.6, PD = 8.4, gx = (x) => ((x + 0.2 + PW / 2) / PW) * 512, gz = (z) => ((z + PD / 2) / PD) * 320;
  const patch = (x0, x1, side, k) => { const za = side * 1.32, zb = side * 3.9, gr = gg.createLinearGradient(0, gz(za), 0, gz(zb));
    gr.addColorStop(0, `rgba(255,214,150,${0.5 * k})`); gr.addColorStop(0.35, `rgba(255,196,120,${0.2 * k})`); gr.addColorStop(1, 'rgba(255,190,110,0)'); gg.fillStyle = gr; gg.fillRect(gx(x0), Math.min(gz(za), gz(zb)), gx(x1) - gx(x0), Math.abs(gz(zb) - gz(za))); };
  gg.filter = 'blur(5px)';
  for (const [a, b] of [[2.18, 3.64], [0.64, 2.1], [-0.9, 0.56], [-2.44, -0.98], [-3.98, -2.52], [-5.0, -4.06], [3.72, 4.84]]) patch(a, b, -1, 1);
  for (const [a, b] of [[0.42, 1.9], [1.98, 3.5], [-2.6, -1.12], [-4.15, -2.68], [-5.0, -4.23]]) patch(a, b, 1, 1);
  for (const [a, b] of [[3.6, 4.84], [-1.04, 0.34]]) patch(a + 0.08, b - 0.08, 1, 1.25);                                  // 문: 유리가 바닥까지 내려와 더 밝다
  gg.filter = 'none';
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(PW, PD), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
  spill.rotation.x = -Math.PI / 2; spill.position.set(-0.2, 0.034, 0); spill.renderOrder = 3; root.add(spill);

  /* ── 단말기 화면(시연용 예시 화면). mode: 'input'(노선번호 입력) → 'run'(운행 화면) ── */
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  let key = '', now = { mode: 'input', typed: '', no: '01', dest: 'LIVEBUS행', sign: 'LIVEBUS', stops: ['시청 앞', '중앙시장', '라이브 정류장', '도서관', '터미널'], next: 1, seg: 0, state: '운행 중' };
  const draw = () => {
    const st = now, W = 1024, H = 640;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#071226'); bg.addColorStop(1, '#030812'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#0d2147'; g.fillRect(0, 0, W, 76); g.fillStyle = '#9fc3f2'; g.font = `600 30px ${FONT}`; g.fillText('차량 내 단말기', 36, 40);
    g.textAlign = 'right'; g.fillStyle = '#5f7fae'; g.font = `500 24px ${FONT}`; g.fillText('시연용 예시 화면', W - 36, 40); g.textAlign = 'left';
    if (st.mode === 'input') {
      g.fillStyle = '#eaf4ff'; g.font = `700 40px ${FONT}`; g.fillText('운행할 노선번호를 입력하세요', 48, 138);
      g.fillStyle = '#0b1a36'; rr(48, 186, 470, 120, 20); g.fill(); g.strokeStyle = '#46cfff'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#ffffff'; g.font = `700 82px ${FONT}`; g.fillText(st.typed, 84, 250);
      if (st.typed.length < 2) { g.fillStyle = '#46cfff'; g.fillRect(90 + g.measureText(st.typed).width, 212, 5, 72); }
      g.fillStyle = '#8fb4e6'; g.font = `500 28px ${FONT}`; g.fillText('입력하면 행선지 표시와 정류장 안내가', 48, 356); g.fillText('이 노선에 맞게 준비됩니다.', 48, 396);
      const ok = st.typed.length >= 2; g.fillStyle = ok ? '#1f9bd8' : '#17305c'; rr(48, 470, 470, 104, 20); g.fill();
      g.fillStyle = ok ? '#ffffff' : '#6f8fbd'; g.font = `700 40px ${FONT}`; g.textAlign = 'center'; g.fillText('운행 시작', 283, 524);
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '←'];
      keys.forEach((k, i) => { if (!k) return; const x = 584 + (i % 3) * 136, y = 112 + Math.floor(i / 3) * 122; const on = st.typed.endsWith(k) && k === st.typed.slice(-1);
        g.fillStyle = on ? '#1f9bd8' : '#0e2044'; rr(x, y, 118, 104, 18); g.fill(); g.fillStyle = '#eaf4ff'; g.font = `700 46px ${FONT}`; g.fillText(k, x + 59, y + 54); });
      g.textAlign = 'left';
    } else {
      g.fillStyle = '#1f9bd8'; rr(40, 104, 150, 92, 18); g.fill(); g.fillStyle = '#fff'; g.font = `700 64px ${FONT}`; g.textAlign = 'center'; g.fillText(st.no, 115, 153);
      g.textAlign = 'left'; g.fillStyle = '#eaf4ff'; g.font = `700 44px ${FONT}`; g.fillText(st.dest, 214, 132); g.fillStyle = '#8fb4e6'; g.font = `500 26px ${FONT}`; g.fillText(`행선지 표시  ${st.sign.replace('↔', '–')}`, 214, 178);
      const sc = st.state === '도착' ? '#4fe3a4' : st.state === '곧 도착 예정' ? '#ffd166' : '#46cfff';
      g.fillStyle = 'rgba(70,207,255,0.12)'; rr(W - 250, 112, 210, 72, 36); g.fill(); g.fillStyle = sc; g.beginPath(); g.arc(W - 216, 148, 9, 0, 7); g.fill(); g.font = `700 30px ${FONT}`; g.fillText(st.state, W - 196, 149);
      g.fillStyle = '#0b1a36'; rr(40, 224, W - 80, 176, 24); g.fill();
      g.fillStyle = '#8fb4e6'; g.font = `600 28px ${FONT}`; g.fillText(st.state === '도착' ? '이번 정류장' : '다음 정류장', 76, 268);
      g.fillStyle = '#ffffff'; g.font = `700 76px ${FONT}`; g.fillText(st.stops[st.next], 74, 340);
      g.textAlign = 'right'; g.fillStyle = '#8fb4e6'; g.font = `500 26px ${FONT}`; g.fillText('정류장 안내방송', W - 76, 268); g.fillStyle = sc; g.font = `700 34px ${FONT}`; g.fillText(st.state === '운행 중' ? '대기' : '안내 중', W - 76, 330); g.textAlign = 'left';
      /* 노선 띠: 지나온 구간과 현재 위치 */
      const x0 = 96, x1 = W - 96, y = 500, n = st.stops.length, xAt = (t) => x0 + ((x1 - x0) * t) / (n - 1), pos = Math.max(0, st.next - 1 + st.seg);
      g.lineCap = 'round'; g.strokeStyle = '#1b2c4d'; g.lineWidth = 12; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      g.strokeStyle = '#1f9bd8'; g.beginPath(); g.moveTo(x0, y); g.lineTo(xAt(pos), y); g.stroke();
      st.stops.forEach((name, i) => { const x = xAt(i), sel = i === st.next; g.fillStyle = '#04070f'; g.beginPath(); g.arc(x, y, sel ? 15 : 11, 0, 7); g.fill(); g.strokeStyle = sel ? sc : i < pos ? '#8fb4e6' : '#4b5f85'; g.lineWidth = sel ? 7 : 5; g.stroke();
        g.textAlign = 'center'; g.fillStyle = sel ? '#ffffff' : '#8fa5c8'; g.font = `${sel ? 700 : 500} ${sel ? 28 : 24}px ${FONT}`; g.fillText(name, x, y + 50); });
      const bx = xAt(pos); g.fillStyle = '#46cfff'; rr(bx - 34, y - 62, 68, 38, 10); g.fill(); g.fillStyle = '#03101f'; g.font = `700 24px ${FONT}`; g.fillText(st.no, bx, y - 42);
      g.beginPath(); g.moveTo(bx - 8, y - 24); g.lineTo(bx + 8, y - 24); g.lineTo(bx, y - 14); g.closePath(); g.fillStyle = '#46cfff'; g.fill(); g.textAlign = 'left';
    }
    tex.needsUpdate = true;
  };
  draw();

  return {
    root, screen, OBE, get state() { return now; },
    /** 단말기 화면 한가운데의 세계 좌표 */
    screenWorld() { return screen.getWorldPosition(screenAt); },
    redraw() { key = ''; draw(); },
    /** 화면의 내용을 바꾼다(값이 달라졌을 때만 다시 그린다) */
    setScreen(st) { const k = JSON.stringify(st); if (k === key) return; key = k; now = { ...now, ...st }; draw(); },
    /** 실내등의 밝기 0~1 */
    setLight(k) { for (const m of lit) m.emissiveIntensity = m.userData.e * (0.25 + 0.75 * k); for (const m of baked) m.color.setScalar(BAKED_GAIN * (0.2 + 0.8 * k)); strip.color.setRGB(1.0 * k, 0.97 * k, 0.9 * k); spill.material.opacity = 0.62 * k; },
    /**
     * 실내 모델(GLB)을 불러온다. 성공하면 코드로 만든 실내를 숨기고 모델을 쓴다. 실패하면 그대로 둔다(화면은 계속 동작한다).
     * @returns Promise<boolean> 모델을 쓰게 되었는가
     */
    loadModel(onProgress) {                                                               // onProgress(0~1): 받은 정도. 압축해 보내는 서버는 전체 크기를 알려 주지 않으므로 그때는 CABIN_BYTES 로 어림한다
      return new Promise((resolve) => {
        try {
          const Loader = installGLTFLoader(THREE);
          new Loader().load(CABIN_URL, (gltf) => {
            gltf.scene.traverse((o) => { if (!o.isMesh) return; const map = o.material.map; if (map) { map.anisotropy = 8; }
              const m = inject(new THREE.MeshBasicMaterial({ map })); m.color.setScalar(BAKED_GAIN); baked.push(m); o.material = m; o.frustumCulled = false; });   // 조명 계산 없이 구운 색 그대로(모델에는 법선이 없다)
            root.add(gltf.scene); fallback.visible = false; model = true; resolve(true);
          }, (e) => { if (onProgress && e && e.loaded) onProgress(Math.min(1, e.loaded / (e.lengthComputable && e.total ? e.total : CABIN_BYTES))); }, (err) => { console.warn('버스 실내 모델을 불러오지 못해 코드로 만든 실내를 씁니다.', err); resolve(false); });
        } catch (err) { console.warn('버스 실내 모델을 불러오지 못해 코드로 만든 실내를 씁니다.', err); resolve(false); }
      });
    },
    get hasModel() { return model; },
  };
}
