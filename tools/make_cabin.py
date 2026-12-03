"""
LIVEBUS 버스 실내 모델(GLB)을 만드는 Blender 스크립트.

    python3 make_cabin.py [out_dir] [samples] [tex_size]

- 치수와 배치는 차체(src/journey/bus.js)의 창·문 자리에 맞췄다. 좌표는 페이지와 같은 기준으로 적는다:
  앞 +x, 위 +y, 문 쪽 +z (Blender 로는 (x, -z, y)). 원점은 차체 한가운데의 노면.
- 따뜻한 천장등 아래에서의 밝기와 그늘을 Cycles 로 계산해 질감 두 장(앞쪽 = 운전석 둘레, 뒤쪽 = 객실)에 굽는다.
  페이지에서는 이 질감을 '스스로 빛나는 색'으로 그대로 쓴다(실시간 조명 계산 없음).
- 특정 차종의 실측값이 아니라 저상 시내버스의 일반적인 비례를 따른 모델이다. 제조사 로고·광고·글자는 없다.
"""
import sys, math, os
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/scratch/blender/out'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 48
TEX = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
PREVIEW = os.environ.get('PREVIEW') == '1'
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

FL = 0.37            # 바닥 높이
HW = 1.17            # 내장재가 서는 폭의 절반
ZONES = {'A': [], 'B': []}   # A: 운전석 둘레(카메라가 가까이 가는 곳), B: 객실


def lin(hexcol):
    r, g, b = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b), 1.0)


def material(name, hexcol, rough=0.7, emit=0.0, emit_col=None, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = lin(hexcol)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit > 0:
        bsdf.inputs['Emission Color'].default_value = emit_col or lin(hexcol)
        bsdf.inputs['Emission Strength'].default_value = emit
    return m


M = {
    'fabric': material('fabric', '#2c5cb6', 0.9),
    'fabric2': material('fabric2', '#3a6fd0', 0.9),
    'shell': material('shell', '#2c3850', 0.55),
    'yellow': material('yellow', '#f2b632', 0.4),
    'floor': material('floor', '#3a3e46', 0.85),
    'step': material('step', '#e9b730', 0.6),
    'wall': material('wall', '#c4c9d1', 0.8),
    'ceil': material('ceil', '#e2e5e9', 0.85),
    'pillar': material('pillar', '#aab0ba', 0.7),
    'sill': material('sill', '#1a1d23', 0.6),
    'dash': material('dash', '#1b1e25', 0.6),
    'dash2': material('dash2', '#2b2f38', 0.5),
    'steel': material('steel', '#8a919c', 0.35, metal=0.6),
    'strap': material('strap', '#5d6470', 0.8),
    'light': material('light', '#ffffff', 0.5, emit=float(os.environ.get('LIGHT', '42')), emit_col=(1.0, 0.8, 0.56, 1.0)),
    'gauge': material('gauge', '#0c1420', 0.3, emit=0.6, emit_col=(0.25, 0.7, 1.0, 1.0)),
}


def P(x, y, z):
    """페이지 좌표 → Blender 좌표"""
    return Vector((x, -z, y))


def S(sx, sy, sz):
    return Vector((sx, sz, sy))


def add(name, bm, mat, zone, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); ZONES[zone].append(ob)
    return ob


def box(name, size, at, mat, zone, bevel=0.0, lean=0.0, seg=2, yaw=0.0):
    """size·at 은 페이지 좌표. lean: z 축 둘레로 눕히는 각(등받이), yaw: y 축 둘레"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=S(*size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.45), segments=seg, profile=0.5, affect='EDGES')
    ob = add(name, bm, mat, zone, smooth=bevel > 0)
    ob.location = P(*at)
    # 페이지의 z 축 회전(+) = Blender 의 y 축 회전(-), 페이지의 y 축 회전 = Blender 의 z 축 회전
    ob.rotation_euler = (0, -lean, yaw)
    return ob


def plane(name, corners, mat, zone):
    """네 꼭짓점(페이지 좌표, 보이는 쪽에서 반시계)"""
    bm = bmesh.new(); vs = [bm.verts.new(P(*c)) for c in corners]; bm.faces.new(vs)
    return add(name, bm, mat, zone, smooth=False)


def tube(name, pts, radius, mat, zone, segs=8, closed=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = max(1, segs // 4); cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = closed
    for p, q in zip(sp.points, pts): v = P(*q); p.co = (v.x, v.y, v.z, 1.0)
    tmp = bpy.data.objects.new(name + '_c', cu); col.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    col.objects.unlink(tmp); bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); col.objects.link(ob); ZONES[zone].append(ob)
    return ob


def smooth_tube(name, pts, radius, mat, zone, steps=6):
    """모서리를 둥글게 돌린 관(손잡이)"""
    out = []
    for i, p in enumerate(pts):
        if i == 0 or i == len(pts) - 1: out.append(p); continue
        a, b, c = Vector(pts[i - 1]), Vector(p), Vector(pts[i + 1]); r = min((b - a).length, (c - b).length) * 0.45
        p0, p1 = b + (a - b).normalized() * r, b + (c - b).normalized() * r
        for k in range(steps + 1):
            t = k / steps; out.append(tuple((1 - t) ** 2 * p0 + 2 * (1 - t) * t * b + t * t * p1))
    return tube(name, out, radius, mat, zone)


def pole(name, x, z, y0, y1, r, mat, zone):
    return tube(name, [(x, y0, z), (x, y1, z)], r, mat, zone)


def ring(name, at, R, r, mat, zone, axis='z', major=14, minor=6):
    bm = bmesh.new(); grid = []
    for i in range(major):
        a = 2 * math.pi * i / major; row = []
        for j in range(minor):
            b = 2 * math.pi * j / minor; d = R + r * math.cos(b)
            if axis == 'z': p = (d * math.cos(a), d * math.sin(a), r * math.sin(b))       # 고리가 x-y 면에 놓인다
            else: p = (r * math.sin(b), d * math.sin(a), d * math.cos(a))                # 고리가 y-z 면에 놓인다
            row.append(bm.verts.new(P(at[0] + p[0], at[1] + p[1], at[2] + p[2])))
        grid.append(row)
    for i in range(major):
        for j in range(minor):
            bm.faces.new([grid[i][j], grid[(i + 1) % major][j], grid[(i + 1) % major][(j + 1) % minor], grid[i][(j + 1) % minor]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return add(name, bm, mat, zone)


def housing(name, ax, side, zone):
    """바퀴집 덮개: 축을 중심으로 한 반원통(바깥에서 바퀴집 구멍으로 들여다봐도 보이지 않게, 차체 쪽의 어두운 통을 감싼다)"""
    R, cy, n = 0.71, 0.48, 22; a0 = math.asin((FL - cy) / R)
    bm = bmesh.new(); z0, z1 = side * 0.5, side * HW; ring0, ring1 = [], []
    for i in range(n + 1):
        a = a0 + (math.pi - 2 * a0) * i / n
        ring0.append(bm.verts.new(P(ax + R * math.cos(a), cy + R * math.sin(a), z0))); ring1.append(bm.verts.new(P(ax + R * math.cos(a), cy + R * math.sin(a), z1)))
    for i in range(n): bm.faces.new([ring0[i], ring0[i + 1], ring1[i + 1], ring1[i]])
    bm.faces.new(ring0)                                                                  # 통로 쪽 마구리
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return add(name, bm, M['wall'], zone, smooth=False)   # 면마다 평평하게: 거친 곡면을 매끄럽게 칠하면 구운 그림자에 줄무늬가 생긴다


def seat(name, x, h, z, zone, handle=True, aisle=0):
    """객석 하나. (x, z): 자리, h: 바닥에서 올린 높이. 앞(+x)을 본다"""
    y0 = FL + h; a = 0.2; ux, uy = -math.sin(a), math.cos(a); nx, ny = math.cos(a), math.sin(a)
    px, py = x - 0.2, y0 + 0.46                                                           # 등받이가 서는 자리
    at = lambda u, n=0.0: (px + ux * u + nx * n, py + uy * u + ny * n, z)
    if h < 0.3: box(name + '_leg', (0.26, 0.36, 0.3), (x - 0.02, y0 + 0.19, z), M['shell'], zone, 0.02)
    box(name + '_base', (0.46, 0.06, 0.44), (x, y0 + 0.385, z), M['shell'], zone, 0.02)
    box(name + '_cush', (0.44, 0.09, 0.41), (x + 0.01, y0 + 0.45, z), M['fabric'], zone, 0.035)
    box(name + '_shell', (0.06, 0.78, 0.44), at(0.37), M['shell'], zone, 0.028, lean=a)
    box(name + '_pad', (0.055, 0.44, 0.37), at(0.27, 0.045), M['fabric'], zone, 0.024, lean=a)
    box(name + '_head', (0.065, 0.2, 0.31), at(0.61, 0.048), M['fabric2'], zone, 0.028, lean=a)
    if handle:
        smooth_tube(name + '_grip', [at(0.7, -0.01)[:2] + (z - 0.17,), at(0.83, -0.01)[:2] + (z - 0.17,), at(0.83, -0.01)[:2] + (z + 0.17,), at(0.7, -0.01)[:2] + (z + 0.17,)], 0.014, M['yellow'], zone)


# ───────────── 바닥·벽·천장(내장재) ─────────────
plane('floor', [(-5.12, FL, HW), (4.98, FL, HW), (4.98, FL, -HW), (-5.12, FL, -HW)], M['floor'], 'B')
box('rear_step', (2.2, 0.26, 2 * HW), (-4.02, FL + 0.13, 0), M['floor'], 'B', 0.012)
box('rear_step_edge', (0.05, 0.03, 2 * HW - 0.04), (-2.93, FL + 0.262, 0), M['step'], 'B', 0.006)
for i, x in enumerate([-1.04, 0.34, 3.6]): box(f'door_edge{i}', (0.05 if i < 2 else 1.2, 0.012, 0.1), (x if i < 2 else 4.2, FL + 0.006, 1.1), M['step'], 'B' if i < 2 else 'A')
box('door_mid_edge', (1.34, 0.012, 0.1), (-0.35, FL + 0.006, 1.1), M['step'], 'B')
# 옆벽 아랫단(창 아래). 문 자리는 비운다
plane('wall_far', [(4.98, FL, -HW), (-5.12, FL, -HW), (-5.12, 1.36, -HW), (4.98, 1.36, -HW)][::-1], M['wall'], 'B')
for i, (xa, xb) in enumerate([(-5.12, -1.04), (0.34, 3.6), (4.84, 4.98)]):
    plane(f'wall_door{i}', [(xa, FL, HW), (xb, FL, HW), (xb, 1.36, HW), (xa, 1.36, HW)][::-1], M['wall'], 'B')
plane('wall_rear', [(-5.14, FL, HW), (-5.14, FL, -HW), (-5.14, 1.95, -HW), (-5.14, 1.95, HW)][::-1], M['wall'], 'B')
# 창 위의 띠와 천장
for s in (1, -1):
    q = [(-5.12, 2.58, s * HW), (4.7, 2.58, s * HW), (4.7, 2.92, s * 0.95), (-5.12, 2.92, s * 0.95)]
    plane(f'cove{s}', q if s < 0 else q[::-1], M['ceil'], 'B')
    v = [(-5.12, 2.4, s * (HW - 0.004)), (4.7, 2.4, s * (HW - 0.004)), (4.7, 2.58, s * HW), (-5.12, 2.58, s * HW)]      # 창 위쪽을 살짝 덮는 밝은 띠(밖에서 창 윗부분으로 보인다)
    plane(f'valance{s}', v if s < 0 else v[::-1], M['ceil'], 'B')
plane('ceiling', [(-5.12, 2.92, 0.95), (4.7, 2.92, 0.95), (4.7, 2.92, -0.95), (-5.12, 2.92, -0.95)][::-1], M['ceil'], 'B')
# 창 사이의 기둥
for i, x in enumerate([-4.19, -2.64, -1.08, 0.38, 1.94, 3.55, 4.9]): box(f'pillar_d{i}', (0.08, 1.24, 0.05), (x, 1.97, HW - 0.01), M['pillar'], 'B', 0.012)
for i, x in enumerate([-4.02, -2.48, -0.94, 0.6, 2.14, 3.68, 4.9]): box(f'pillar_f{i}', (0.08, 1.24, 0.05), (x, 1.97, -HW + 0.01), M['pillar'], 'B', 0.012)
for s in (1, -1): box(f'sill{s}', (9.9, 0.035, 0.07), (-0.1, 1.365, s * (HW - 0.03)), M['sill'], 'B', 0.01)
# 천장등: 좌우 두 줄 + 운전석 위의 작은 등
for s in (1, -1):
    box(f'lamp{s}', (8.5, 0.02, 0.13), (-0.75, 2.905, s * 0.48), M['light'], 'B')
    box(f'lamp_tray{s}', (8.6, 0.03, 0.2), (-0.75, 2.925, s * 0.48), M['steel'], 'B', 0.008)
box('lamp_driver', (0.36, 0.02, 0.16), (3.9, 2.905, -0.45), M['light'], 'A')
# 바퀴집 덮개
for ax, zone in ((2.8, 'A'), (-2.6, 'B')):
    for s in (1, -1): housing(f'housing{ax}{s}', ax, s, zone)

# ───────────── 객석 ─────────────
n = 0
for x in (1.72, 0.9, 0.08, -0.74, -1.62): seat(f's{n}', x, 0.0, -0.84, 'B'); n += 1               # 운전석 쪽 창가
for x in (1.72, 0.9): seat(f's{n}', x, 0.0, 0.84, 'B'); n += 1                                      # 문 쪽: 앞문과 중간문 사이
for z in (-0.84, 0.84): seat(f's{n}', -2.5, 0.48, z, 'B'); n += 1                                   # 뒷바퀴집 위
seat(f's{n}', 2.3, 0.48, -0.84, 'B'); n += 1                                                        # 앞바퀴집 위(운전석 칸막이 뒤)
seat(f's{n}', 2.72, 0.48, 0.84, 'B'); n += 1                                                        # 앞바퀴집 위(앞문 뒤)
seat(f's{n}', -1.62, 0.0, 0.84, 'B'); n += 1                                                        # 중간문 뒤
for x in (-3.42, -4.22):
    for z in (-0.86, -0.41, 0.41, 0.86): seat(f's{n}', x, 0.26, z, 'B'); n += 1
for z in (-0.9, -0.45, 0.0, 0.45, 0.9): seat(f's{n}', -4.9, 0.26, z, 'B', handle=False); n += 1     # 맨 뒤 긴 의자
SEATS = n

# ───────────── 손잡이 기둥, 천장의 봉, 손잡이 고리 ─────────────
for i, x in enumerate([2.1, 0.48, -1.2, -2.05, -3.0]):
    for s in (1, -1): pole(f'pole{i}{s}', x, s * 0.55, FL, 2.9, 0.017, M['yellow'], 'B')
for i, x in enumerate([3.5, 0.42, -1.12]): pole(f'pole_door{i}', x, 1.0, FL, 2.62, 0.017, M['yellow'], 'B' if i else 'A')
for s in (1, -1):
    tube(f'rail{s}', [(-4.85, 2.55, s * 0.55), (3.3, 2.55, s * 0.55)], 0.016, M['yellow'], 'B')
    for i, x in enumerate([-4.4, -2.6, -0.4, 1.3, 3.2]): pole(f'hang{s}{i}', x, s * 0.55, 2.55, 2.92, 0.01, M['steel'], 'B')
    x = -4.5; k = 0
    while x <= 3.1:
        box(f'strap{s}{k}', (0.022, 0.17, 0.006), (x, 2.455, s * 0.55), M['strap'], 'B')
        ring(f'ring{s}{k}', (x, 2.32, s * 0.55), 0.052, 0.011, M['yellow'], 'B', axis='z')
        x += 0.42; k += 1

# ───────────── 운전석 ─────────────
box('drv_platform', (1.9, 0.2, 1.14), (3.55, FL + 0.1, -0.6), M['floor'], 'A', 0.012)
dy = FL + 0.2
box('drv_leg', (0.2, 0.3, 0.2), (3.36, dy + 0.15, -0.68), M['shell'], 'A', 0.02)
box('drv_base', (0.5, 0.07, 0.5), (3.36, dy + 0.33, -0.68), M['shell'], 'A', 0.025)
box('drv_cush', (0.48, 0.11, 0.46), (3.37, dy + 0.41, -0.68), M['fabric'], 'A', 0.04, seg=3)
a = 0.16; px, py = 3.14, dy + 0.44; ux, uy, nx, ny = -math.sin(a), math.cos(a), math.cos(a), math.sin(a)
dat = lambda u, nn=0.0: (px + ux * u + nx * nn, py + uy * u + ny * nn, -0.68)
box('drv_shell', (0.07, 0.86, 0.46), dat(0.42), M['shell'], 'A', 0.03, lean=a, seg=3)
box('drv_pad', (0.07, 0.5, 0.42), dat(0.3, 0.05), M['fabric'], 'A', 0.03, lean=a, seg=3)
box('drv_head', (0.08, 0.2, 0.28), dat(0.72, 0.055), M['fabric2'], 'A', 0.035, lean=a, seg=3)
box('drv_arm', (0.34, 0.05, 0.07), (3.34, dy + 0.62, -0.42), M['shell'], 'A', 0.02)
# 뒤 칸막이와 그 위의 손잡이
box('partition', (0.04, 1.38, 1.02), (2.7, FL + 0.69, -0.66), M['dash2'], 'A', 0.012)
smooth_tube('partition_rail', [(2.7, FL + 1.38, -1.12), (2.7, FL + 1.52, -1.12), (2.7, FL + 1.52, -0.16), (2.7, FL + 0.9, -0.16)], 0.016, M['yellow'], 'A')
# 계기판과 핸들
box('dash', (0.6, 0.86, 1.56), (4.7, FL + 0.43, -0.4), M['dash'], 'A', 0.06, seg=3)
box('dash_top', (0.5, 0.08, 1.5), (4.74, FL + 0.87, -0.4), M['dash2'], 'A', 0.03)
box('binnacle', (0.3, 0.16, 0.56), (4.5, FL + 0.93, -0.62), M['dash2'], 'A', 0.05, lean=-0.45, seg=3)
box('gauges', (0.01, 0.1, 0.44), (4.372, FL + 0.955, -0.62), M['gauge'], 'A', 0.0, lean=-0.45)
box('console_r', (0.34, 0.9, 0.42), (4.82, FL + 0.45, 0.66), M['dash'], 'A', 0.04)
box('farebox', (0.24, 0.3, 0.26), (4.8, FL + 1.02, 0.66), M['dash2'], 'A', 0.03)
tube('column', [(4.52, 1.02, -0.62), (4.2, 1.29, -0.62)], 0.032, M['dash'], 'A')
# 핸들: 축 방향으로 기울인 고리와 살
d = Vector((4.2 - 4.52, 1.29 - 1.02, 0)).normalized(); cx, cy = 4.185, 1.305
u1 = Vector((-d.y, d.x, 0)); u2 = Vector((0, 0, 1))
pts = [tuple(Vector((cx, cy, -0.62)) + u1 * 0.21 * math.cos(t) + u2 * 0.21 * math.sin(t)) for t in [2 * math.pi * i / 28 for i in range(28)]]
tube('wheel_rim', pts, 0.02, M['dash'], 'A', closed=True)
for i, t in enumerate([math.pi / 2 + 0.0, math.pi * 7 / 6, -math.pi / 6]):
    e = Vector((cx, cy, -0.62)) + u1 * 0.2 * math.cos(t) + u2 * 0.2 * math.sin(t)
    tube(f'wheel_spoke{i}', [(cx, cy, -0.62), tuple(e)], 0.014, M['dash2'], 'A')
tube('wheel_hub', [(cx, cy, -0.62), tuple(Vector((cx, cy, -0.62)) + d * 0.03)], 0.055, M['dash2'], 'A')
# 앞유리 위의 안쪽 띠(전광판 뒤)
box('header', (0.1, 0.34, 2.0), (4.78, 2.76, 0), M['dash'], 'A', 0.02)

print('objects', {k: len(v) for k, v in ZONES.items()}, 'seats', SEATS)

# ───────────── 구역마다 한 덩어리로 합치고 펼친다 ─────────────
bpy.ops.object.select_all(action='DESELECT')
JOINED = {}
for zone, objs in ZONES.items():
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); ob = bpy.context.view_layer.objects.active; ob.name = f'cabin_{zone}'
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0015, area_weight=0.0, correct_aspect=True)
    bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT')
    JOINED[zone] = ob
    print(zone, 'verts', len(ob.data.vertices), 'tris', sum(len(p.vertices) - 2 for p in ob.data.polygons))

# ───────────── 조명 계산 ─────────────
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'; scene.cycles.samples = SAMPLES; scene.cycles.use_adaptive_sampling = True; scene.cycles.adaptive_threshold = 0.03; scene.cycles.sample_clamp_indirect = 4.0; scene.cycles.sample_clamp_direct = 12.0; scene.cycles.max_bounces = 6; scene.cycles.diffuse_bounces = 5
try: scene.cycles.use_denoising = True
except Exception: pass
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.001, 0.002, 0.005, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
scene.view_settings.view_transform = 'Standard'

if PREVIEW:   # 확인용: 실내와 바깥에서 본 그림을 낮은 해상도로 그린다
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 800, 450
    def shot(name, pos, look, lens=22):
        cam.location = P(*pos); cam.data.lens = lens
        cam.rotation_euler = (P(*look) - P(*pos)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True)
    shot('pv_inside.png', (3.0, 1.85, 0.3), (-2.5, 1.2, -0.1), 16)
    shot('pv_driver.png', (2.9, 1.85, 0.25), (4.6, 1.25, -0.5), 18)
    shot('pv_outside.png', (2.0, 2.2, 8.5), (0.0, 1.7, 0.0), 30)
    sys.exit(0)

for zone, ob in JOINED.items():
    img = bpy.data.images.new(f'bake_{zone}', TEX, TEX, alpha=False); img.colorspace_settings.name = 'sRGB'
    for m in ob.data.materials:
        nt = m.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; node.name = 'BAKE'; nt.nodes.active = node
    path = os.path.join(OUT, f'cabin_{zone}.png')
    if os.environ.get('RESUME') == '1' and os.path.exists(path):   # 이미 구운 질감이 있으면 다시 굽지 않는다(중간에 끊겼을 때)
        img.source = 'FILE'; img.filepath = path; img.reload(); print('reused', zone); continue
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='COMBINED', margin=6, use_clear=True)
    img.filepath_raw = path; img.file_format = 'PNG'; img.save()
    try:   # 남은 잡티를 지운다(3픽셀 가운데값). 가는 손잡이 같은 선은 그대로 남는다
        from PIL import Image, ImageFilter
        Image.open(path).convert('RGB').filter(ImageFilter.MedianFilter(3)).save(path)
        img.source = 'FILE'; img.filepath = path; img.reload()
    except Exception as e: print('filter skipped', e)
    print('baked', zone)

# ───────────── 내보내기: 구운 질감을 바탕색으로 가진 재질 하나씩 ─────────────
for zone, ob in JOINED.items():
    m = bpy.data.materials.new(f'cabin_{zone}'); m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); tex = m.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images[f'bake_{zone}']
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 1.0
    ob.data.materials.clear(); ob.data.materials.append(m)
    for p in ob.data.polygons: p.material_index = 0
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'bus-cabin.glb'), export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86, export_normals=False, export_apply=True, export_yup=True, export_materials='EXPORT', export_cameras=False, export_lights=False)
print('exported', os.path.getsize(os.path.join(OUT, 'bus-cabin.glb')))
