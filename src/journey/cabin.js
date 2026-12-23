/**
 * 버스 실내.
 *
 * 실내(좌석·손잡이·운전석·내장재)는 모델 파일 `bus-cabin.glb` 를 불러와 쓴다(2026-12-02).
 *   - 만든 방법: `tools/make_cabin.py`(Blender 스크립트). 따뜻한 천장등 아래의 밝기와 그늘을 미리 계산해 질감에 구웠다.
 *   - 그래서 페이지에서는 조명 계산 없이 그 질감을 '스스로 빛나는 색'으로 그린다. 실내등의 밝기(setLight)만 곱한다.
 *   - 모델을 불러오지 못하면 아래의 '코드로 만든 실내'(상자와 원통)가 그대로 보인다.
 * 노면에 번지는 실내의 빛은 여기서 코드로 만든다.
 *
 * 차체(bus.js)의 유리가 실제로 비치므로 밖에서도 불 켜진 실내가 보인다.
 * 좌표는 차체 기준(앞 +x, 위 +y, 문 쪽 +z). 치수는 저상 시내버스의 일반적인 비례를 따른 값이며 특정 차종의 실측값이 아니다.
 * 차량 내 단말기(OBE)와 그 화면은 2026-12-15 에 뺐다(OBE 장면을 없앴다).
 */
import { installGLTFLoader } from './vendor/gltf-loader.r128.js';
import { MeshoptDecoder } from './vendor/meshopt-decoder.js';

const CABIN_URL = new URL('./bus-cabin.glb', import.meta.url).href;
const CABIN_BYTES = 0.69e6;                                // bus-cabin.glb 의 크기(어림). 로딩 화면의 진행률을 셀 때, 서버가 전체 크기를 알려 주지 않으면 쓴다

export function buildCabin(THREE, group, inject, { YB, wells }) {
  const root = new THREE.Group(); group.add(root);
  const fallback = new THREE.Group(); root.add(fallback);                           // 코드로 만든 실내: 모델을 불러오면 숨긴다
  const baked = [];                                                                // 모델의 재질(구운 질감)
  const lit = [];                                                                  // 실내등에 따라 밝기가 바뀌는 재질
  /* 실내의 재질은 대부분 스스로 내는 빛(실내등에 비친 색)으로 보인다. 장면의 바깥 조명은 벽을 지나 들어오므로 조금만 받게 한다 */
  /* 바퀴집 통 안으로 들어간 실내 면은 그리지 않는다. 실내의 바닥과 단은 차체 폭만큼 넓어서 바퀴집을 가로지르는데, 그대로 두면 밖에서 볼 때
     바닥의 옆 끝이 휠 앞을 지나는 가는 가로선으로 보인다(2026-12-15 수정). 실내에서는 이 자리가 어두운 통에 가려 있어서 달라지는 것이 없다.
     wells: { axles: 차축의 x, y: 차축의 높이, r: 통의 반지름, z: 통이 시작하는 |z| } (차체 기준 좌표) */
  /* 모델 파일은 용량을 줄이려고 정점 좌표를 정수로 줄여 담았고(KHR_mesh_quantization), 제자리로 돌리는 변환은 노드에 들어 있다.
     이 실내의 shader 는 정점 좌표를 차체 기준 좌표로 쓴다(바퀴집 자르기, 실내등이 켜지는 자리). 그래서 불러온 뒤 변환을 정점에 풀어 넣어
     차체 기준 좌표의 실수 값으로 되돌린다. 줄이지 않은 모델을 넣어도 그대로 동작한다(변환이 없으면 값이 그대로다) */
  const unpack = (geo, matrix) => {
    const pos = geo.attributes.position, arr = pos.array || pos.data.array, out = new Float32Array(pos.count * 3), v = new THREE.Vector3();
    const k = pos.normalized ? (arr instanceof Int16Array ? 1 / 32767 : arr instanceof Uint16Array ? 1 / 65535 : arr instanceof Int8Array ? 1 / 127 : arr instanceof Uint8Array ? 1 / 255 : 1) : 1;
    for (let i = 0; i < pos.count; i++) { v.set(pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k).applyMatrix4(matrix); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
    return geo;
  };
  const wakeU = { value: new THREE.Vector2(-99, 1) };                                // 실내등이 들어온 자리: x 보다 앞쪽은 켜졌고 뒤쪽은 y 만큼만 밝다(오프닝에서 앞에서 뒤로 켜진다)
  const clipWells = (m) => {
    if (!wells) return m;
    const prev = m.onBeforeCompile, g3 = (n) => n.toFixed(4), [xa, xb] = wells.axles;
    m.userData.wake = true;
    m.onBeforeCompile = (sh, renderer) => {
      if (prev) prev(sh, renderer);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 cp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncp = instanceMatrix * cp;\n#endif\nvCp = cp.xyz; }');
      sh.uniforms.uWake = wakeU;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCp;\nuniform vec2 uWake;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= mix(uWake.y, 1.0, smoothstep(-0.55, 0.55, vCp.x - uWake.x));')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (abs(vCp.z) > ${g3(wells.z)} && min(length(vCp.xy - vec2(${g3(xa)}, ${g3(wells.y)})), length(vCp.xy - vec2(${g3(xb)}, ${g3(wells.y)}))) < ${g3(wells.r)}) discard;`);
    };
    m.customProgramCacheKey = () => 'cabin-wells';                                // 같은 종류의 다른 재질과 셰이더를 함께 쓰지 않게 한다
    return m;
  };
  const mat = (hex, emissiveK = 0.5, rough = 0.7, metal = 0) => { const base = new THREE.Color(hex).convertSRGBToLinear(), m = inject(new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.3), emissive: base, emissiveIntensity: emissiveK, roughness: rough, metalness: metal, envMapIntensity: 0.2 })); m.userData.e = emissiveK; lit.push(m); return m; };
  const M = {
    floor: clipWells(mat(0x23262d, 0.9, 0.9)), seat: mat(0x2459d6, 0.95, 0.8), seatDark: mat(0x1b2a4c, 0.9, 0.85), pole: mat(0xf0b92a, 0.95, 0.35, 0.4),
    dash: mat(0x1c2029, 0.9, 0.7), panel: mat(0x3a404b, 0.9, 0.8),
  };
  const strip = new THREE.MeshBasicMaterial({ color: 0xffffff });                  // 천장등(스스로 빛난다)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  /** 같은 모양을 여러 개: [x, y, z, sx, sy, sz, rz = 0, ry = 0] */
  const many = (geo, material, list) => { const im = new THREE.InstancedMesh(geo, material, list.length); list.forEach(([x, y, z, sx, sy, sz, rz = 0, ry = 0], i) => { m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, ry, rz)), s.set(sx, sy, sz)); im.setMatrixAt(i, m4); }); im.frustumCulled = false; fallback.add(im); return im; };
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

  const BAKED_GAIN = 1.25; let model = false;

  /* 실내의 빛이 밖으로 새어 노면에 번지는 자리: 창마다 따뜻한 빛이 노면에 길게 비친다(젖은 노면의 반사처럼).
     그림의 가로 = 차체의 길이(x), 세로 = 좌우(z). 위쪽이 운전석 쪽(-z), 아래쪽이 문 쪽(+z) */
  const gc = document.createElement('canvas'); gc.width = 512; gc.height = 320; const gg = gc.getContext('2d');
  const PW = 12.6, PD = 8.4, gx = (x) => ((x + 0.2 + PW / 2) / PW) * 512, gz = (z) => ((z + PD / 2) / PD) * 320;
  /* 두 겹으로 그린다. 넓게 번진 빛: 아주 작은 그림에 그려서 늘린다. 창 사이의 기둥은 묻혀서 차체를 따라 하나로 이어진 빛이 된다.
     차체 가까이의 창 모양: 조금 더 또렷하게, 짧게. 기둥 자리는 어둡게 남는다.
     부드럽게 하는 것은 작은 그림에 그려서 늘리는 방법으로 한다(canvas 의 filter 는 사파리에서 듣지 않아 네모난 띠가 그대로 보였다, 2026-12-15) */
  const WIN = { '-1': [[2.18, 3.64, 1], [0.64, 2.1, 1], [-0.9, 0.56, 1], [-2.44, -0.98, 1], [-3.98, -2.52, 1], [-5.0, -4.06, 1], [3.72, 4.84, 1]],
    '1': [[0.42, 1.9, 1], [1.98, 3.5, 1], [-2.6, -1.12, 1], [-4.15, -2.68, 1], [-5.0, -4.23, 1], [3.68, 4.76, 1.25], [-0.96, 0.26, 1.25]] };   // 끝의 둘은 문: 유리가 바닥까지 내려와 더 밝다
  const paint = (w, h, reach) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.scale(w / 512, h / 320); g.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) for (const [x0, x1, k] of WIN[side]) { const za = side * 1.3, zb = side * reach, gr = g.createLinearGradient(0, gz(za), 0, gz(zb));
      gr.addColorStop(0, `rgba(255,214,150,${0.5 * k})`); gr.addColorStop(0.18, `rgba(255,204,134,${0.27 * k})`); gr.addColorStop(0.5, `rgba(255,194,118,${0.08 * k})`); gr.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(gx(x0), gz(za)); g.lineTo(gx(x1), gz(za)); g.lineTo(gx(x1), gz(zb)); g.lineTo(gx(x0), gz(zb)); g.closePath(); g.fill(); }
    return c; };
  gg.imageSmoothingEnabled = true; gg.imageSmoothingQuality = 'high';
  gg.globalAlpha = 0.8; gg.drawImage(paint(56, 35, 3.9), 0, 0, 512, 320);                                                   // 넓게 번진 빛
  gg.globalAlpha = 0.26; gg.drawImage(paint(128, 80, 2.3), 0, 0, 512, 320); gg.globalAlpha = 1;                              // 차체 가까이에 남는 창의 모양
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(PW, PD), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
  spill.rotation.x = -Math.PI / 2; spill.position.set(-0.2, 0.034, 0); spill.renderOrder = 3; root.add(spill);

  return {
    root,
    /** 실내등이 앞에서 뒤로 들어온다: x(차체 길이 방향)보다 앞쪽은 켜진 자리, 뒤쪽은 dark 배로 어둡다. 다 켜진 뒤에는 (-99, 1) */
    setWake(x, dark) { wakeU.value.set(x, dark); },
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
          const loader = new Loader(); loader.setMeshoptDecoder(MeshoptDecoder);
          loader.load(CABIN_URL, (gltf) => {
            const holder = new THREE.Group(); gltf.scene.updateMatrixWorld(true);
            gltf.scene.traverse((o) => { if (!o.isMesh) return; const map = o.material.map; if (map) { map.anisotropy = 8; }
              const m = clipWells(inject(new THREE.MeshBasicMaterial({ map }))); m.color.setScalar(BAKED_GAIN); baked.push(m);   // 조명 계산 없이 구운 색 그대로(모델에는 법선이 없다)
              const mesh = new THREE.Mesh(unpack(o.geometry, o.matrixWorld), m); mesh.frustumCulled = false; holder.add(mesh); });
            root.add(holder); fallback.visible = false; model = true; resolve(true);
          }, (e) => { if (onProgress && e && e.loaded) onProgress(Math.min(1, e.loaded / (e.lengthComputable && e.total ? e.total : CABIN_BYTES))); }, (err) => { console.warn('버스 실내 모델을 불러오지 못해 코드로 만든 실내를 씁니다.', err); resolve(false); });
        } catch (err) { console.warn('버스 실내 모델을 불러오지 못해 코드로 만든 실내를 씁니다.', err); resolve(false); }
      });
    },
    get hasModel() { return model; },
  };
}
