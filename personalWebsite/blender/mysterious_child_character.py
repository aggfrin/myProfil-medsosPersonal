# Karakter ANAK MISTERIUS untuk game web  (Blender 3.6+ / 4.x)
# Pengganti skrip "limbo_style_character": nama tulang, nama klip animasi (Idle, Walk, Run, Look),
# tinggi (~2.9 unit), arah depan (-Y) dan lokasi output (../assets/limbo_style_character.glb) SAMA,
# jadi kode game tidak perlu diubah.
# Cara pakai: Blender > Scripting > Open > file ini > Run Script.
#
# Isi karakter: kepala berwajah (hidung, bibir, dagu), telinga, tubuh organik dengan jari tangan & kaki,
# rambut hitam berantakan (poni menutupi mata, bob sebatas rahang) berupa hair cards, kaos hitam gombrang,
# celana pendek selutut. Semua material memakai warna polos supaya terbaca di glTF.

import bpy, bmesh
import math, random
from mathutils import Vector, Matrix
from pathlib import Path

random.seed(11)
K = 2.25                       # skala dari satuan karakter (1.27) ke satuan game (~2.9)

# ISI dengan folder assets proyek webmu supaya file langsung menimpa karakter lama, contoh:
#   OUTPUT_DIR = r"C:\Users\Kamu\proyek-web\assets"      (Windows, tanda r di depan wajib)
#   OUTPUT_DIR = "/home/kamu/proyek-web/assets"          (Linux / macOS)
# Kosongkan ("") untuk memakai ../assets dari lokasi file skrip ini.
OUTPUT_DIR = ""

# Nama file HARUS sama persis dengan yang ada di folder assets, termasuk huruf besar/kecil
# (server hosting membedakan "Limbo" dan "limbo").
FILE_NAME = "Limbo_style_character"

# ---------- Reset scene ----------
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.armatures, bpy.data.actions):
    for block in list(datablocks):
        if block.users == 0:
            datablocks.remove(block)

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT' if bpy.app.version >= (4, 2, 0) else 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 900
scene.render.film_transparent = True
scene.render.fps = 24

def material(name, color, roughness=0.9, double_sided=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    if double_sided:
        mat.use_backface_culling = False
    return mat

skin_m = material('MAT • pale skin', (0.80, 0.75, 0.81), 0.62)
hair_m = material('MAT • black hair', (0.006, 0.006, 0.010), 0.5, True)
shirt_m = material('MAT • black baggy tee', (0.014, 0.014, 0.018), 0.97)
shorts_m = material('MAT • black knee shorts', (0.022, 0.024, 0.032), 0.97)

# ---------- Armature (depan = -Y) : nama tulang sama dengan versi lama ----------
arm_data = bpy.data.armatures.new('RIG • Shadow Child')
rig = bpy.data.objects.new('RIG • Shadow Child', arm_data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
edit = arm_data.edit_bones

def add_bone(name, head, tail, parent=None, connected=False):
    b = edit.new(name)
    b.head, b.tail = Vector(head) * K, Vector(tail) * K
    if parent:
        b.parent = edit[parent]
        b.use_connect = connected
    return b

add_bone('root', (0, 0, .04), (0, 0, .70))
add_bone('spine', (0, 0, .70), (0, 0, 1.0), 'root', True)
add_bone('head', (0, 0, 1.0), (0, 0, 1.27), 'spine', True)
for side, s in (('L', 1), ('R', -1)):
    add_bone(f'upper_arm.{side}', (s * .105, 0, .965), (s * .14, 0, .70), 'spine')
    add_bone(f'forearm.{side}', (s * .14, 0, .70), (s * .152, -.01, .40), f'upper_arm.{side}', True)
    add_bone(f'thigh.{side}', (s * .06, 0, .64), (s * .065, 0, .33), 'root')
    add_bone(f'shin.{side}', (s * .065, 0, .33), (s * .065, -.01, .05), f'thigh.{side}', True)
bpy.ops.object.mode_set(mode='OBJECT')
rig.show_in_front = True
rig.display_type = 'WIRE'

# Segmen pembobotan (satuan karakter) untuk skinning otomatis berdasarkan jarak
def seg_set(*names):
    allseg = {'root': ((0, 0, .60), (0, 0, .70)), 'spine': ((0, 0, .70), (0, 0, 1.0)),
              'head': ((0, 0, 1.0), (0, 0, 1.27))}
    for side, s in (('L', 1), ('R', -1)):
        allseg[f'upper_arm.{side}'] = ((s * .105, 0, .965), (s * .14, 0, .70))
        allseg[f'forearm.{side}'] = ((s * .14, 0, .70), (s * .152, -.01, .33))
        allseg[f'thigh.{side}'] = ((s * .06, 0, .64), (s * .065, 0, .33))
        allseg[f'shin.{side}'] = ((s * .065, 0, .33), (s * .065, -.06, .03))
    return {n: tuple(Vector(p) for p in allseg[n]) for n in names}

# ---------- util mesh ----------
def link(ob):
    bpy.context.collection.objects.link(ob)
    return ob

def new_obj(name, verts, edges=(), faces=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], list(edges), list(faces))
    me.update()
    return link(bpy.data.objects.new(name, me))

def smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

def sphere(name, seg, rings, loc=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return ob

def bake(ob):
    """Terapkan semua modifier ke mesh (modifier tidak ikut ekspor glTF)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)

def finish(ob, mat, bone=None, segs=None, do_bake=False):
    """Bake -> smooth -> material -> bobot tulang -> skala K -> Armature modifier."""
    if do_bake:
        bake(ob)
    smooth(ob)
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    me = ob.data
    if segs:
        groups = {n: ob.vertex_groups.new(name=n) for n in segs}
        for v in me.vertices:
            ws = []
            for n, (a, b) in segs.items():
                ab = b - a
                t = max(0.0, min(1.0, (v.co - a).dot(ab) / ab.length_squared))
                d2 = (v.co - (a + ab * t)).length_squared
                ws.append((1.0 / (d2 + 1e-4) ** 2, n))
            ws.sort(reverse=True)
            top = ws[:3]
            tot = sum(w for w, _ in top)
            for w, n in top:
                if w / tot > .02:
                    groups[n].add([v.index], w / tot, 'REPLACE')
    else:
        vg = ob.vertex_groups.new(name=bone)
        vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    me.transform(Matrix.Scale(K, 4))
    mod = ob.modifiers.new('Skin • armature deformation', 'ARMATURE')
    mod.object = rig
    ob.parent = rig
    ob.matrix_parent_inverse = rig.matrix_world.inverted()
    return ob

# ---------- TUBUH (Skin modifier, lengan menjuntai, jari tangan & kaki) ----------
V, E, R = [], [], []
def vtx(p, r):
    V.append(p); R.append(r); return len(V) - 1
def edge(a, b):
    E.append((a, b))

pel = vtx((0, 0, .66), .062)
chest = vtx((0, 0, .90), .058); edge(pel, chest)
n0 = vtx((0, 0, 1.0), .034); edge(chest, n0)
n1 = vtx((0, 0, 1.08), .031); edge(n0, n1)
for s in (1, -1):
    hip = vtx((s * .06, 0, .62), .040); edge(pel, hip)
    knee = vtx((s * .065, 0, .33), .029); edge(hip, knee)
    ank = vtx((s * .065, 0, .065), .021); edge(knee, ank)
    heel = vtx((s * .065, .028, .030), .020); edge(ank, heel)
    ball = vtx((s * .065, -.075, .022), .019); edge(ank, ball)
    for k in range(5):
        tip = vtx((s * (.039 + .013 * k), -.112 + .004 * k, .014), .0105 - .0012 * k)
        edge(ball, tip)
    sh = vtx((s * .105, 0, .965), .028); edge(chest, sh)
    el = vtx((s * .14, 0, .70), .020); edge(sh, el)
    wr = vtx((s * .15, -.008, .45), .0135); edge(el, wr)
    palm = vtx((s * .152, -.010, .41), .015); edge(wr, palm)
    for k, dy in enumerate((-.018, -.006, .006, .018)):
        ln = (.075, .082, .078, .062)[k]
        tip = vtx((s * .150, -.010 + dy, .41 - ln), .006); edge(palm, tip)
    th = vtx((s * .138, -.048, .385), .007); edge(palm, th)

body = new_obj('Body • skin', V, E)
sk = body.modifiers.new('Skin', 'SKIN')
sk.branch_smoothing = 0.7
sk.use_smooth_shade = True
sv = body.data.skin_vertices[0].data
for i, r in enumerate(R):
    sv[i].radius = (r, r)
sv[0].use_root = True
ss = body.modifiers.new('Subsurf', 'SUBSURF')
ss.levels = 2
finish(body, skin_m, segs=seg_set('root', 'spine', 'head', 'upper_arm.L', 'forearm.L', 'upper_arm.R',
                                  'forearm.R', 'thigh.L', 'shin.L', 'thigh.R', 'shin.R'), do_bake=True)

# ---------- KEPALA berwajah ----------
HC = Vector((0, 0.005, 1.15))
RX0, RY0, RZ0 = .098, .108, .125
head = sphere('Head • face', 80, 52)
bm = bmesh.new(); bm.from_mesh(head.data)
for v in bm.verts:
    x, y, z = v.co
    front = max(0.0, -y)
    if z < 0:                                                  # dagu meruncing
        t = -z
        x *= 1 - .24 * t ** 1.4
        y *= 1 - .10 * t
    y -= .14 * front * math.exp(-((x / .10) ** 2 + ((z + .12) / .22) ** 2))            # batang hidung
    y -= .08 * front * math.exp(-((x / .075) ** 2 + ((z + .27) / .07) ** 2))           # ujung hidung
    y += .05 * front * math.exp(-(((abs(x) - .36) / .15) ** 2 + ((z - .03) / .10) ** 2))  # cekung mata
    y -= .025 * front * math.exp(-((z - .17) / .05) ** 2) * math.exp(-(x / .55) ** 2)  # alis
    y += .035 * front * math.exp(-((z + .56) / .025) ** 2) * math.exp(-(x / .26) ** 2)  # garis mulut
    y -= .030 * front * math.exp(-((z + .50) / .06) ** 2) * math.exp(-(x / .24) ** 2)   # bibir atas
    y -= .025 * front * math.exp(-((z + .64) / .06) ** 2) * math.exp(-(x / .20) ** 2)   # bibir bawah
    v.co = Vector((HC.x + x * RX0, HC.y + y * RY0, HC.z + z * RZ0))
bm.to_mesh(head.data); bm.free()
finish(head, skin_m, bone='head')

for s in (1, -1):
    ear = sphere('Ear', 16, 10, (s * RX0 * .97, HC.y + .004, HC.z - .012), (.008, .017, .027))
    finish(ear, skin_m, bone='head')

# ---------- PAKAIAN ----------
def basis(axis):
    axis = axis.normalized()
    ref = Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((1, 0, 0))
    u = (ref - axis * ref.dot(axis)).normalized()
    return u, axis.cross(u)

def loft(Vv, Ff, rings, u, v, n=28, cap_end=False):
    base = len(Vv)
    for c, ra, rb in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            Vv.append(Vector(c) + u * (ra * math.cos(a)) + v * (rb * math.sin(a)))
    for r in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            Ff.append((base + r * n + i, base + r * n + j, base + (r + 1) * n + j, base + (r + 1) * n + i))
    if cap_end:
        Ff.append(tuple(base + (len(rings) - 1) * n + i for i in range(n)))

def cloth_obj(name, Vv, Ff, mat, segs):
    ob = new_obj(name, Vv, [], Ff)
    so = ob.modifiers.new('Solidify', 'SOLIDIFY'); so.thickness = .006; so.offset = -1
    sb = ob.modifiers.new('Subsurf', 'SUBSURF'); sb.levels = 1
    return finish(ob, mat, segs=segs, do_bake=True)

X, Y = Vector((1, 0, 0)), Vector((0, 1, 0))
TV, TF = [], []                                                # kaos: badan
loft(TV, TF, [((0, 0, .58), .150, .105), ((0, 0, .66), .148, .103), ((0, 0, .80), .128, .088),
              ((0, 0, .92), .118, .080), ((0, 0, .975), .105, .070), ((0, 0, 1.005), .062, .052),
              ((0, 0, 1.025), .046, .040)], X, Y)
cloth_obj('Shirt • baggy tee', TV, TF, shirt_m, seg_set('root', 'spine'))

for side, s in (('L', 1), ('R', -1)):                          # lengan kaos lebar
    sh = Vector((s * .105, 0, .965))
    d = (Vector((s * .14, 0, .70)) - sh).normalized()
    u, v = basis(d)
    SV, SF = [], []
    loft(SV, SF, [(sh - d * .03, .062, .062), (sh + d * .08, .080, .080), (sh + d * .23, .100, .100)],
         u, v, n=20)
    cloth_obj(f'Sleeve {side}', SV, SF, shirt_m, seg_set(f'upper_arm.{side}', 'spine'))

PV, PF = [], []                                                # celana pendek selutut
loft(PV, PF, [((0, 0, .78), .120, .095), ((0, 0, .72), .126, .098), ((0, 0, .66), .130, .100),
              ((0, 0, .60), .132, .100)], X, Vector((0, -1, 0)), cap_end=True)
for s in (1, -1):
    u, v = basis(Vector((0, 0, -1)))
    loft(PV, PF, [((s * .08, 0, .70), .078, .078), ((s * .08, 0, .60), .084, .084),
                  ((s * .08, 0, .45), .094, .094), ((s * .08, 0, .30), .102, .102)], u, v, n=24)
cloth_obj('Shorts • knee length', PV, PF, shorts_m,
          seg_set('root', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R'))

# ---------- RAMBUT: tempurung + hair cards ----------
cap = sphere('Hair • base', 40, 24)
bm = bmesh.new(); bm.from_mesh(cap.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < (-.10 + .45 * (-v.co.y))], context='VERTS')
for v in bm.verts:
    v.co = Vector((HC.x + v.co.x * RX0 * 1.045, HC.y + v.co.y * RY0 * 1.045, HC.z + v.co.z * RZ0 * 1.04))
bm.to_mesh(cap.data); bm.free()
so = cap.modifiers.new('Solidify', 'SOLIDIFY'); so.thickness = .004
finish(cap, hair_m, bone='head', do_bake=True)

RX, RY, RZ = RX0 * 1.075, RY0 * 1.075, RZ0 * 1.08
def sp(th, ph, out=0.0):
    c = math.cos(ph)
    return Vector((HC.x + (RX + out) * c * math.sin(th), HC.y - (RY + out) * c * math.cos(th),
                   HC.z + (RZ + out) * math.sin(ph)))

def catmull(pts, sub=2):
    P = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for s_ in range(sub):
            t = s_ / sub; t2 = t * t; t3 = t2 * t
            out.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                             (3 * p1 - p0 - 3 * p2 + p3) * t3))
    out.append(pts[-1])
    return out

HV, HF = [], []
def strand(th, ph0, ph1, L=0.0, flare=.015, wob=.004, ns=4, w0=.02):
    pts = []
    for k in range(ns):
        t = k / (ns - 1)
        p = sp(th + random.uniform(-.01, .01) * t, ph0 + (ph1 - ph0) * t, .002 + .008 * t)
        pts.append(p + Vector((random.uniform(-wob, wob), random.uniform(-wob, wob), 0)) * t)
    if L > 0:
        last = pts[-1]
        out = Vector((math.sin(th), -math.cos(th), 0))
        for k in (1, 2, 3):
            t = k / 3
            pts.append(last + out * (flare * t) + Vector((random.uniform(-wob, wob) * 2 * t, 0, -L * t)))
    path = catmull(pts, 2)
    th_h = Vector((math.cos(th), math.sin(th), 0))
    base = len(HV)
    n = len(path)
    for i, p in enumerate(path):
        w = w0 * (1 - .85 * i / (n - 1))
        nrm = Vector((p.x - HC.x, p.y - HC.y, (p.z - HC.z) * .3)).normalized()
        HV.extend([p - th_h * w / 2, p + nrm * .004, p + th_h * w / 2])
    for i in range(n - 1):
        a = base + i * 3; b = a + 3
        HF.append((a, b, b + 1, a + 1)); HF.append((a + 1, b + 1, b + 2, a + 2))

d2r = math.pi / 180
for i in range(36):                         # poni: menutupi mata sampai pangkal hidung
    th = (-62 + i * 124 / 35) * d2r + random.uniform(-.02, .02)
    k = (abs(th) / 1.08) ** 2
    ph1 = -.34 * (1 - k) + .10 * k + random.uniform(-.05, .05)
    if random.random() < .15: ph1 += .14
    if random.random() < .12: ph1 -= .10
    strand(th, random.uniform(.9, 1.25), ph1, L=.02, flare=.012, ns=5)
for sgn in (1, -1):
    for i in range(8):                      # sisi depan membingkai pipi
        strand(sgn * (62 + i * 18 / 7) * d2r, random.uniform(.8, 1.1), random.uniform(-.25, -.1),
               L=random.uniform(.04, .08), flare=.014, ns=5)
    for i in range(10):                     # sisi (menutup telinga)
        strand(sgn * (80 + i * 35 / 9) * d2r, random.uniform(.7, 1.0), random.uniform(.0, .12),
               L=random.uniform(.10, .19), flare=.02)
for i in range(36):                         # belakang: bob sebatas rahang
    strand((115 + i * 130 / 35) * d2r, random.uniform(.6, 1.0), -.05,
           L=random.uniform(.12, .22), flare=.022, wob=.006)
for i in range(18):                         # puncak kepala
    strand(random.uniform(0, 2 * math.pi), 1.38, random.uniform(.55, .85),
           L=random.uniform(0, .05), flare=.01, wob=.008)
for i in range(14):                         # helai liar
    strand(random.uniform(-1.9, 1.9), random.uniform(.9, 1.3), random.uniform(.1, .4),
           L=random.uniform(.18, .30), flare=.03, wob=.02, ns=5, w0=.012)

hair = new_obj('Hair • cards', HV, [], HF)
finish(hair, hair_m, bone='head')

# ---------- Preview ground ----------
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
ground = bpy.context.object
ground.name = 'PREVIEW GROUND • tidak diekspor'
ground.data.materials.append(material('MAT • preview ground', (0.045, 0.05, 0.058), 1.0))

# ---------- Animasi (tidak berubah) ----------
rig.animation_data_create()
pose_bones = rig.pose.bones
for pb in pose_bones:
    pb.rotation_mode = 'XYZ'

def key_pose(action_name, frames, pose_fn):
    action = bpy.data.actions.new(action_name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for frame in frames:
        scene.frame_set(frame)
        pose_fn(frame)
        for pb in pose_bones:
            pb.keyframe_insert(data_path='rotation_euler', frame=frame, group=pb.name)
            if pb.name in ('root', 'spine'):
                pb.keyframe_insert(data_path='location', frame=frame, group=pb.name)
    for fc in action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
        fc.modifiers.new('CYCLES')
    return action

def reset_pose():
    for pb in pose_bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)

def walk_pose(frame):
    reset_pose()
    phase = (frame - 1) / 20.0 * math.tau
    swing = math.sin(phase) * 0.48
    pose_bones['root'].location.z = abs(math.sin(phase)) * 0.035
    pose_bones['spine'].rotation_euler.x = math.sin(phase * 2) * 0.025
    pose_bones['thigh.L'].rotation_euler.x = swing
    pose_bones['thigh.R'].rotation_euler.x = -swing
    pose_bones['shin.L'].rotation_euler.x = max(0, -math.sin(phase)) * 0.55
    pose_bones['shin.R'].rotation_euler.x = max(0, math.sin(phase)) * 0.55
    pose_bones['upper_arm.L'].rotation_euler.x = -swing * 0.72
    pose_bones['upper_arm.R'].rotation_euler.x = swing * 0.72
    pose_bones['forearm.L'].rotation_euler.x = pose_bones['forearm.R'].rotation_euler.x = -0.12

def run_pose(frame):
    reset_pose()
    phase = (frame - 1) / 14.0 * math.tau
    swing = math.sin(phase) * 0.78
    pose_bones['root'].location.z = abs(math.sin(phase)) * 0.085
    pose_bones['spine'].rotation_euler.x = -0.10 + math.sin(phase * 2) * 0.035
    pose_bones['thigh.L'].rotation_euler.x = swing
    pose_bones['thigh.R'].rotation_euler.x = -swing
    pose_bones['shin.L'].rotation_euler.x = max(0, -math.sin(phase)) * 0.95
    pose_bones['shin.R'].rotation_euler.x = max(0, math.sin(phase)) * 0.95
    pose_bones['upper_arm.L'].rotation_euler.x = -swing * 0.95
    pose_bones['upper_arm.R'].rotation_euler.x = swing * 0.95
    pose_bones['forearm.L'].rotation_euler.x = pose_bones['forearm.R'].rotation_euler.x = -0.35

def idle_pose(frame):
    reset_pose()
    phase = (frame - 1) / 40.0 * math.tau
    pose_bones['root'].location.z = math.sin(phase) * 0.012
    pose_bones['spine'].rotation_euler.x = math.sin(phase) * 0.018
    pose_bones['head'].rotation_euler.z = math.sin(phase * 0.5) * 0.035
    pose_bones['upper_arm.L'].rotation_euler.x = pose_bones['upper_arm.R'].rotation_euler.x = -0.035

def look_pose(frame):
    reset_pose()
    amount = math.sin(min(1.0, max(0.0, (frame - 1) / 32.0)) * math.pi)
    pose_bones['head'].rotation_euler.z = amount * 0.42
    pose_bones['head'].rotation_euler.x = amount * -0.06
    pose_bones['spine'].rotation_euler.z = amount * 0.06

walk = key_pose('ANIM • Walk Cycle', list(range(1, 22, 2)), walk_pose)
run = key_pose('ANIM • Run Cycle', list(range(1, 16)), run_pose)
idle = key_pose('ANIM • Idle Breathing', list(range(1, 42, 4)), idle_pose)
look = key_pose('ANIM • Curious Look', list(range(1, 34, 2)), look_pose)

rig.animation_data.action = None
for nm, act in (('Idle', idle), ('Walk', walk), ('Run', run), ('Look', look)):
    track = rig.animation_data.nla_tracks.new()
    track.name = nm
    strip = track.strips.new(nm, int(act.frame_range[0]), act)
    strip.name = nm
rig.animation_data.action = idle
scene.frame_set(1)

# ---------- Kamera & lampu preview ----------
bpy.ops.object.camera_add(location=(4.6, -8.5, 3.3))
cam = bpy.context.object
cam.name = 'PREVIEW CAMERA'
cam.data.lens = 55
cam.rotation_euler = (Vector((0, 0, 1.45)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam
bpy.ops.object.light_add(type='AREA', location=(1.5, -4.5, 5.5))
key = bpy.context.object
key.name = 'PREVIEW LIGHT • soft rim'
key.data.energy, key.data.shape, key.data.size = 450, 'DISK', 4.0
key.rotation_euler = (Vector((0, 0, 1.6)) - key.location).to_track_quat('-Z', 'Y').to_euler()

# ---------- Ekspor ----------
if OUTPUT_DIR:
    out_dir = Path(OUTPUT_DIR)
else:
    try:
        out_dir = Path(__file__).resolve().parent.parent / 'assets'
    except NameError:                                   # dijalankan dari Text Editor Blender
        txt = bpy.context.space_data.text if getattr(bpy.context.space_data, 'text', None) else None
        if txt and txt.filepath:
            out_dir = Path(bpy.path.abspath(txt.filepath)).resolve().parent.parent / 'assets'
        else:
            out_dir = Path.home()
out_dir.mkdir(parents=True, exist_ok=True)
print('FOLDER OUTPUT:', out_dir)
blend_path, glb_path = out_dir / (FILE_NAME + '.blend'), out_dir / (FILE_NAME + '.glb')

bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for obj in scene.objects:
    if obj.parent == rig:
        obj.select_set(True)
bpy.context.view_layer.objects.active = rig
rig.animation_data.action = None

common = dict(filepath=str(glb_path), export_format='GLB', use_selection=True, export_skins=True,
              export_morph=False, export_apply=False, export_yup=True, export_animations=True)
try:
    bpy.ops.export_scene.gltf(**common, export_animation_mode='NLA_TRACKS')
except TypeError:
    bpy.ops.export_scene.gltf(**common, export_nla_strips=True)
print('GLB EXPORTED:', glb_path)

rig.animation_data.action = idle
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
print('BLENDER PROJECT SAVED:', blend_path)
print('Selesai. Klip: Idle, Walk, Run, Look')
