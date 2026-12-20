"""Build Glacier Rush's race venue kit in Blender 4.5 (#168).

From a fresh checkout with bpy 4.5.4, run:
.cache-assets/blender/bin/python scripts/venue.py

Move .cache-assets/venue.blend aside before rebuilding, or use
--source .cache-assets/venue.blend to export an edited scene.
Both commands write src/assets/models/venue.glb.

Each piece is one mesh with one shared vertex-coloured material, modelled in
game metres around its placement point: x across the piste, y up and +z back
up the course, towards riders on their way down. src/venue.js instances the
pieces from course data. The kit carries no lettering, sponsor marks or
park-service insignia; the game draws its own banner text.
"""

import argparse
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".cache-assets/venue.blend"
RAW = ROOT / ".cache-assets/venue-raw.glb"
OUTPUT = ROOT / "src/assets/models/venue.glb"
sys.path.insert(0, str(ROOT / "scripts"))
from helicopter import Part  # noqa: E402
from model_export import pack_model  # noqa: E402
from skier import material, INK, NAVY, SLATE, STEEL, LIME, ICE  # noqa: E402

# The race palette the course already uses: navy boards, lime and cyan accents.
BOARD, CYAN, WHITE, TIMBER = 0x0C2240, 0x39EDFF, 0xF4F7FB, 0x6B4A2E
RUBBER, MAT = 0x1A1F29, 0x22324A
CROWD = (0x0077FF, 0xD6342C, 0xF2B818, 0x3AA655, 0x7B3FC4, 0x14B8C4, 0xE5489B, 0x111827, 0xF4F7FB)
# Pieces and the order src/venue.js expects; the test checks the GLB against it.
PIECES = (
    "StartHouse", "StartGate", "FinishArch", "TimingBoard", "Fence", "RangeMat",
    "TargetShelter", "Podium", "ForkSign", "SignShortcut", "SignAir", "SignSafe", "CrowdCard",
)


def post(part, tint, x, z, height, radius=0.06):
    part.tube(tint, radius, (x, 0, z), (x, height, z))


def start_house(p):
    # A timber hut on the side of the start, open towards the piste (-x).
    w, d, h = 3.2, 2.6, 2.5
    p.block(TIMBER, (0, 0.08, 0), (w, 0.16, d))
    for x, z in ((-w / 2, -d / 2), (-w / 2, d / 2), (w / 2, -d / 2), (w / 2, d / 2)):
        p.block(BOARD, (x, h / 2, z), (0.16, h, 0.16))
    p.block(BOARD, (w / 2, h / 2, 0), (0.08, h, d))  # Back wall.
    p.block(BOARD, (0, h / 2, d / 2), (w, h, 0.08))
    p.block(BOARD, (0, h / 2, -d / 2), (w, h, 0.08))
    p.block(LIME, (-w / 2, h - 0.2, 0), (0.1, 0.3, d + 0.1))  # Fascia stripe.
    p.block(WHITE, (0, h + 0.12, 0), (w + 0.5, 0.24, d + 0.5))  # Snow on the roof.
    p.block(INK, (0.2, 1.35, 0), (0.06, 0.7, 1.6))  # Clock face, unlit.
    p.block(CYAN, (0.14, 1.35, 0), (0.02, 0.5, 1.3))


def start_gate(p):
    # Two posts either side of a lane with the timing wand swung open, forward.
    for s in (-1, 1):
        post(p, NAVY, s * 0.75, 0, 1.05)
        p.block(LIME, (s * 0.75, 1.08, 0), (0.16, 0.1, 0.16))
    p.tube(WHITE, 0.025, (-0.75, 0.55, 0), (-0.75, 0.55, -0.7))


def finish_arch(p):
    # An inflatable arch over the whole piste, 22 m across and 7.8 m high, with a flat crown
    # that the game's finish banner hangs inside.
    span, height, r = 11, 7.8, 0.55
    points = []
    for i in range(25):
        a = pi * i / 24
        points.append((-cos(a) * span, sin(a) ** 0.4 * (height - r), 0))
    for j in range(len(points) - 1):
        tint = LIME if (j // 3) % 2 == 0 else BOARD
        p.cord(None, tint, [Vector(points[j]), Vector(points[j + 1])], r, n=10)
    for s in (-1, 1):
        p.block(BOARD, (s * span, 0.2, 0), (1.6, 0.4, 1.6))  # Ballast feet.


def timing_board(p):
    for s in (-1, 1):
        post(p, STEEL, s * 1.3, 0, 3.1, 0.07)
    p.block(BOARD, (0, 3.0, 0), (3.2, 1.6, 0.25))
    p.block(INK, (0, 3.05, 0.14), (2.9, 1.2, 0.04))
    for i, tint in enumerate((LIME, CYAN, WHITE)):
        p.block(tint, (-0.8 + i * 0.8, 3.3, 0.17), (0.5, 0.18, 0.02))


def fence(p):
    # A 4 m segment running along the course (z), netting between two rails.
    for z in (-2, 2):
        post(p, NAVY, 0, z, 1.15, 0.045)
    for y in (0.35, 1.05):
        p.tube(LIME if y > 1 else NAVY, 0.03, (0, y, -2), (0, y, 2))
    p.block(SLATE, (0, 0.7, 0), (0.03, 0.62, 3.9))


def range_mat(p):
    p.block(MAT, (0, 0.04, 0), (1.5, 0.08, 2.4))
    p.block(LIME, (0, 0.085, -1.1), (1.5, 0.01, 0.12))  # The firing line.
    for s in (-1, 1):
        p.block(CYAN, (s * 0.8, 0.12, 0), (0.06, 0.24, 2.4))  # Lane dividers.


def target_shelter(p):
    # A roofed frame around the target bank, 10 m across.
    for s in (-1, 1):
        p.block(BOARD, (s * 5.2, 1.9, 0), (0.3, 3.8, 1.4))
    p.block(BOARD, (0, 3.9, 0), (10.8, 0.25, 1.8))
    p.block(WHITE, (0, 4.08, 0), (11.0, 0.14, 2.0))
    p.block(LIME, (0, 3.7, 0.92), (10.4, 0.18, 0.04))
    p.block(BOARD, (0, 0.3, -0.5), (10.4, 0.6, 0.3))  # Berm board below the targets.


def podium(p):
    for x, height, tint in ((0, 0.9, LIME), (-1.5, 0.6, WHITE), (1.5, 0.4, CYAN)):
        p.block(BOARD, (x, height / 2, 0), (1.45, height, 1.2))
        p.block(tint, (x, height + 0.02, 0), (1.45, 0.04, 1.2))
        p.block(tint, (x, height * 0.55, 0.61), (0.5, 0.22, 0.02))


def fork_sign(p):
    post(p, STEEL, 0, 0, 2.6, 0.06)
    p.block(BOARD, (0, 2.1, 0.07), (1.4, 1.0, 0.08))
    p.block(WHITE, (0, 2.1, 0.03), (1.5, 1.1, 0.04))


def sign_shortcut(p):
    # A bent arrow: the faster line cuts the corner.
    p.block(LIME, (-0.15, 1.95, 0.13), (0.18, 0.55, 0.02))
    p.block(LIME, (0.08, 2.32, 0.13), (0.55, 0.18, 0.02), Matrix.Rotation(-0.6, 3, "Z"))
    p.block(LIME, (0.33, 2.38, 0.13), (0.25, 0.25, 0.02), Matrix.Rotation(pi / 4, 3, "Z"))


def sign_air(p):
    # A kicker and a rising arc.
    p.block(CYAN, (-0.25, 1.82, 0.13), (0.6, 0.12, 0.02), Matrix.Rotation(0.35, 3, "Z"))
    for i in range(5):
        a = 0.3 + i * 0.28
        p.block(CYAN, (0.02 + 0.45 * sin(a), 1.95 + 0.4 * sin(a * 1.4), 0.13), (0.1, 0.1, 0.02))


def sign_safe(p):
    # Two parallel lines: steady ground.
    for x in (-0.15, 0.15):
        p.block(WHITE, (x, 2.1, 0.13), (0.1, 0.7, 0.02))
    p.block(LIME, (0, 1.72, 0.13), (0.6, 0.06, 0.02))


def crowd_card(p):
    # Five flat spectators on a stand, a cut-out facing the course (+x).
    p.block(BOARD, (0, 0.25, 0), (0.3, 0.5, 4.2))
    for i in range(5):
        z = -1.7 + i * 0.85
        height = 1.55 + 0.12 * ((i * 7) % 3)
        p.block(CROWD[i % len(CROWD)], (0.02, 0.5 + height * 0.32, z), (0.04, height * 0.6, 0.5))
        p.block(RUBBER, (0.02, 0.5 + height * 0.04, z), (0.04, height * 0.25, 0.42))
        head = (0.02, 0.5 + height * 0.7, z)
        p.block(CROWD[(i + 3) % len(CROWD)], head, (0.04, 0.26, 0.26))
        if i % 2:
            p.block(ICE, (0.04, 0.5 + height * 0.62, z + 0.32), (0.03, 0.5, 0.08))  # A raised arm.


BUILDERS = dict(zip(PIECES, (
    start_house, start_gate, finish_arch, timing_board, fence, range_mat, target_shelter,
    podium, fork_sign, sign_shortcut, sign_air, sign_safe, crowd_card,
)))


def construct():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    venue = material("Venue", 0.62)
    for i, name in enumerate(PIECES):
        part = Part(name, venue)
        BUILDERS[name](part)
        # Spread the pieces out in the saved scene; the game reads only their meshes.
        part.build(Vector((i * 14.0, 0, 0)))
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Export an edited venue .blend")
    argv = sys.argv[1:] if not bpy.app.binary_path else []
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else argv)
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    elif SOURCE.exists():
        parser.error(f"Move {SOURCE} aside before rebuilding, or export it with --source")
    else:
        construct()
    missing = [name for name in PIECES if name not in bpy.context.scene.objects]
    if missing:
        parser.error("Expected the Glacier Rush venue scene; missing " + ", ".join(missing))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=str(RAW), export_format="GLB", export_vertex_color="ACTIVE",
        export_yup=True, export_animations=False, export_normals=True,
    )
    if "FINISHED" not in result:
        raise RuntimeError("GLB export failed")
    pack_model(RAW, OUTPUT)
    RAW.unlink()


if __name__ == "__main__":
    main()
