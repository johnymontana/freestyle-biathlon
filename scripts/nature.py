"""Build editable wildlife and forest libraries with Blender 4.5.

Run from the repository root after installing the optional asset tools.
--source opens a saved working scene instead of rebuilding either library.
"""

import argparse
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from model_export import pack_model, shade_contacts

CACHE = ROOT / ".cache-assets"
MODELS = ROOT / "src/assets/models"


def array(items, key, width, dtype=np.float32):
    data = np.empty(len(items) * width, dtype=dtype)
    items.foreach_get(key, data)
    return data.reshape(-1, width)


def canopy_light(mesh, pos, sprays):
    """Accumulate overhanging spray area in horizontal layers of the crown."""
    # Broad cards only cover a fraction of their area with needles. Spread
    # their projected cover laterally as light filters down through the tree.
    cells = 24
    layer = np.floor((pos - pos.min(axis=0)) * cells).astype(int)
    x, y, z = (layer + 1).T
    cover = np.zeros(tuple(layer.max(axis=0) + 3), dtype=np.float32)
    tri = array(mesh.loop_triangles, "vertices", 3, np.int32)
    tri = tri[sprays[tri[:, 0]]]
    a, b, c = pos[tri].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    for corners in tri.T:
        np.add.at(cover, (x[corners], y[corners], z[corners]), area * cells**2 / 3)
    for k in range(cover.shape[2] - 2, 0, -1):
        above = cover[:, :, k + 1]
        cover[1:-1, 1:-1, k] += 0.17 * (
            above[1:-1, 1:-1] + above[2:, 1:-1] + above[:-2, 1:-1] + above[1:-1, 2:] + above[1:-1, :-2]
        )
    return 0.48 + 0.52 * np.exp(-0.22 * cover[x, y, z + 1])


def sculpt(obj, forest):
    mesh = obj.data
    mesh.color_attributes.active_color.name = "Pigment"
    mesh.uv_layers[0].name = "Surface"
    if len(mesh.uv_layers) > 1:
        mesh.uv_layers[1].name = "Wind" if forest else "Rings"
    pos = array(mesh.vertices, "co", 3)
    x, y, z = pos.T
    corners = array(mesh.loops, "vertex_index", 1, np.int32).ravel()
    pigment = mesh.color_attributes.active_color
    rgba = array(pigment.data, "color", 4)
    gain = np.ones(len(pos), dtype=np.float32)
    if forest:
        # In Blender V runs upwards. V below 1 denotes a cutout, 2 a
        # woody surface, 3 a snow cap. Keep root and twig contacts fixed.
        v = np.zeros(len(pos), dtype=np.float32)
        v[corners] = array(mesh.uv_layers[0].data, "uv", 2)[:, 1]
        snow, wood = v > 2.5, (v > 1.5) & (v < 2.5)
        edge = np.sin(58 * x + 27 * y + z * 21) * np.cos(67 * y - z * 49)
        # Vary the upper drift without opening seams around the underside.
        up = np.maximum(0, array(mesh.vertices, "normal", 3)[:, 2])
        z[snow] += (up * (0.0017 + 0.0025 * edge))[snow]
        gain[snow] = (0.87 + 0.13 * up + 0.035 * edge)[snow]
        grain = np.sin(541 * x + 319 * y + 2 * np.sin(19 * z)) * np.cos(271 * y + 9 * z)
        gain[wood] = (0.92 + 0.22 * grain)[wood]
        gain[v < 1] = (0.92 + 0.12 * edge + 0.08 * z)[v < 1]
        if np.any(v < 1):
            gain *= canopy_light(mesh, pos, v < 1)
        for label, mask in [("Snow", snow), ("Wood", wood), ("Sprays", v < 1)]:
            if mask.any():
                obj.vertex_groups.new(name=label).add(np.flatnonzero(mask).tolist(), 1, "REPLACE")
    elif obj.get("part") == "flank":
        # Contour the shoulder blade, loin and haunch around each species'
        # existing rib cage. Use the local half-width to preserve the spine.
        u = (x - x.min()) / np.ptp(x)
        h = (z - z.min()) / np.ptp(z)
        blade = np.exp(-(((u + 0.16 * h - 0.85) / 0.084) ** 2))
        haunch = np.exp(-(((u - 0.16) / 0.115) ** 2))
        tuck = np.exp(-(((u - 0.32) / 0.1) ** 2))
        # A shallow groove behind the shoulder separates it from the ribs.
        groove = np.exp(-(((u + 0.13 * h - 0.734) / 0.035) ** 2)) * np.sin(np.pi * h)
        y *= 1 + 0.12 * blade + 0.093 * haunch - 0.112 * tuck * (1 - h) - 0.051 * groove
        z += np.ptp(z) * (0.058 * tuck * (1 - h) ** 2 + 0.033 * blade * h)
        gain *= 0.76 + 0.21 * h + 0.12 * blade + 0.11 * haunch - 0.09 * tuck - 0.16 * groove
    if "groom" in obj:
        # Mottling follows the grain of the coat, including around the UV seam.
        grain = np.sin(72 * z - 38 * x + np.sin(49 * y)) * np.cos(116 * y + 14 * x)
        gain *= 1 + 0.12 * grain + 0.09 * np.sin(97 * z - 66 * x + np.cos(53 * y) + grain)
    # A split colour at a face corner would duplicate one of the moving
    # grid vertices during glTF export. Keep these editable as point colours.
    if obj.get("segments") and pigment.domain == "CORNER":
        points = np.ones((len(pos), 4), dtype=np.float32)
        points[corners] = rgba
        rgba = points
        mesh.color_attributes.remove(pigment)
        pigment = mesh.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        mesh.color_attributes.active_color = pigment
    rgba[:, :3] *= (gain[corners] if pigment.domain == "CORNER" else gain)[:, None]
    pigment.data.foreach_set("color", rgba.ravel())
    mesh.vertices.foreach_set("co", pos.ravel())
    if mesh.has_custom_normals and (forest or obj.get("part") == "flank"):
        bpy.context.view_layer.objects.active = obj
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    mesh.update()


def needles(mat):
    # The editor uses the same transparent bough sheet as the game. Keep
    # this preview out of the GLB so the Vite texture is shared by all forms.
    tree = mat.node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(ROOT / "src/assets/art/boughs.webp"))
    tex.image.pack()
    uv = tree.nodes.new("ShaderNodeTexCoord")
    flip = tree.nodes.new("ShaderNodeVectorMath")
    flip.operation = "MULTIPLY_ADD"
    flip.inputs[1].default_value = (1, -1, 1)
    flip.inputs[2].default_value = (0, 1, 0)
    tree.links.new(uv.outputs["UV"], flip.inputs[0])
    tree.links.new(flip.outputs[0], tex.inputs[0])
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(flip.outputs[0], split.inputs[0])
    mask = tree.nodes.new("ShaderNodeMath")
    mask.operation = "GREATER_THAN"
    mask.inputs[1].default_value = 0
    tree.links.new(split.outputs[1], mask.inputs[0])
    for name, socket, output in [("Base Color", "Color", 0), ("Alpha", "Alpha", 1)]:
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[1].default_value = (1, 1, 1, 1)
        if bsdf.inputs[name].links:
            tree.links.new(bsdf.inputs[name].links[0].from_socket, mix.inputs[1])
        tree.links.new(mask.outputs[0], mix.inputs[0])
        tree.links.new(tex.outputs[socket], mix.inputs[2])
        tree.links.new(mix.outputs[0], bsdf.inputs[name])
        mix.location = (-230, 300 - output * 380)
    for node, location in [(uv, (-1270, 0)), (flip, (-1060, 0)), (tex, (-740, 0)),
                           (split, (-820, -380)), (mask, (-580, -380))]:
        node.location = location


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(CACHE / "nature" / (name + ".glb")))
    scene = bpy.context.scene
    scene["library"] = name
    forest = name == "forest"
    for obj in scene.objects:
        if obj.type == "MESH":
            sculpt(obj, forest)
    if not forest:
        # Only meshes that share a pivot can occlude each other permanently.
        # Leave moving legs, tails and the flanks they slide over independent.
        bpy.context.view_layer.update()
        for pivot in scene.objects:
            if pivot.type == "EMPTY":
                parts = [o for o in pivot.children if o.type == "MESH" and not o.get("segments")]
                if parts:
                    shade_contacts(parts, radius=0.038, strength=0.57)
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "VERTEX_COLOR":
                node.layer_name = "Pigment"
        if forest and mat.name == "Winter":
            needles(mat)
    # Arrange one editable hierarchy per specimen in the Outliner.
    for obj in list(scene.objects):
        if obj.parent:
            continue
        key = obj.name.split("_")[0]
        group = scene.collection.children.get(key) or bpy.data.collections.new(key)
        if not group.users:
            scene.collection.children.link(group)
        for child in [obj, *obj.children_recursive]:
            for original in list(child.users_collection):
                original.objects.unlink(child)
            group.objects.link(child)
    bpy.ops.object.select_all(action="DESELECT")
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.color_type = "VERTEX"
            view.overlay.show_overlays = False
            view.region_3d.view_location = (3, 0, 0.62)
            view.region_3d.view_distance = 7
    bpy.ops.wm.save_as_mainfile(filepath=str(CACHE / (name + ".blend")), compress=True)


def export():
    name = bpy.context.scene["library"]
    if name not in ("forest", "wildlife"):
        raise ValueError("Expected a Glacier Rush wildlife or forest scene")
    if name == "forest":
        mat = bpy.data.materials["Winter"]
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        # Export the painted mesh alone, removing the preview texture links
        # in memory. The saved .blend is never modified during re-export.
        for key in ["Base Color", "Alpha"]:
            socket = bsdf.inputs[key]
            mix = socket.links[0].from_node
            mat.node_tree.links.remove(socket.links[0])
            if mix.inputs[1].links:
                mat.node_tree.links.new(mix.inputs[1].links[0].from_socket, socket)
    for obj in bpy.context.scene.objects:
        if not obj.parent:
            obj.location = (0, 0, 0)
    raw = CACHE / "nature" / (name + "-export.glb")
    raw.parent.mkdir(exist_ok=True, parents=True)
    MODELS.mkdir(exist_ok=True, parents=True)
    result = bpy.ops.export_scene.gltf(
        filepath=str(raw), export_format="GLB", export_animations=False,
        export_yup=True, export_extras=True, export_vertex_color="ACTIVE",
    )
    if "FINISHED" not in result:
        raise RuntimeError("Blender export failed")
    pack_model(raw, MODELS / (name + ".glb"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else
                             [] if bpy.app.binary_path else sys.argv[1:])
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
        export()
    else:
        subprocess.run(["node", str(ROOT / "scripts/nature/seed.mjs")], check=True)
        for library in ("forest", "wildlife"):
            build(library)
            export()
