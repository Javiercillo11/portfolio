# prepare_spine.py — Blender 4.x/5.x
# Prepara «Spine (collection of thunthu)» (Sketchfab, CC Atribución) para la web:
# 10 u de alto con la base en el origen, una pieza por vértebra o disco,
# y los atributos _HEIGHT (0 base → 1 atlas) e _INDEX (orden de abajo arriba, 0 → 1).
# Uso: importar el glTF original en una escena vacía y ejecutar este script.
import bpy
import bmesh
from mathutils import Vector, Matrix

TARGET_HEIGHT = 10.0
# Blender corre en Windows y el repo en WSL: ruta UNC al proyecto.
OUT = "//wsl.localhost/Ubuntu/home/javiersanchez/projects/portafolio/assets-src/spine/spine.glb"

if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')

# 1) Quedarse solo con las mallas del modelo, con la transformación aplicada
cube = bpy.data.objects.get("Cube")
if cube:
    bpy.data.objects.remove(cube)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
labels = {}
for o in meshes:
    labels[o] = o.parent.parent.name if o.parent and o.parent.parent else o.name
    world = o.matrix_world.copy()
    o.data = o.data.copy()
    o.data.transform(world)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
    o.data.materials.clear()
for o in [o for o in bpy.context.scene.objects if o.type != 'MESH']:
    bpy.data.objects.remove(o)  # vacíos del import
for o in meshes:
    o.name = labels[o]

# 2) 10 u de alto, base en z = 0, eje en el centro de la caja
vs = [v.co for o in meshes for v in o.data.vertices]
mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
size = mx - mn
assert size.z == max(size), "La columna no está vertical en Z: gírala antes"
offset = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
fit = Matrix.Scale(TARGET_HEIGHT / size.z, 4) @ Matrix.Translation(-offset)
for o in meshes:
    o.data.transform(fit)

# 3) Soldar vértices duplicados (el original viene de 3DS, con caras sueltas) y suavizar
for o in meshes:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = True

# 4) Los discos vienen agrupados por región: un objeto por disco
for o in [o for o in meshes if 'disk' in o.name.lower()]:
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')

# 5) Numerar de abajo arriba y escribir los atributos
parts = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in [o for o in parts if len(o.data.vertices) < 8]:
    parts.remove(o)
    bpy.data.objects.remove(o)


def centre_z(o):
    return sum(v.co.z for v in o.data.vertices) / len(o.data.vertices)


parts.sort(key=centre_z)
for i, o in enumerate(parts):
    h = o.data.attributes.new("_HEIGHT", 'FLOAT', 'POINT')
    k = o.data.attributes.new("_INDEX", 'FLOAT', 'POINT')
    for v in o.data.vertices:
        h.data[v.index].value = v.co.z / TARGET_HEIGHT
        k.data[v.index].value = i / max(len(parts) - 1, 1)
    print(i, o.name, len(o.data.vertices), len(o.data.polygons), round(centre_z(o), 2))
tris = sum(len(p.vertices) - 2 for o in parts for p in o.data.polygons)
print(f"{len(parts)} piezas, {tris} triángulos")

# 6) Exportar (Blender convierte Z-up a Y-up)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True,
                          export_apply=True, export_attributes=True,
                          export_materials='NONE', use_selection=True)
print("Exportado:", OUT)
