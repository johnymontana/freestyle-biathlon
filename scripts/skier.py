"""Build Glacier Rush's skier in Blender 4.5, or export an edited .blend.

The construction coordinates below are in metres, relative to the pelvis.
X points right, Y up and -Z downhill. Only the Blender boundary swaps axes.
"""

import argparse
import itertools
import sys
from contextlib import contextmanager
from functools import lru_cache
from math import cos, exp, pi, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from model_export import pack_model, shade_contacts

OUTPUT = ROOT / "src/assets/models/skier.glb"
SOURCE = ROOT / ".cache-assets/skier.blend"
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
ZERO = Vector()
SIDES = [(-1, "L"), (1, "R")]
HIP = 0.104
SHOULDER = Vector((0.198, 0.50, -0.02))
HEAD = Vector((0, 0.692, -0.069))
HELMET_FIT = Vector((0.785, 0.848, 0.804))
THIGH, SHIN, UPPER, FORE = 0.456, 0.433, 0.332, 0.336
ANKLE = Vector((0, 0.191, -0.014))
POLE = Matrix.Rotation(-1.05, 3, "X")
INK, MID, SLATE, NAVY = 0x0B1321, 0x35495F, 0x516780, 0x192A40
RED, ORANGE, FLAME, DARK = 0xCB3813, 0xF75B1E, 0xFF842D, 0x8E2816
ICE, LIME, STEEL = 0xEEF6FF, 0xD8FF1F, 0x96AABF
TROUSER, PANEL, SEAT, HELMET, BRIM = 0x25374C, 0x324359, 0x1A2A3E, 0x24364B, 0x233246

# Livery slots (#164), in the order of PALETTE in src/rivals/personas.js. A face painted in
# one of a slot's pigments carries code k / 8 for slot k in its colour's alpha; every other
# face keeps alpha 1. src/tailoring.js repaints a slot in a rider's colour at the shade of the
# face relative to the slot's first pigment, so two-tone panels stay two-tone.
JACKET, TROUSERS, TRIM, HEADWEAR, SKIS = range(5)
SLOT_REFERENCE = [ORANGE, TROUSER, ICE, HELMET, NAVY]
UNSLOTTED = 1
SHELL = {ORANGE: JACKET, RED: JACKET, DARK: JACKET, LIME: TRIM, ICE: TRIM}
CANVAS = {NAVY: TROUSERS, TROUSER: TROUSERS, PANEL: TROUSERS, SEAT: TROUSERS, ORANGE: JACKET}
CAPS = {HELMET: HEADWEAR, BRIM: HEADWEAR, ICE: TRIM, LIME: TRIM}
HAIR, BAG, FLAP = 0x3B2A1E, 0x22303F, 0x2C3B4C

# Outline variants (#165). Each piece of headwear or pack is a part: a mesh of its own named
# Base-part beside the base mesh of its material, which src/outfit.js folds into the base at
# load, so a rider draws only the parts it wears in the base mesh's draw call. The builds
# need no data here: src/outfit.js swells the body about its bones in the vertex shader.
# The rifle rides its own bone, which a rider's pack and build move along its back.
RIFLE_TURN = Matrix.Rotation(-0.525, 3, "Z")
RIFLE_BUTT = Vector((-0.204, 0.02, 0.278))


def xyz(p):
    return (p.x, -p.z, p.y + THIGH + SHIN + ANKLE.y)


def rifle_at(x, y, z):
    """A point on the rifle, from its butt along the barrel (+Y), in rest space."""
    return RIFLE_BUTT + RIFLE_TURN @ Vector((x, y, z))


def arm_frame(side):
    return Vector((side * SHOULDER.x, SHOULDER.y, SHOULDER.z)), Matrix.Rotation(side * 0.65, 3, "Z")


def skeleton():
    data = bpy.data.armatures.new("Skier")
    rig = bpy.data.objects.new("Skier", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, start, end, parent=None):
        b = data.edit_bones.new(name)
        b.head, b.tail = xyz(start), xyz(end)
        if parent:
            b.parent = data.edit_bones[parent]

    bone("Pelvis", ZERO, Y * 0.12)
    bone("Torso", ZERO, Y * 0.54, "Pelvis")
    bone("Head", HEAD, HEAD + Y * 0.16, "Torso")
    for s, suffix in SIDES:
        hip = s * HIP * X
        shoulder, rot = arm_frame(s)
        knee, ankle = hip - Y * THIGH, hip - Y * (THIGH + SHIN)
        elbow, palm = shoulder - rot @ Y * UPPER, shoulder - rot @ Y * (UPPER + FORE)
        # The two short helper bones bisect each bend to preserve fabric volume.
        bone("Thigh" + suffix, hip, knee, "Pelvis")
        bone("Knee" + suffix, knee, knee - Z * 0.07, "Thigh" + suffix)
        bone("Shin" + suffix, knee, ankle, "Thigh" + suffix)
        bone("Boot" + suffix, ankle, ankle - Z * 0.15, "Shin" + suffix)
        bone("Cuff" + suffix, ankle, ankle + Y * 0.14, "Boot" + suffix)
        bone("Arm" + suffix, shoulder, elbow, "Torso")
        bone("Elbow" + suffix, elbow, elbow + Z * 0.07, "Arm" + suffix)
        bone("Forearm" + suffix, elbow, palm, "Arm" + suffix)
        bone("Grip" + suffix, palm, palm - POLE @ Y * 0.1, "Forearm" + suffix)
    # From the pistol grip along the barrel. Its parts weigh on it alone.
    bone("Rifle", rifle_at(-0.026, 0.234, 0), rifle_at(-0.026, 0.734, 0), "Torso")
    bpy.ops.object.mode_set(mode="OBJECT")
    data.display_type = "STICK"
    return rig


@lru_cache(None)
def paint(rgb):
    return tuple(
        ((c / 255 + 0.055) / 1.055) ** 2.4 if c > 10 else c / 3294.6
        for c in [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255]
    )


def material(name, roughness, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    tree = mat.node_tree
    bsdf = tree.nodes["Principled BSDF"]
    colors = tree.nodes.new("ShaderNodeVertexColor")
    colors.layer_name = "Pigment"
    colors.location = (-500, 320)
    tree.links.new(colors.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    return mat


def textile(name, roughness, scale):
    # Cycles uses procedural nodes. Three.js supplies its own filtered weave
    # after export, so the GLB needs only the UVs, base colour and roughness.
    mat = material(name, roughness)
    tree = mat.node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    uv = tree.nodes.new("ShaderNodeTexCoord")
    uv.location = (-1040, -60)
    grain = tree.nodes.new("ShaderNodeTexNoise")
    grain.location = (-810, -70)
    grain.noise_dimensions = "2D"
    grain.inputs["Scale"].default_value = scale
    grain.inputs["Detail"].default_value = 2
    grain.inputs["Distortion"].default_value = 0.13
    tree.links.new(uv.outputs["UV"], grain.inputs["Vector"])
    bump = tree.nodes.new("ShaderNodeBump")
    bump.location = (-535, -65)
    bump.inputs["Strength"].default_value = 0.27
    bump.inputs["Distance"].default_value = 0.0028
    tree.links.new(grain.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


class Panel:
    """A set of sewn panels or rigid parts sharing one material and armature."""

    def __init__(self, name, material, owner=None):
        self.name, self.material, self.owner = name, material, owner
        self.points, self.weights, self.shade = [], [], []
        self.faces, self.pigment, self.uv = [], [], []
        self.keys = {}
        self.slots = {}
        self.parts = {}

    def part(self, name):
        """The panel of one outline variant in this panel's material, painted in its slots."""
        if name not in self.parts:
            self.parts[name] = Panel(f"{self.name}-{name}", self.material, self)
        return self.parts[name]

    def vertex(self, p, weights, shade=1):
        # Fit the shell, lens, mask and elastic together about the head pivot.
        if weights == "Head":
            p = HEAD + HELMET_FIT * (p - HEAD)
        self.points.append(xyz(p))
        self.weights.append({weights: 1} if isinstance(weights, str) else weights)
        self.shade.append(shade)
        return len(self.points) - 1

    def face(self, indices, color, uv=None):
        self.faces.append(indices)
        self.uv.extend(uv or [(0, 0)] * len(indices))
        slot = (self.slots or (self.owner.slots if self.owner else {})).get(color)
        code = UNSLOTTED if slot is None else slot / 8
        for index in indices:
            self.pigment.extend([min(1, c * self.shade[index]) for c in paint(color)] + [code])

    def rings(self, rows, color, width=0.5, height=0.5, closed=True):
        n = len(rows[0])
        for j, (a, b) in enumerate(itertools.pairwise(rows)):
            v, w = j * height / (len(rows) - 1), (j + 1) * height / (len(rows) - 1)
            for i in range(n):
                k = (i + 1) % n
                u, r = i * width / n, (i + 1) * width / n
                tint = color(i, j) if callable(color) else color
                self.face((a[i], b[i], b[k], a[k]), tint, [(u, v), (u, w), (r, w), (r, v)])
        if closed:
            self.face(rows[0], color(0, 0) if callable(color) else color)
            self.face(rows[-1][::-1], color(0, len(rows) - 2) if callable(color) else color)

    def loft(self, bone, tint, profile, origin=ZERO, rot=None, n=24, square=1):
        rows = []
        for y, rx, rz, *shift in profile:
            row = []
            for i in range(n):
                a = tau * i / n
                x = sin(a) * abs(sin(a)) ** (square - 1) if sin(a) else 0
                z = -cos(a) * abs(cos(a)) ** (square - 1) if cos(a) else 0
                p = Vector((x * rx, y, z * rz + (shift[0] if shift else 0)))
                row.append(self.vertex(origin + (rot @ p if rot else p), bone))
            rows.append(row)
        self.rings(rows, tint, max(r[1] for r in profile) * tau, profile[-1][0] - profile[0][0])

    def pad(self, bone, tint, center, size, rot=None):
        x, y, z = (v / 2 for v in size)
        self.loft(
            bone,
            tint,
            [(-y, x * 0.82, z * 0.82), (-y * 0.78, x, z), (y * 0.78, x, z), (y, x * 0.82, z * 0.82)],
            center,
            rot,
            12,
            0.29,
        )

    def cord(self, bone, tint, points, radius, n=7):
        rows = []
        x = None
        for j, center in enumerate(points):
            axis = (points[min(j + 1, len(points) - 1)] - points[max(0, j - 1)]).normalized()
            x = (axis.orthogonal() if x is None else x - axis * x.dot(axis)).normalized()
            z = x.cross(axis)
            rows.append(
                [
                    self.vertex(center + radius * (x * sin(tau * i / n) - z * cos(tau * i / n)), bone)
                    for i in range(n)
                ]
            )
        self.rings(rows, tint, radius * tau, (points[-1] - points[0]).length)

    def band(self, path, width, thickness, weights="Torso"):
        """Flat webbing with raised woven edges, guided by surface normals."""
        rows = []
        section = [
            (-1, -0.7),
            (-0.91, -1),
            (0.91, -1),
            (1, -0.7),
            (1, 0.7),
            (0.91, 1),
            (0.79, 1),
            (0.74, 0.8),
            (-0.74, 0.8),
            (-0.79, 1),
            (-0.91, 1),
            (-1, 0.7),
        ]
        for j, (p, normal) in enumerate(path):
            tangent = (path[min(len(path) - 1, j + 1)][0] - path[max(0, j - 1)][0]).normalized()
            across = tangent.cross(normal).normalized()
            up = across.cross(tangent)
            rows.append(
                [
                    self.vertex(p + across * (width * x / 2) + up * (thickness * y / 2), weights)
                    for x, y in section
                ]
            )
        length = sum((b[0] - a[0]).length for a, b in itertools.pairwise(path))
        self.rings(rows, lambda i, j: MID if i in (5, 9) else INK, 2 * (width + thickness), length)

    def piping(self, path, radius, tint):
        """Sew a raised cord to existing garment vertices, including their morph deltas."""
        centers = [Vector(self.points[i]) for i in path]
        rows = []
        across = None
        for j, (anchor, center) in enumerate(zip(path, centers)):
            tangent = (centers[min(j + 1, len(path) - 1)] - centers[max(0, j - 1)]).normalized()
            if across is None:
                across = tangent.orthogonal()
            across = (across - tangent * tangent.dot(across)).normalized()
            up = across.cross(tangent)
            row = []
            for k in range(5):
                a = tau * k / 5
                delta = (across * sin(a) - up * cos(a)) * radius
                i = len(self.points)
                self.points.append(tuple(center + delta))
                self.weights.append(self.weights[anchor])
                self.shade.append(self.shade[anchor])
                for key in self.keys.values():
                    if anchor in key:
                        key[i] = key[anchor] + Vector((delta.x, delta.z, -delta.y))
                row.append(i)
            rows.append(row)
        length = sum((b - a).length for a, b in itertools.pairwise(centers))
        self.rings(rows, tint, tau * radius, length)

    def build(self, rig):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        mesh.uv_layers.new(name="Weave").data.foreach_set("uv", [v for pair in self.uv for v in pair])
        col = mesh.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="CORNER")
        col.data.foreach_set("color", self.pigment)
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) == 4
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(self.material)
        obj.parent = rig
        groups = {}
        for i, weights in enumerate(self.weights):
            for name, value in weights.items():
                if value <= 0:
                    continue
                if name not in groups:
                    groups[name] = obj.vertex_groups.new(name=name)
                groups[name].add([i], value, "REPLACE")
        if self.keys:
            obj.shape_key_add(name="Basis")
            for name, positions in self.keys.items():
                key = obj.shape_key_add(name=name)
                key.slider_min, key.slider_max = -2, 2
                for i, pos in positions.items():
                    key.data[i].co = xyz(pos)
        obj.modifiers.new("Ski stance", "ARMATURE").object = rig


@contextmanager
def livery(*pairs):
    """Tags the faces the panels paint in the mapped pigments with their livery slot."""
    for panel, slots in pairs:
        panel.slots = slots
    try:
        yield
    finally:
        for panel, _ in pairs:
            panel.slots = {}


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def profile_at(rows, t):
    for a, b in itertools.pairwise(rows):
        if t <= b[0]:
            k = (t - a[0]) / (b[0] - a[0])
            return [u + (v - u) * k for u, v in zip(a[1:], b[1:])]
    return rows[-1][1:]


def fold(distance, width):
    """Cross section of a ridge with a shallow valley under the lip."""
    t = distance / width
    return exp(-t * t) - 0.62 * exp(-((t - 1.38) ** 2))


def jacket(cloth, trim):
    # Pelvis, tapered waist, ribcage and the slope from deltoid to collar.
    profile = [
        (-0.10, 0.204, 0.149, 0.016),
        (-0.081, 0.216, 0.16, 0.015),
        (-0.042, 0.215, 0.163, 0.014),
        (0.021, 0.215, 0.163, 0.012),
        (0.071, 0.201, 0.148, 0.007),
        (0.15, 0.183, 0.132, 0.002),
        (0.216, 0.185, 0.133, -0.003),
        (0.295, 0.204, 0.145, -0.008),
        (0.365, 0.219, 0.152, -0.012),
        (0.422, 0.225, 0.144, -0.012),
        (0.467, 0.219, 0.13, -0.011),
        (0.5, 0.209, 0.118, -0.008),
        (0.532, 0.181, 0.101, -0.004),
        (0.557, 0.119, 0.091, -0.002),
        (0.57, 0.087, 0.078, 0),
    ]
    n, count = 80, 70
    rows = []
    crouch, turn = {}, {}
    cloth.keys = {"Crouch": crouch, "Turn": turn}
    for j in range(count + 1):
        y = -0.1 + 0.67 * j / count
        width, depth, shift = profile_at(profile, y)
        t = 0.08 + 0.92 * smooth(-0.029, 0.209, y)
        waist = exp(-(((y - 0.084) / 0.129) ** 2))
        row = []
        for i in range(n):
            # Zipper tapes are part of the surface. Their two edge loops
            # follow both the skin weights and the folded shape.
            k = min(i, n - i)
            a = tau * k / n
            if k == 1:
                a = 0.029
            if k == 6:
                a -= 0.044
            if k == 12:
                a -= 0.034
            a += (0.085 - 0.185 * smooth(0.048, 0.217, y)) * exp(-(((k - 11) / 3.5) ** 2))
            if i > n / 2:
                a = -a
            x, z = sin(a), -cos(a)
            front, rear = max(0, -z), max(0, z)
            side = abs(x)
            tape = k <= 1 or (k in (11, 12) and 14 <= j <= 34) or (i in (5, 6) and 39 <= j <= 57)
            # Straps press into the shell over the ribs and shoulder blades.
            strap = exp(-(((side - 0.62) / 0.11) ** 2)) * smooth(0.15, 0.31, y)
            slack = smooth(-0.086, -0.045, y) * (1 - smooth(0.43, 0.55, y))
            drape = 0.0042 * sin(7 * a + 6 * y) + 0.0029 * cos(13 * a - 11 * y)
            ripples = (
                0.011 * fold(y - 0.014 - 0.068 * x + 0.023 * z, 0.019)
                + 0.012 * fold(y - 0.084 + 0.038 * x + 0.03 * x * x, 0.018)
                + 0.006 * fold(y - 0.17 - 0.087 * side + 0.024 * x, 0.031)
                + 0.007 * fold(y - 0.338 + 0.086 * side - 0.009 * x, 0.024) * side
                + 0.004 * fold(y - 0.403 + 0.12 * side - 0.018 * x, 0.015) * front
                + 0.007 * fold(y + 0.027 + 0.038 * x - 0.04 * side, 0.016) * rear
            )
            # Bias wrinkles toward the constrained ends of the pocket tapes.
            pinch = exp(-(((side - 0.74) / 0.21) ** 2)) * front
            stress = 0.008 * fold(y - 0.225 + 0.18 * (side - 0.74), 0.014)
            stress -= 0.006 * fold(y - 0.044 - 0.13 * (side - 0.74), 0.013)
            f = slack * (drape + ripples + pinch * stress) - 0.006 * strap
            if tape:
                f = 0.55 * f + 0.002
            if j in (1, 3):
                f += 0.003
            drop = (0.035 * z - 0.018 * x * x + 0.006 * sin(6 * a)) * (1 - smooth(-0.10, 0.105, y))
            p = Vector((x * (width + f), y - drop, z * (depth + f) + shift))
            shade = 0.96 + 16 * f - 0.24 * side**8 - 0.27 * strap - 0.21 * rear**3
            shade -= 0.23 * smooth(0.424, 0.54, y) + 0.21 * rear * smooth(0.01, 0.14, y)
            index = cloth.vertex(p, {"Torso": t, "Pelvis": 1 - t}, shade)
            row.append(index)

            # The front hem rides up over the thighs. The back stretches flat
            # below the pack. Independent left/right loading pulls a diagonal
            # crease from the leading hip up toward the opposite shoulder.
            gather = (
                0.021 * fold(y - 0.028 - 0.035 * side + 0.021 * x, 0.019)
                + 0.017 * fold(y - 0.115 + 0.041 * side - 0.013 * x, 0.017)
                + 0.013 * fold(y - 0.170 + 0.052 * x, 0.024)
            ) * slack
            swell = (0.011 * waist + gather) * front + 0.43 * gather * side - 0.53 * rear * slack * ripples
            lift = (0.073 * front**2 + 0.025 * rear) * (1 - smooth(-0.08, 0.13, y)) + 0.015 * waist * front
            crouch[index] = p + Vector((x * swell, lift, z * swell))
            pull = (
                side
                * (0.017 * fold(y - 0.049 - 0.056 * z, 0.021) - 0.015 * fold(y - 0.139 + 0.042 * z, 0.02))
                * slack
            )
            turn[index] = p + Vector((x * x * pull, 0.026 * x * waist, x * z * pull))
        rows.append(row)

    def panels(i, j):
        k = min(i, n - 1 - i)
        if j == 0 or (k == 0 and j > 1):
            return INK
        if i == 5 and j == 53:
            return LIME
        if (k == 11 and 14 <= j < 34) or (i == 5 and 39 <= j < 57):
            return INK if j in (31, 32, 33, 54, 55, 56) else DARK
        if j == 2 or 16 <= k <= 22 and j < 51:
            return RED
        if k >= 28 and j > 35:
            return DARK
        if j > 54 + 7 * cos(tau * (i + 0.5) / n):
            return RED
        return ORANGE

    cloth.rings(rows, panels, 1.16, 0.67)
    # Waterproof zips and rolled piping on the storm flap and hand pockets.
    cloth.piping([r[0] for r in rows[2:63]], 0.0026, MID)
    for column in (11, -11, 5):
        tape = rows[39:58] if column == 5 else rows[14:35]
        cloth.piping([r[column] for r in tape], 0.0026, INK)
        cloth.piping([r[column] for r in tape[-5:]], 0.0042, SLATE)
    cloth.piping(rows[2] + [rows[2][0]], 0.002, DARK)
    # Neck tube under a folded hood. The higher back edge sits up behind
    # the neck, leaving clearance for the chin when the head tracks a turn.
    cloth.loft(
        "Torso", INK, [(0.485, 0.092, 0.085), (0.57, 0.087, 0.087, -0.016), (0.66, 0.074, 0.075, -0.051)]
    )
    hood = []
    for y, w, d in [
        (0.421, 0.088, 0.048),
        (0.449, 0.138, 0.096),
        (0.466, 0.15, 0.092),
        (0.482, 0.147, 0.065),
        (0.496, 0.16, 0.094),
        (0.517, 0.155, 0.101),
        (0.529, 0.149, 0.085),
        (0.534, 0.146, 0.086),
        (0.538, 0.142, 0.076),
        (0.529, 0.133, 0.054),
        (0.49, 0.105, 0.044),
    ]:
        row = []
        for i in range(56):
            a = tau * i / 56
            x, z = sin(a), -cos(a)
            roll = 0.007 * sin(7 * a + 14 * y) + 0.005 * cos(4 * a - 15 * y)
            p = Vector((x * (w + roll), y + 0.06 * x * x + 0.012 * x + roll, 0.098 + z * (d + roll)))
            row.append(cloth.vertex(p, "Torso", 0.92 + roll * 8))
        hood.append(row)
    cloth.rings(hood, lambda i, j: DARK if j in (2, 7) else RED if j < 3 or j > 7 else ORANGE)
    collar = []
    for j, (y, w, d) in enumerate(
        [
            (0.49, 0.123, 0.124),
            (0.536, 0.136, 0.138),
            (0.570, 0.131, 0.134),
            (0.597, 0.12, 0.127),
            (0.602, 0.12, 0.127),
        ]
    ):
        row = []
        for i in range(48):
            a = tau * i / 48
            height = y + j * (0.006 * sin(a) ** 2 - 0.004 * cos(a))
            row.append(cloth.vertex(Vector((w * sin(a), height, -d * cos(a) - 0.013)), "Torso"))
        collar.append(row)
    cloth.rings(collar, lambda i, j: DARK if j == 3 else ORANGE)
    trim.cord(
        "Torso",
        INK,
        [Vector((0, 0.467, -0.143)), Vector((0, 0.533, -0.154)), Vector((0, 0.588, -0.145))],
        0.006,
    )
    trim.pad("Torso", STEEL, Vector((0, 0.569, -0.15)), (0.011, 0.036, 0.006))
    trim.cord(
        "Torso",
        INK,
        [Vector((0.001, 0.57, -0.155)), Vector((0.008, 0.537, -0.162)), Vector((0.016, 0.514, -0.16))],
        0.003,
        6,
    )
    trim.pad("Torso", DARK, Vector((0.016, 0.511, -0.16)), (0.012, 0.019, 0.005))


def seat(panel):
    panel.loft(
        "Pelvis",
        NAVY,
        [
            (-0.138, 0.078, 0.074, 0.018),
            (-0.111, 0.148, 0.112, 0.021),
            (-0.084, 0.174, 0.133, 0.021),
            (-0.048, 0.191, 0.137, 0.019),
            (0.017, 0.179, 0.12, 0.007),
            (0.065, 0.159, 0.096, 0),
        ],
        n=40,
    )


def limb(panel, s, suffix, sleeve):
    # Axial distance, half width, half depth and fore/aft shift in the
    # straight limb. The gloved hand encloses the grip beyond the wrist.
    if sleeve:
        start, rotation = arm_frame(s)
        first, middle, last = ["Arm" + suffix, "Elbow" + suffix, "Forearm" + suffix]
        joint, parent = UPPER, "Torso"
        profile = [
            (-0.076, 0.019, 0.031, 0.004),
            (-0.062, 0.052, 0.061, 0.003),
            (-0.029, 0.077, 0.085, 0),
            (0.016, 0.084, 0.091, 0),
            (0.064, 0.082, 0.091, 0.003),
            (0.133, 0.071, 0.084, 0.007),
            (0.186, 0.068, 0.082, 0.004),
            (0.254, 0.063, 0.076, 0.002),
            (0.302, 0.062, 0.069, 0.004),
            (0.339, 0.064, 0.071, 0.006),
            (0.377, 0.065, 0.069, 0.002),
            (0.418, 0.069, 0.074, -0.005),
            (0.475, 0.063, 0.068, -0.005),
            (0.531, 0.057, 0.059, -0.002),
            (0.564, 0.061, 0.063, 0),
            (0.578, 0.053, 0.057, 0),
            (0.595, 0.051, 0.055, 0),
            (0.61, 0.049, 0.052, 0),
            (0.622, 0.042, 0.045, 0),
        ]
    else:
        start, rotation = X * s * HIP, Matrix.Identity(3)
        first, middle, last = ["Thigh" + suffix, "Knee" + suffix, "Shin" + suffix]
        joint, parent = THIGH, "Pelvis"
        profile = [
            (-0.043, 0.078, 0.082, 0.005),
            (0.032, 0.096, 0.113, 0.008),
            (0.115, 0.103, 0.124, 0.004),
            (0.193, 0.100, 0.119, -0.006),
            (0.242, 0.096, 0.112, -0.009),
            (0.314, 0.086, 0.098, -0.008),
            (0.385, 0.079, 0.089, -0.006),
            (0.434, 0.077, 0.088, -0.008),
            (0.469, 0.077, 0.086, -0.008),
            (0.505, 0.074, 0.082, -0.002),
            (0.566, 0.081, 0.091, 0.009),
            (0.607, 0.083, 0.095, 0.012),
            (0.66, 0.084, 0.092, 0.012),
            (0.696, 0.086, 0.091, 0.006),
            (0.721, 0.092, 0.098, 0.004),
            (0.739, 0.088, 0.094, 0.002),
            (0.756, 0.094, 0.101, 0.001),
            (0.778, 0.093, 0.100, 0),
        ]
    n, count = 44, 72 if sleeve else 82
    rows = []
    bend = panel.keys["Compress"] = {}
    end = profile[-1][0]
    for j in range(count + 1):
        d = end + (profile[0][0] - end) * j / count
        width, depth, shift = profile_at(profile, d)
        delta = d - joint
        crook = exp(-((delta / (0.087 if sleeve else 0.104)) ** 2))
        row = []
        for i in range(n):
            # Concentrate two columns on the flat-felled outseam.
            seam = i - (11 if s == 1 else 33)
            a = tau * (i - 0.77 if seam == 1 else i) / n
            x, z = sin(a), -cos(a)
            side = x * s
            outside = z if sleeve else -z
            inner = max(0, -outside)
            # The inside needs a longer transition to keep the two halves
            # apart when tightly folded. Preserve the point of the knee/elbow.
            reach = (0.121 if sleeve else 0.149) + 0.068 * inner
            t = smooth(0.009, reach, abs(delta))
            anchor = (0.32 if sleeve else 0.9) * (1 - smooth(-0.028, 0.115, d))
            weights = {first if d < joint else last: t - anchor, middle: 1 - t, parent: anchor}
            if not sleeve and d >= joint:
                # The gaiter rests over the top of the moving boot buckle.
                cuff = smooth(0.65, 0.768, d)
                weights[last] = t - cuff
                weights["Cuff" + suffix] = cuff

            # Cloth hangs in long valleys over the upper limb. A few shorter
            # overlapping folds gather where the cuff constrains the fabric.
            bias = 0.004 * s + 0.009 * side
            drape = (0.003 * sin(5 * a + 10 * d) + 0.0021 * cos(9 * a - 7 * d)) * (1 - 0.7 * crook)
            # Diagonal pulls emanate from the underarm or the top of the thigh.
            tension = (
                0.006 * fold(d - 0.069 + 0.036 * x - 0.032 * z, 0.015)
                - 0.005 * fold(d - 0.112 - 0.024 * x + 0.046 * z, 0.014)
                + 0.005 * fold(d - 0.21 - 0.049 * z - 0.034 * x, 0.019)
            ) * (1 - 0.75 * max(0, side))
            cuff_d = end - d
            stack = (
                0.008 * fold(cuff_d - 0.058 + 0.016 * z + bias, 0.012)
                + 0.009 * fold(cuff_d - 0.099 - 0.031 * x + 0.012 * z, 0.016)
                + 0.005 * fold(cuff_d - 0.156 + 0.041 * x + 0.018 * z, 0.019)
            ) * smooth(0.028, 0.057, cuff_d)
            pocket = smooth(0.53, 0.77, side) * smooth(0.081, 0.106, d) * (1 - smooth(0.241, 0.27, d))
            seam_ridge = 0.0018 if seam in (0, 1) else 0
            # Slanting darts on either side of the hinge hold a smooth
            # convex panel over the kneecap, with slack on the inner surface.
            dart = (
                0.0038 * fold(delta + 0.085 - 0.026 * outside + bias, 0.016)
                + 0.0045 * fold(delta - 0.074 + 0.032 * outside + bias, 0.014)
            ) * side**2
            # Ease the fabric over the pocket bag, with a compressed welt at
            # the opening and a pocket flap casting a narrow contact shadow.
            welt = fold(d - 0.106 + 0.014 * z, 0.012) * max(side, 0) ** 3
            loose = drape + 1.13 * stack + dart + tension
            r = loose + pocket * (0.003 if sleeve else 0.011) + seam_ridge
            if not sleeve:
                r += 0.006 * welt
            y = -d + 0.006 * side + 0.004 * sin(3 * a + s) * crook
            if sleeve:
                y -= 0.009 * z * exp(-(((d - 0.16) / 0.09) ** 2))
            else:
                y += 0.022 * outside * crook + 0.014 * z * pocket
            p = Vector((x * (width + r), y, z * (depth + r) + shift))
            shade = 0.96 + loose * 19 - 0.26 * max(0, -side) - 0.26 * crook * inner
            if not sleeve:
                shade += 0.24 * welt - 0.24 * (1 - smooth(0.04, 0.155, d))
            index = panel.vertex(start + rotation @ p, weights, shade)
            row.append(index)
            if abs(delta) < 0.205:
                # Bend correction in rest space, before skinning. The outside
                # stretches smooth and the inside buckles into diagonal folds.
                pleats = (
                    0.012 * fold(delta + 0.047 - 0.035 * x, 0.014)
                    - 0.014 * fold(delta - 0.007 + 0.013 * x, 0.016)
                    + 0.011 * fold(delta - 0.056 + 0.041 * x, 0.014)
                    + 0.006 * fold(delta + 0.104 + 0.047 * x, 0.017)
                )
                taut = max(0, outside)
                press = (0.010 * taut - 0.012 * inner - loose * taut) * crook
                press += pleats * (0.67 + 0.5 * inner) * (1 - taut)
                expand = (0.009 if sleeve else 0.012) * crook * side**2
                correction = Vector(
                    (x * (press + expand), delta * crook * (0.25 * inner - 0.14 * taut), z * press)
                )
                bend[index] = start + rotation @ (p + correction)
        rows.append(row)

    def fabric(i, j):
        a = tau * (i + 0.5) / n
        d = count - j
        outside, back = s * sin(a), -cos(a)
        outseam = i == (11 if s == 1 else 33)
        if sleeve:
            if j < 5:
                return MID if j == 3 else INK
            if j == 5:
                return DARK
            if outside < -0.62 or d < 10:
                return RED
            if d in (21, 26):
                return ICE if outside > -0.32 else RED
            if 21 < d < 26:
                return NAVY
            if d == 27 and outside > 0.42:
                return LIME
            if back > 0.46 and 33 < d < 50:
                return DARK if back < 0.58 else RED
            if outseam or (outside > 0.94 and 28 < d < 33):
                return DARK
            return ORANGE
        if j < 3 or (j < 16 and outside < -0.43):
            return INK
        if j == 3 and outside > 0.48:
            return SLATE
        if 12 < d < 31 and outside > 0.6:
            if d in (13, 30):
                return INK
            if d in (14, 15) and outside > 0.94:
                return ORANGE
            return PANEL
        if outseam:
            return INK
        if 41 < d < 57 and back < -0.27:
            return SEAT
        return NAVY if outside < -0.58 else TROUSER

    panel.rings(rows, fabric, 0.44 if sleeve else 0.59, end - profile[0][0])
    outer = 11 * s
    if sleeve:
        for d in (21, 27):
            band = rows[count - d]
            panel.piping(band + [band[0]], 0.0016, DARK)
    else:
        for d in (13, 30):
            panel.piping([rows[count - d][outer + i] for i in range(-6, 7)], 0.0026, INK)
        for i in (-6, 6):
            panel.piping([r[outer + i] for r in rows[count - 30 : count - 12]], 0.002, MID)
        panel.piping([r[outer] for r in rows[4 : count - 30]], 0.0018, MID)


def helmet(hard, trim, visor):
    # Every rider wears the mask, goggles and their strap. The shell, its dial, chin straps
    # and ear pads are the helmet part.
    shell_part, fittings = hard.part("helmet"), trim.part("helmet")
    # Under-helmet mask, shaped chin and embossed cheek seams.
    trim.loft(
        "Head",
        INK,
        [
            (-0.158, 0.062, 0.069, -0.038),
            (-0.135, 0.085, 0.108, -0.043),
            (-0.09, 0.104, 0.133, -0.036),
            (-0.041, 0.111, 0.127, -0.026),
            (0.036, 0.124, 0.135),
            (0.105, 0.104, 0.107),
        ],
        HEAD,
        n=36,
        square=0.84,
    )
    for s in [-1, 1]:
        trim.loft(
            "Head",
            NAVY,
            [(-0.119, 0.014, 0.024), (-0.087, 0.028, 0.059), (-0.024, 0.033, 0.074), (0.035, 0.02, 0.058)],
            HEAD + X * s * 0.112,
            n=16,
        )
        trim.cord(
            "Head",
            MID,
            [
                HEAD + Vector((s * x, y, z))
                for x, y, z in [(0.12, -0.074, -0.042), (0.077, -0.128, -0.102), (0.03, -0.15, -0.126)]
            ],
            0.004,
        )
    for i in range(-3, 4):
        trim.pad(
            "Head",
            0x304155,
            HEAD + Vector((0.012 * i, -0.092, -0.169 + 0.0009 * i * i)),
            (0.005, 0.022 - 0.002 * abs(i), 0.005),
        )
    # Vented hard shell with a low rear sweep and raised front brim.
    n = 64
    rows = []
    profile = [
        (-0.046, 0.143, 0.165),
        (-0.036, 0.15, 0.17),
        (-0.025, 0.151, 0.17),
        (0.032, 0.15, 0.176),
        (0.053, 0.148, 0.18),
        (0.064, 0.147, 0.185),
        (0.079, 0.144, 0.181),
        (0.097, 0.138, 0.164),
        (0.117, 0.128, 0.143),
        (0.14, 0.107, 0.121),
        (0.158, 0.08, 0.096),
        (0.171, 0.053, 0.068),
        (0.177, 0.027, 0.035),
        (0.179, 0.009, 0.012),
    ]
    for j, (y, w, d) in enumerate(profile):
        row = []
        for i in range(n):
            a = tau * i / n
            z = -cos(a)
            relief = 0.049 * (max(0, -z) - 0.57 * z) * (1 - smooth(0, 0.105, y))
            vent = j in (8, 9, 10) and i in (4, 5, 9, 10, 54, 55, 59, 60, 26, 27, 37, 38)
            rib = 0.005 * smooth(0.05, 0.12, y) * exp(-(((abs(w * sin(a)) - 0.049) / 0.012) ** 2))
            p = Vector((w * sin(a), y + relief + rib - (0.009 if vent else 0), z * d - 0.005))
            row.append(shell_part.vertex(HEAD + p, "Head", 0.36 if vent else 1))
        rows.append(row)

    def shell(i, j):
        if j == 1:
            return 0x070F19
        if j in (8, 9) and i in (4, 9, 54, 59, 26, 37):
            return 0x020509
        if j >= 7 and (i < 2 or i >= 62):
            return BRIM
        return HELMET

    shell_part.rings(rows, shell)
    # Elastic strap follows the shell. Contrasting woven selvedge and rear keeper.
    trim.loft(
        "Head",
        lambda i, j: RED if j != 1 else INK,
        [(y, 0.154, 0.177) for y in (-0.022, -0.016, 0.016, 0.022)],
        HEAD,
        n=48,
    )
    trim.pad("Head", MID, HEAD + Z * 0.178, (0.038, 0.075, 0.012))
    trim.pad("Head", LIME, HEAD + Z * 0.185, (0.022, 0.007, 0.003))
    # Rear fit dial, rubber overmould and retention clip.
    for z, r, c in [(0.161, 0.029, INK), (0.173, 0.022, SLATE), (0.178, 0.016, NAVY)]:
        shell_part.cord("Head", c, [HEAD + Vector((0, -0.051, z + d)) for d in (-0.012, 0.002)], r, 16)
    for s in [-1, 1]:
        fittings.cord(
            "Head",
            INK,
            [
                HEAD + Vector((s * x, y, z))
                for x, y, z in [
                    (0.146, -0.018, 0.02),
                    (0.136, -0.064, 0.012),
                    (0.108, -0.104, -0.027),
                    (0.062, -0.139, -0.096),
                ]
            ],
            0.009,
        )
        fittings.cord(
            "Head",
            ICE,
            [
                HEAD + Vector((s * x, y, z))
                for x, y, z in [(0.042, 0.072, 0.164), (0.023, 0.09, 0.163), (0, 0.111, 0.151)]
            ],
            0.004,
        )
        fittings.pad("Head", NAVY, HEAD + Vector((s * 0.148, 0.002, -0.044)), (0.027, 0.076, 0.053))
        fittings.pad("Head", STEEL, HEAD + Vector((s * 0.162, 0.002, -0.053)), (0.004, 0.03, 0.008))
    # A curved, rimmed visor with a nose bridge, separate from the face mask.
    for panel, tint, offset, h in [
        (trim, INK, 0, 0.069),
        (hard, SLATE, 0.005, 0.062),
        (visor, 0x168EBB, 0.009, 0.057),
    ]:
        grid = []
        for j in range(11):
            v = j / 10
            row = []
            for i in range(41):
                u = (i - 20) / 20
                a = u * (1.32 - offset * 5 - 0.056 * (2 * v - 1) ** 4)
                height = h * (1 - 0.24 * u * u - 0.20 * u**10)
                y = 0.001 + height * (2 * v - 1) + 0.027 * exp(-((u / 0.18) ** 2)) * (1 - v) - 0.011 * u * u
                bulge = 0.016 * sin(pi * v) + offset
                p = Vector(((0.152 + bulge) * sin(a), y, -0.017 - (0.166 + bulge) * cos(a)))
                row.append(p)
            grid.append(row)
        surface = [[panel.vertex(HEAD + p, "Head") for p in row] for row in grid]
        for a, b in itertools.pairwise(surface):
            for i in range(40):
                panel.face([a[i], b[i], b[i + 1], a[i + 1]], tint)
        if panel is trim:
            # Fit the foam to the exact perimeter, tapering it into the mask.
            rim = [r[0] for r in grid[:-1]] + grid[-1][:-1] + [r[-1] for r in grid[:0:-1]] + grid[0][:0:-1]
            front = [panel.vertex(HEAD + p, "Head") for p in rim]
            back = [panel.vertex(HEAD + Vector((x * 0.78, y, z * 0.48)), "Head") for x, y, z in rim]
            panel.rings([front, back], INK, closed=False)


def crown(rx, ry, rz, y0, a, phi, swell=0.0):
    """A point on an ellipsoid about the head pivot, front (-Z) at a = 0, in rest space."""
    return HEAD + Vector(
        ((rx + swell) * cos(phi) * sin(a), y0 + (ry + swell) * sin(phi), -(rz + swell) * cos(phi) * cos(a))
    )


def dome(panel, tint, shape, hem, rows, n=48, rib=0.0):
    """Rings over the head from a hem that varies with angle up to a closed top.

    shape: (rx, ry, rz, y0). hem(a): the hem's height. rows: (u, swell) from hem (u = 0) to
    the top (u = 1), where u runs in elevation.
    """
    rx, ry, rz, y0 = shape
    head = {"Head": 1}
    grid = []
    for u, swell in rows:
        row = []
        for i in range(n):
            a = tau * i / n
            low = np.arcsin(max(-1, min(1, (hem(a) - y0) / ry)))
            phi = low + (pi / 2 * 0.985 - low) * u
            ribbed = swell + (rib * cos(n / 2 * a) if 0.2 < u < 0.97 else 0)
            row.append(panel.vertex(crown(rx, ry, rz, y0, a, phi, ribbed), head))
        grid.append(row)
    panel.rings(grid, tint, closed=False)
    panel.face(grid[-1][::-1], tint(0, len(grid) - 2) if callable(tint) else tint)


def tube(panel, weights, tint, points, radii, n=10):
    """A cord whose radius changes along its path, closed at both ends."""
    rows = []
    x = None
    for j, (center, radius) in enumerate(zip(points, radii)):
        axis = (points[min(j + 1, len(points) - 1)] - points[max(0, j - 1)]).normalized()
        x = (axis.orthogonal() if x is None else x - axis * x.dot(axis)).normalized()
        z = x.cross(axis)
        rows.append(
            [panel.vertex(center + radius * (x * sin(tau * i / n) - z * cos(tau * i / n)), weights) for i in range(n)]
        )
    panel.rings(rows, tint, radius * tau, (points[-1] - points[0]).length)


def headwear(bib):
    """The soft headwear parts: beanie, its bobble, cap and headband with hair."""
    head = {"Head": 1}
    # A rib-knit beanie: its turned-up cuff clears the goggles in front and covers the ears.
    beanie = bib.part("beanie")
    knit = (0.108, 0.155, 0.12, 0.0)
    cuffed = [(0, -0.004), (0, 0.009), (0.09, 0.011), (0.19, 0.009), (0.21, 0.001)]
    cuffed += [(u, 0.0) for u in (0.36, 0.52, 0.67, 0.8, 0.9, 0.97, 1)]
    dome(
        beanie,
        lambda i, j: BRIM if j < 4 and j != 2 else (ICE if j == 2 else HELMET),
        knit,
        lambda a: -0.045 + 0.105 * max(0, cos(a)) ** 1.5,
        cuffed,
        rib=0.0022,
    )
    # A lumpy pompom crowns the bobble hat.
    bobble = bib.part("bobble")
    top = HEAD + Y * 0.188
    rows = []
    for j in range(9):
        phi = -pi / 2 + pi * (j + 0.5) / 9
        row = []
        for i in range(16):
            a = tau * i / 16
            lump = 1 + 0.13 * sin(5 * a + 3 * phi) * cos(3 * phi) + 0.06 * cos(7 * a - 2 * phi)
            r = 0.041 * lump
            row.append(bobble.vertex(top + Vector((r * cos(phi) * sin(a), r * sin(phi), -r * cos(phi) * cos(a))), head))
        rows.append(row)
    bobble.rings(rows, ICE)
    # A six-panel cap with its crown above the goggles and a curved peak.
    cap = bib.part("cap")
    shape = (0.104, 0.118, 0.114, 0.02)
    hem = lambda a: 0.035 + 0.027 * max(0, cos(a))
    dome(
        cap,
        lambda i, j: BRIM if j < 2 else (0x1E2E41 if i % 8 == 0 else HELMET),
        shape,
        hem,
        [(0, -0.002), (0, 0.004), (0.12, 0.004), (0.14, 0.0), (0.35, 0), (0.55, 0), (0.72, 0), (0.86, 0), (0.95, 0), (1, 0)],
    )
    cap.pad("Head", ICE, HEAD + Y * 0.139, (0.016, 0.008, 0.016))
    across, out = 17, 5
    top, under = [], []
    for j in range(out):
        v = j / (out - 1)
        row_top, row_under = [], []
        for i in range(across):
            u = 2 * i / (across - 1) - 1
            a = 0.95 * u
            phi = np.arcsin((hem(a) - shape[3]) / shape[1])
            base = crown(*shape, a, phi, 0.004)
            reach = 0.078 * (1 - 0.4 * u * u) * v
            p = base + Vector((sin(a), 0, -cos(a))) * reach - Y * (0.012 * v + 0.022 * u * u * v)
            row_top.append(cap.vertex(p + Y * 0.003, head))
            row_under.append(cap.vertex(p - Y * 0.003, head))
        top.append(row_top)
        under.append(row_under)
    for j in range(out - 1):
        for i in range(across - 1):
            cap.face([top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]], HELMET)
            cap.face([under[j][i], under[j + 1][i], under[j + 1][i + 1], under[j][i + 1]], INK)
    rim = [(j, 0) for j in range(out)] + [(out - 1, i) for i in range(1, across)]
    rim += [(j, across - 1) for j in range(out - 2, -1, -1)]
    for (j, i), (k, m) in itertools.pairwise(rim):
        cap.face([top[j][i], under[j][i], under[k][m], top[k][m]], BRIM)
    # A wide headband over loose hair gathered in a ponytail.
    band = bib.part("headband")
    hair = (0.106, 0.145, 0.118, 0.0)
    dome(
        band,
        lambda i, j: HAIR,
        hair,
        lambda a: -0.03 + 0.105 * max(0, cos(a)) ** 1.5,
        [(u, 0.003 * sin(9 * u)) for u in (0, 0.2, 0.38, 0.55, 0.7, 0.83, 0.93, 1)],
        n=40,
        rib=0.0016,
    )
    rows = []
    for y, swell in [(0.042, 0.002), (0.046, 0.008), (0.083, 0.008), (0.087, 0.002)]:
        phi = np.arcsin(y / hair[1])
        rows.append([band.vertex(crown(*hair, tau * i / 48, phi, swell), head) for i in range(48)])
    band.rings(rows, lambda i, j: ICE if j == 1 and i % 12 in (5, 6) else HELMET, closed=False)
    tail = [HEAD + Vector(p) for p in [(0, 0.075, 0.098), (0, 0.06, 0.13), (0, 0.01, 0.158), (0, -0.06, 0.17), (0, -0.125, 0.162)]]
    tube(band, head, HAIR, tail, [0.026, 0.029, 0.025, 0.018, 0.008])
    band.cord("Head", ICE, [tail[1] - Vector((0, 0, 0.006)), tail[1] + Vector((0, -0.006, 0.006))], 0.031, 12)


def pack(cloth, trim, hard):
    """The harness and rifle every rider wears, and the race vest part."""
    vest_cloth, vest_trim, vest_hard = cloth.part("vest"), trim.part("vest"), hard.part("vest")
    # Two nested, compression-molded panels, taped seams and side cinches.
    vest_cloth.loft(
        "Torso",
        NAVY,
        [
            (0.043, 0.098, 0.033, 0.173),
            (0.076, 0.15, 0.067, 0.174),
            (0.16, 0.154, 0.078, 0.17),
            (0.28, 0.137, 0.074, 0.164),
            (0.397, 0.147, 0.067, 0.154),
            (0.443, 0.102, 0.043, 0.152),
        ],
        square=0.72,
    )
    vest_trim.loft(
        "Torso",
        MID,
        [
            (0.09, 0.104, 0.028, 0.216),
            (0.125, 0.132, 0.041, 0.21),
            (0.23, 0.116, 0.05, 0.209),
            (0.36, 0.121, 0.042, 0.204),
            (0.4, 0.075, 0.025, 0.2),
        ],
        square=0.72,
    )
    for s in [-1, 1]:
        # Raised edge binding and a recessed vertical expansion gusset.
        for x, tint, radius in [(0.099, NAVY, 0.005), (0.09, SLATE, 0.002)]:
            vest_trim.cord(
                "Torso",
                tint,
                [
                    Vector((s * x * k, y, z))
                    for k, y, z in [
                        (0.72, 0.091, 0.238),
                        (1.13, 0.129, 0.237),
                        (0.98, 0.222, 0.246),
                        (1.02, 0.327, 0.238),
                        (0.92, 0.372, 0.233),
                        (0.58, 0.4, 0.217),
                    ]
                ],
                radius,
            )
        path = [
            (0.12, 0.14, 0.16, 0.42, 0, 1),
            (0.161, 0.165, 0.098, 0.71, 0, 0.65),
            (0.183, 0.177, 0.052, 1, 0, 0.29),
            (0.19, 0.185, 0, 1, 0, 0),
            (0.186, 0.195, -0.046, 0.9, 0, -0.32),
            (0.169, 0.22, -0.084, 0.75, 0, -0.63),
            (0.144, 0.261, -0.11, 0.57, 0, -0.84),
            (0.135, 0.316, -0.128, 0.41, 0, -1),
            (0.126, 0.368, -0.142, 0.4, 0, -1),
            (0.126, 0.422, -0.135, 0.4, 0.22, -1),
            (0.131, 0.484, -0.113, 0.4, 0.4, -1),
            (0.144, 0.536, -0.076, 0.42, 0.89, -0.57),
            (0.15, 0.557, -0.018, 0.35, 1, -0.1),
            (0.148, 0.56, 0.045, 0.35, 1, 0.29),
            (0.14, 0.533, 0.102, 0.45, 0.68, 0.83),
            (0.127, 0.476, 0.165, 0.39, 0.25, 1),
            (0.107, 0.379, 0.194, 0.15, 0.2, 1),
        ]
        cloth.band(
            [(Vector((s * x, y, z)), Vector((s * nx, ny, nz))) for x, y, z, nx, ny, nz in path], 0.051, 0.016
        )
        vest_trim.cord(
            "Torso",
            INK,
            [
                Vector((s * x, y, z))
                for x, y, z in [
                    (0, 0.072, 0.233),
                    (0.11, 0.092, 0.241),
                    (0.145, 0.147, 0.213),
                    (0.128, 0.266, 0.216),
                    (0.141, 0.356, 0.21),
                    (0.086, 0.422, 0.197),
                ]
            ],
            0.008,
        )
        vest_trim.cord(
            "Torso",
            ORANGE,
            [
                Vector((s * x, y, z))
                for x, y, z in [
                    (0.124, 0.287, 0.232),
                    (0.113, 0.249, 0.248),
                    (0.129, 0.256, 0.242),
                    (0.124, 0.287, 0.23),
                ]
            ],
            0.0035,
        )
        vest_hard.pad("Torso", STEEL, Vector((s * 0.126, 0.293, 0.229)), (0.018, 0.03, 0.012))
        hard.pad("Torso", SLATE, Vector((s * 0.138, 0.305, -0.141)), (0.047, 0.048, 0.013))
        hard.pad("Torso", INK, Vector((s * 0.138, 0.305, -0.149)), (0.034, 0.028, 0.009))
        hard.pad("Torso", LIME, Vector((s * 0.138, 0.308, -0.154)), (0.021, 0.005, 0.004))
    cloth.band(
        [
            (Vector((x, 0.342, -0.171 + 0.03 * (x / 0.138) ** 2)), -Z)
            for x in (-0.142, -0.094, 0, 0.094, 0.142)
        ],
        0.021,
        0.008,
    )
    hard.pad("Torso", MID, Vector((-0.033, 0.342, -0.178)), (0.052, 0.032, 0.012))
    for y in (0.126, 0.328):
        vest_cloth.band(
            [
                (Vector((x, y, z)), Vector((x * 5, 0, 1)))
                for x, z in [
                    (-0.148, 0.146),
                    (-0.135, 0.211),
                    (-0.112, 0.236),
                    (-0.075, 0.25),
                    (0, 0.256),
                    (0.075, 0.25),
                    (0.112, 0.236),
                    (0.135, 0.211),
                    (0.148, 0.146),
                ]
            ],
            0.026,
            0.008,
        )
        for s in (-1, 1):
            buckle = Vector((s * 0.108, y, 0.244))
            turn = Matrix.Rotation(s * 0.42, 3, "Y")
            vest_hard.pad("Torso", INK, buckle, (0.05, 0.039, 0.015), turn)
            vest_hard.pad("Torso", SLATE, buckle + turn @ Z * 0.008, (0.034, 0.024, 0.006), turn)
            vest_trim.pad("Torso", NAVY, buckle + turn @ Z * 0.012, (0.021, 0.021, 0.005), turn)
    for tint, shift in [(ORANGE, 0), (ICE, 0.029)]:
        vest_trim.cord(
            "Torso",
            tint,
            [Vector((x + shift, y, 0.26)) for x, y in [(0.015, 0.175), (0.049, 0.207), (0.082, 0.175)]],
            0.004,
        )
    rifle(trim, hard)


def daypack(bib, trim, hard):
    """A deep daypack over the harness, with the rifle carried on its back."""
    bag, straps, clips = bib.part("daypack"), trim.part("daypack"), hard.part("daypack")
    bag.loft(
        "Torso",
        lambda i, j: FLAP if j >= 4 else BAG,
        [
            (0.07, 0.09, 0.04, 0.2),
            (0.1, 0.135, 0.07, 0.218),
            (0.18, 0.155, 0.088, 0.229),
            (0.3, 0.158, 0.09, 0.233),
            (0.42, 0.148, 0.082, 0.229),
            (0.49, 0.118, 0.062, 0.213),
            (0.52, 0.07, 0.035, 0.196),
        ],
        n=28,
        square=0.55,
    )
    bag.pad("Torso", FLAP, Vector((0, 0.2, 0.322)), (0.2, 0.15, 0.03))
    straps.cord("Torso", ICE, [Vector((x, 0.452 - 0.06 * x * x / 0.0144, 0.31)) for x in (-0.12, -0.06, 0, 0.06, 0.12)], 0.004)
    for x in (-0.085, 0.085):
        straps.cord("Torso", INK, [Vector((x, y, 0.325 - 0.04 * (y - 0.3) ** 2)) for y in (0.1, 0.2, 0.3, 0.4, 0.47)], 0.006)
        clips.pad("Torso", SLATE, Vector((x, 0.3, 0.334)), (0.026, 0.03, 0.01))
    straps.cord("Torso", INK, [Vector((0, 0.5, 0.2)), Vector((0, 0.545, 0.21)), Vector((0, 0.53, 0.235))], 0.007)


def hip(bib, trim, hard):
    """A belt pack: a webbing belt round the waist and a pouch at the small of the back."""
    pouch, straps, clips = bib.part("hip"), trim.part("hip"), hard.part("hip")
    waist = {"Torso": 0.1, "Pelvis": 0.9}
    ring = []
    for i in range(33):
        a = tau * i / 32
        ring.append((Vector((0.234 * sin(a), -0.03, -0.18 * cos(a) + 0.013)), Vector((sin(a) / 0.234, 0, -cos(a) / 0.18)).normalized()))
    straps.band(ring, 0.04, 0.008, waist)
    pouch.loft(
        waist,
        lambda i, j: FLAP if j == 3 else BAG,
        [
            (-0.088, 0.09, 0.034, 0.232),
            (-0.077, 0.113, 0.05, 0.24),
            (0.0, 0.122, 0.056, 0.244),
            (0.038, 0.11, 0.05, 0.24),
            (0.05, 0.085, 0.034, 0.232),
        ],
        n=24,
        square=0.55,
    )
    straps.cord(waist, ICE, [Vector((x, 0.025, 0.296 - 0.9 * x * x)) for x in (-0.09, -0.045, 0, 0.045, 0.09)], 0.004)
    for tint, z, size in [(INK, -0.19, (0.06, 0.05, 0.016)), (SLATE, -0.198, (0.04, 0.032, 0.006))]:
        clips.pad(waist, tint, Vector((0, -0.03, z)), size)


def rifle(trim, hard):
    # Backpack-mounted biathlon prop, with a padded butt and a binding strap.
    rotation, place = RIFLE_TURN, rifle_at

    # Shaped walnut stock, with the cheek comb offset from the butt.
    hard.loft(
        "Rifle",
        lambda i, j: (0x673D29, 0x805137, 0x75452E, 0x915C3D)[i % 4],
        [
            (0.032, 0.055, 0.028),
            (0.056, 0.054, 0.028),
            (0.143, 0.044, 0.026),
            (0.175, 0.042, 0.025),
            (0.216, 0.031, 0.021),
            (0.261, 0.025, 0.021),
        ],
        place(0, 0, 0),
        rotation,
        n=20,
        square=0.64,
    )
    for tint, x, y, z, w, h, d in [
        (INK, 0, 0.021, 0, 0.124, 0.042, 0.06),
        (NAVY, -0.033, 0.126, 0.018, 0.044, 0.129, 0.025),
        (INK, -0.026, 0.312, 0, 0.04, 0.322, 0.053),
        (SLATE, -0.026, 0.364, 0.031, 0.033, 0.198, 0.014),
        (NAVY, 0.008, 0.459, 0, 0.07, 0.16, 0.047),
        (INK, 0.061, 0.445, 0, 0.058, 0.066, 0.042),
        (0x66402C, 0.024, 0.234, 0, 0.038, 0.108, 0.047),
        (MID, -0.053, 0.99, 0, 0.046, 0.041, 0.036),
    ]:
        hard.pad("Rifle", tint, place(x, y, z), (w, h, d), rotation)
    for start, end, tint, r in [
        (0.46, 1.029, INK, 0.014),
        (0.966, 1.034, INK, 0.02),
        (0.976, 0.986, ORANGE, 0.021),
    ]:
        hard.cord("Rifle", tint, [place(-0.026, start, 0), place(-0.026, end, 0)], r, 12)
    for y in (0.138, 0.468):
        trim.pad("Rifle", INK, place(0, y, 0.033), (0.122, 0.035, 0.018), rotation)
        hard.pad("Rifle", STEEL, place(0.038, y, 0.046), (0.026, 0.027, 0.009), rotation)


def hands(trim, hard, s, suffix):
    bone = "Grip" + suffix
    shoulder, rot = arm_frame(s)
    palm = shoulder - rot @ Y * (UPPER + FORE)
    tilt = POLE

    def at(x, y, z):
        return palm + tilt @ Vector((s * x, y, z))

    trim.loft(
        bone,
        INK,
        [
            (-0.056, 0.022, 0.031),
            (-0.039, 0.044, 0.046),
            (0.009, 0.05, 0.051),
            (0.041, 0.046, 0.045),
            (0.057, 0.030, 0.027),
        ],
        palm,
        tilt,
        16,
        0.75,
    )
    # Curl the four padded fingers around the pole, then cross the thumb.
    for j in range(4):
        y = 0.039 - 0.024 * j
        trim.cord(
            bone,
            NAVY,
            [
                at(0.041 - 0.003 * j, y, -0.013),
                at(0.027, y, -0.042),
                at(0.003, y, -0.046),
                at(-0.019, y - 0.005, -0.034),
                at(-0.023, y - 0.008, -0.012),
            ],
            0.014 - 0.0009 * j,
            10,
        )
    trim.cord(
        bone,
        MID,
        [
            at(-0.019, -0.01, 0.029),
            at(-0.038, 0.016, 0.01),
            at(-0.041, 0.026, -0.023),
            at(-0.027, 0.022, -0.047),
        ],
        0.018,
        12,
    )
    trim.pad(bone, NAVY, at(0.042, 0.003, 0.002), (0.023, 0.075, 0.07), tilt)
    trim.pad(bone, LIME, at(0.054, 0.014, 0.006), (0.002, 0.006, 0.037), tilt)
    trim.cord(
        bone,
        INK,
        [
            at(0, 0.088, 0),
            at(0.046, 0.06, 0.041),
            at(0.048, 0.018, 0.079),
            at(0, -0.032, 0.065),
            at(0, -0.049, 0),
        ],
        0.008,
    )
    for top, bottom, r, tint in [
        (0.099, 0.084, 0.023, MID),
        (0.085, 0.08, 0.023, ORANGE),
        (0.098, -0.137, 0.019, INK),
        (-0.137, -0.146, 0.021, MID),
        (-0.146, -0.275, 0.01, INK),
        (-0.275, -0.31, 0.01, ICE),
        (-0.31, -0.489, 0.01, LIME),
        (-0.489, -0.88, 0.009, NAVY),
        (-0.88, -1.31, 0.008, STEEL),
        (-1.17, -1.269, 0.012, INK),
    ]:
        hard.cord(bone, tint, [at(0, top, 0), at(0, bottom, 0)], r, 10)
    rim = [at(0.049 * sin(i * tau / 24), -1.2, 0.049 * cos(i * tau / 24)) for i in range(25)]
    hard.cord(bone, INK, rim, 0.006, 6)
    for j in (0, 4, 8):
        hard.cord(bone, INK, [rim[j], rim[j + 12]], 0.005, 5)


def boots(hard, s, suffix):
    bone, hinge = "Boot" + suffix, "Cuff" + suffix
    ankle = s * HIP * X - Y * (THIGH + SHIN)
    base = ankle - ANKLE
    # Separate toe wings and a raised heel lever on the binding rail.
    hard.pad(bone, INK, base + Vector((0, 0.043, -0.035)), (0.098, 0.031, 0.496))
    for z in (-0.224, 0.135):
        hard.pad(bone, SLATE, base + Vector((0, 0.064, z)), (0.102, 0.024, 0.119))
    hard.loft(
        bone,
        NAVY,
        [(0.06, 0.05, 0.063), (0.105, 0.047, 0.045, 0.01), (0.124, 0.031, 0.029, 0.016)],
        base - Z * 0.237,
        n=12,
        square=0.61,
    )
    hard.loft(
        bone,
        INK,
        [(0.066, 0.047, 0.055), (0.12, 0.051, 0.039, -0.004), (0.158, 0.042, 0.027, -0.024)],
        base + Z * 0.147,
        n=12,
        square=0.58,
    )
    hard.pad(
        bone, MID, base + Vector((0, 0.146, 0.176)), (0.073, 0.024, 0.093), Matrix.Rotation(-0.42, 3, "X")
    )
    hard.pad(bone, ORANGE, base + Vector((0, 0.169, 0.2)), (0.054, 0.009, 0.017))
    for side in (-1, 1):
        hard.cord(
            bone,
            STEEL,
            [
                base + Vector((x * side, y, z))
                for x, y, z in [(0.022, 0.104, -0.24), (0.046, 0.107, -0.219), (0.049, 0.113, -0.181)]
            ],
            0.012,
        )
        hard.cord(bone, STEEL, [base + Vector((0.05 * side, 0.119, z)) for z in (0.097, 0.155)], 0.009)
        # Circular hinge and moulded side ribs on the boot shell.
        for r, c, x in [(0.029, NAVY, 0.072), (0.02, STEEL, 0.076), (0.009, INK, 0.079)]:
            hard.cord(bone, c, [ankle + X * side * d for d in (0.058, x)], r, 14)
        hard.cord(
            bone,
            SLATE,
            [
                base + Vector((x * side, y, z))
                for x, y, z in [
                    (0.045, 0.129, -0.159),
                    (0.063, 0.121, -0.057),
                    (0.064, 0.139, 0.012),
                    (0.043, 0.164, 0.058),
                ]
            ],
            0.005,
        )
    hard.loft(
        bone,
        INK,
        [(0.071, 0.052, 0.159), (0.084, 0.059, 0.164), (0.106, 0.06, 0.156)],
        base - Z * 0.048,
        square=0.48,
    )
    hard.loft(
        bone,
        ICE,
        [
            (0.105, 0.06, 0.148, -0.051),
            (0.137, 0.067, 0.14, -0.05),
            (0.162, 0.067, 0.116, -0.037),
            (0.202, 0.064, 0.082, -0.012),
            (0.238, 0.06, 0.069, -0.006),
        ],
        base,
        n=20,
        square=0.78,
    )
    for j in range(2):
        spot = base + Vector((0, 0.163 + j * 0.033, -0.142 + j * 0.063))
        hard.cord(
            bone,
            NAVY,
            [
                spot + Vector((s * x, y, 0))
                for x, y in [(-0.056, -0.03), (-0.041, -0.006), (0, 0.002), (0.043, -0.006), (0.057, -0.028)]
            ],
            0.01,
        )
        hard.pad(
            bone,
            STEEL,
            spot + X * 0.048 * s - Y * 0.009,
            (0.049, 0.012, 0.029),
            Matrix.Rotation(-s * 0.58, 3, "Z"),
        )
    hard.loft(hinge, NAVY, [(0, 0.061, 0.069), (0.07, 0.072, 0.078), (0.151, 0.077, 0.083)], ankle, n=20)
    hard.pad(hinge, ORANGE, ankle + Vector((0, 0.067, 0.079)), (0.061, 0.136, 0.022))
    for j in range(3):
        y = 0.036 + 0.045 * j
        hard.loft(
            hinge, INK if j == 2 else MID, [(y - 0.01, 0.078, 0.088), (y + 0.01, 0.078, 0.088)], ankle, n=20
        )
        hard.pad(hinge, LIME if j == 2 else ICE, ankle + Vector((0.076 * s, y, 0)), (0.021, 0.026, 0.066))
        hard.pad(hinge, STEEL, ankle + Vector((0.089 * s, y, 0)), (0.009, 0.016, 0.032))


def blade(panel, s, suffix):
    # Longitudinal stations (z, half width, camber) from the original twin-tip.
    stations = [
        (-1.025, 0.005, 0.142),
        (-1.011, 0.041, 0.119),
        (-0.976, 0.061, 0.082),
        (-0.904, 0.067, 0.042),
        (-0.758, 0.066, 0.016),
        (-0.57, 0.059, 0.006),
        (-0.2, 0.051, 0.009),
        (0, 0.049, 0.012),
        (0.34, 0.054, 0.007),
        (0.56, 0.059, 0.006),
        (0.7, 0.063, 0.017),
        (0.812, 0.062, 0.047),
        (0.867, 0.052, 0.082),
        (0.892, 0.021, 0.102),
        (0.893, 0.003, 0.103),
    ]
    section = [
        (-1, 0),
        (1, 0),
        (1, 0.3),
        (1, 0.8),
        (0.91, 1),
        (0.71, 1),
        (0, 1),
        (-0.71, 1),
        (-0.91, 1),
        (-1, 0.8),
        (-1, 0.3),
    ]
    base = s * HIP * X - Y * (THIGH + SHIN) - ANKLE
    rows, colors = [], []
    panel.keys = {"Edge": {}, "Flex": {}}
    for j in range(129):
        z = -1.025 + 1.918 * j / 128
        row, paints = [], []
        skew = smooth(0.32, 0.425, abs(z)) * (1 - smooth(0.77, 0.893, abs(z)))
        for x, y in reversed(section):
            # Slant the actual stations under the graphic to keep the paint
            # lines continuous across the topsheet, sidewall and base.
            along = z - s * x * 0.037 * skew * (1 if z > 0 else -1)
            thickness = 0.021 - 0.012 * min(1, abs(along) * 1.1)
            width, h = profile_at(stations, along)
            p = base + Vector((x * width, h + y * thickness, along))
            index = panel.vertex(p, "Boot" + suffix)
            k = max(0, abs(along) - 0.22) ** 2
            panel.keys["Edge"][index] = p + X * (0.075 * k)
            panel.keys["Flex"][index] = p + Y * (0.047 * k)
            row.append(index)
            d = abs(z + 0.05)
            logo = 0.465 < d < 0.583 and int((d - 0.465) * 87) % 3 != 0
            if y == 0.3:
                tint = STEEL
            elif logo:
                tint = ICE
            elif d > 0.83:
                tint = LIME
            elif d > 0.79 or y < 1:
                tint = INK
            elif d > 0.753:
                tint = ORANGE
            else:
                tint = STEEL if abs(x) > 0.72 else NAVY
            paints.append(tint)
        rows.append(row)
        colors.append(paints)
    # Cross sections wind from the base to the topsheet along +Z.
    panel.rings(rows, lambda i, j: colors[j][i], 0.27, 1.92)


def construct():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig = skeleton()
    fabric = textile("Shell", 0.61, 480)
    canvas = textile("Canvas", 0.82, 305)
    hardware = material("Hardware", 0.32, 0.23)
    cloth = Panel("Anorak", fabric)
    bib = Panel("Bib", canvas)
    trim = Panel("Webbing", material("Trim", 0.62))
    hard = Panel("Equipment", hardware)
    visor = Panel("Goggles", material("Visor", 0.14, 0.64))
    with livery((cloth, SHELL), (trim, {ICE: TRIM, LIME: TRIM})):
        jacket(cloth, trim)
    with livery((hard, {HELMET: HEADWEAR, BRIM: HEADWEAR}), (trim, {ICE: TRIM, LIME: TRIM}), (bib, CAPS)):
        helmet(hard, trim, visor)
        headwear(bib)
    with livery((bib, CANVAS)):
        seat(bib)
    pack(bib, trim, hard)
    daypack(bib, trim, hard)
    hip(bib, trim, hard)
    for s, suffix in SIDES:
        hands(trim, hard, s, suffix)
        boots(hard, s, suffix)
        for sleeve in (False, True):
            panel = Panel(("Sleeve" if sleeve else "Trouser") + suffix, fabric if sleeve else canvas)
            with livery((panel, SHELL if sleeve else CANVAS)):
                limb(panel, s, suffix, sleeve)
            panel.build(rig)
        ski = Panel("Ski" + suffix, hardware)
        with livery((ski, {NAVY: SKIS, ORANGE: JACKET, LIME: TRIM, ICE: TRIM})):
            blade(ski, s, suffix)
        ski.build(rig)
    for panel in (cloth, bib, trim, hard, visor):
        panel.build(rig)
        for part in panel.parts.values():
            part.build(rig)
    bpy.context.view_layer.update()
    shade_contacts(list(rig.children), radius=0.053)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.color_type = "VERTEX"
            view.overlay.show_overlays = False
            view.region_3d.view_location = (0, 0, 1)
            view.region_3d.view_distance = 3.6
    SOURCE.parent.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


# Lower levels of detail for distant riders, each one skinned mesh with one material.
# The cloth shape keys and fabric UVs are left out: neither reads at that distance.
LEVELS = {"Level1": 18000, "Level2": 4000}
# Collapsing thin round parts breaks them apart. The pole shafts and baskets decimate
# at this share of the rate of the rest, so they stay whole in the outline.
POLE_RATE = 0.15
# Collapsing the long flat skis pulls their tips and tails in. They decimate at this share.
SKI_RATE = 0.3


def face_colours(mesh):
    rgba = np.empty(len(mesh.loops) * 4, dtype=np.float32)
    mesh.color_attributes["Pigment"].data.foreach_get("color", rgba)
    rgba = rgba.reshape(-1, 4)
    starts = np.array([p.loop_start for p in mesh.polygons])
    counts = np.array([p.loop_total for p in mesh.polygons])
    means = np.add.reduceat(rgba[:, :3], starts) / counts[:, None]
    return rgba, means, rgba[starts, 3]


def carry_slots(source, target):
    """Gives each reduced face the slot of the original face under it that it looks most like.

    The reduced faces keep the averaged pigment of the faces they replace, so of the
    original faces within reach, the closest in colour is the one the face shows.
    """
    tree = BVHTree.FromPolygons([v.co for v in source.vertices], [p.vertices for p in source.polygons])
    _, pigments, codes = face_colours(source)
    rgba, shown, _ = face_colours(target)
    for poly, colour in zip(target.polygons, shown):
        centre = poly.center
        reach = max((target.vertices[v].co - centre).length for v in poly.vertices)
        near = {hit[2] for hit in tree.find_nearest_range(centre, reach)}
        near.add(tree.find_nearest(centre)[2])
        near = list(near)
        best = near[int(np.argmin(np.sum((pigments[near] - colour) ** 2, axis=1)))]
        rgba[poly.loop_start : poly.loop_start + poly.loop_total, 3] = codes[best]
    target.color_attributes["Pigment"].data.foreach_set("color", rgba.ravel())


def levels(rig):
    for obj in [o for o in bpy.data.objects if o.name.split("-")[0] in LEVELS]:
        bpy.data.objects.remove(obj)
    full = [o for o in rig.children if o.type == "MESH"]
    groups = {}
    for obj in full:
        groups.setdefault(obj.name.partition("-")[2], []).append(obj)
    triangles = lambda objects: sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons)
    # A level's budget is for a rider in the default outfit, as before the variants (#165).
    worn = triangles(groups[""] + groups["helmet"] + groups["vest"])
    paint_only = material("Rider", 0.6)
    for level, target in LEVELS.items():
        # Each part reduces on its own, at the rate of the whole, so a rider at a distance
        # wears the same parts as up close and no part borrows another's faces.
        for part_name, objects in groups.items():
            name = level + ("-" + part_name if part_name else "")
            reduce_part(objects, name, target * triangles(objects) / worn, paint_only)


def reduce_part(objects, name, target, paint_only):
    parts = []
    for obj in objects:
        part = obj.copy()
        part.data = obj.data.copy()
        bpy.context.collection.objects.link(part)
        if part.data.shape_keys:
            part.shape_key_clear()
        while part.data.uv_layers:
            part.data.uv_layers.remove(part.data.uv_layers[0])
        part.data.materials.clear()
        part.data.materials.append(paint_only)
        grips = {g.index for g in part.vertex_groups if g.name.startswith("Grip")}
        pole = obj.name == "Equipment"
        whole = SKI_RATE if obj.name.startswith("Ski") else 1
        rates = [
            whole * (1 - (1 - POLE_RATE) * min(1, sum(g.weight for g in v.groups if g.group in grips) if pole else 0))
            for v in part.data.vertices
        ]
        reduce = part.vertex_groups.new(name="Reduce")
        for i, rate in enumerate(rates):
            reduce.add([i], rate, "REPLACE")
        parts.append(part)
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    merged = parts[0]
    merged.name = merged.data.name = name
    # Collapsing averages corner colours, which would blend slot codes into other slots.
    # Keep the full mesh to give every reduced face the slot of the nearest original face.
    full_detail = merged.data.copy()
    merged.data.calc_loop_triangles()
    decimate = merged.modifiers.new("Distance", "DECIMATE")
    decimate.ratio = min(1, target / len(merged.data.loop_triangles))
    decimate.use_collapse_triangulate = True
    decimate.vertex_group = "Reduce"
    bpy.ops.object.modifier_move_to_index(modifier=decimate.name, index=0)
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    merged.vertex_groups.remove(merged.vertex_groups["Reduce"])
    # Collapsing can leave degenerate faces. Drop them so the export stays valid.
    merged.data.validate(clean_customdata=False)
    carry_slots(full_detail, merged.data)
    bpy.data.meshes.remove(full_detail)
    merged.data.calc_loop_triangles()
    print(f"{name}: {len(merged.data.loop_triangles)} triangles")


def colour_alpha():
    """Exports the Pigment alpha, which holds the livery slots, with COLOR_0.

    The glTF exporter drops vertex-colour alpha that the node tree does not use. With no
    colour node in a material it exports the active colour attribute whole, as RGBA. Base
    colour white keeps the pigment exactly as painted. The saved scene keeps its nodes.
    """
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        tree = mat.node_tree
        for node in [n for n in tree.nodes if n.type == "VERTEX_COLOR"]:
            tree.nodes.remove(node)
        bsdf = tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Re-export an edited Blender scene")
    argv = sys.argv[1:] if not bpy.app.binary_path else []
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else argv)
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    else:
        construct()
    levels(bpy.data.objects["Skier"])
    colour_alpha()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    raw = SOURCE.with_name("skier-export.glb")
    raw.parent.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=str(raw),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_animations=False,
        export_yup=True,
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_rest_position_armature=True,
    )
    if "FINISHED" not in result:
        raise RuntimeError("GLB export failed")
    pack_model(raw, OUTPUT, skinned=True)


if __name__ == "__main__":
    main()
