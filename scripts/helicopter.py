"""Build Glacier Rush's mountain helicopter in Blender 4.5.

From a fresh checkout with bpy 4.5.4, run:
.cache-assets/blender/bin/python scripts/helicopter.py

Move .cache-assets/helicopter.blend aside before rebuilding, or use
--source .cache-assets/helicopter.blend to export an edited scene.
Both commands write src/assets/models/helicopter.glb.
"""

import argparse
import sys
from math import pi, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".cache-assets/helicopter.blend"
OUTPUT = ROOT / "src/assets/models/helicopter.glb"
sys.path.insert(0, str(ROOT / "scripts"))
from skier import Panel, material, SIDES, INK, MID, NAVY, STEEL, LIME, X, Y, Z, ZERO

ORANGE, IVORY, RED = 0xFF560F, 0xFFF2CF, 0xAF290E
RUBBER, GRAPHITE, GLASS = 0x101822, 0x2C3847, 0x5998B2
AFT = Matrix.Rotation(pi / 2, 3, "X")
RIGHT = Matrix.Rotation(-pi / 2, 3, "Z")


def xyz(p):
    # Model in game metres and axes. Blender uses +Z up, +Y forward.
    return p[0], -p[2], p[1]


def anchor(name, at, mesh=None):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = xyz(at)
    obj.empty_display_size = 0.06
    return obj


class Part(Panel):
    """Reuse the skier's painted lofts and tubing, with a rigid object pivot."""

    def vertex(self, p, weights=None, shade=1):
        self.points.append(xyz(p))
        self.shade.append(shade)
        return len(self.points) - 1

    def tube(self, tint, radius, *points):
        self.cord(None, tint, list(map(Vector, points)), radius, n=8)

    def block(self, tint, center, size, rot=None):
        self.pad(None, tint, Vector(center), size, rot)

    def build(self, pivot=ZERO):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.materials.append(self.material)
        colors = mesh.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="CORNER")
        colors.data.foreach_set("color", self.pigment)
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) == 4
        mesh.update()
        return anchor(self.name, pivot, mesh)


def cabin(shell, glass, trim):
    # Cross sections around the cabin from nose to tail and back. The upper
    # rims sweep aft to form the windshield. Leave the centre pane undivided.
    outline = [
        (0, -1), (.34, -.986), (.62, -.941), (.8, -.862), (.92, -.742),
        (.985, -.605), (1, -.435), (1, -.245), (1, -.14), (1, .16),
        (.98, .38), (.94, .5), (.82, .68), (.62, .83), (.34, .952), (0, 1)
    ]
    outline += [(-x, z) for x, z in outline[-2:0:-1]]
    # Height, half-width, nose, tail, finish up to the next rim.
    profile = [
        (.54, .47, -1.46, 1.0, GRAPHITE),
        (.60, .68, -1.87, 1.31, RED),
        (.76, .84, -2.2, 1.57, ORANGE),
        (.93, .91, -2.43, 1.73, ORANGE),
        (1.04, .94, -2.52, 1.84, IVORY),
        (1.09, .95, -2.54, 1.88, NAVY),
        (1.16, .96, -2.54, 1.94, IVORY),
        (1.30, .97, -2.47, 2.08, IVORY),
        (1.40, .97, -2.39, 2.16, GLASS),
        (1.72, .95, -2.13, 2.24, GLASS),
        (1.98, .91, -1.85, 1.95, GLASS),
        (2.12, .86, -1.63, 1.63, IVORY),
        (2.18, .80, -1.47, 1.48, ORANGE),
        (2.27, .66, -1.23, 1.25, ORANGE),
        (2.31, .51, -.95, 1.06, ORANGE),
    ]
    rims = [[Vector((x * w, y, (front + aft + z * (aft - front)) / 2))
             for x, z in outline] for y, w, front, aft, _ in profile]
    nose = Part("AntiGlare", material("Matte", .9))
    rows = [[shell.vertex(p) for p in rim] for rim in rims]
    panes = [[glass.vertex(p) for p in rim] for rim in rims[8:12]]
    shell.face(rows[0], GRAPHITE)
    shell.face(rows[-1][::-1], ORANGE)
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(len(a)):
            k = (i + 1) % len(a)
            side = min(i, len(a) - 1 - i)
            color = profile[j][4]
            if color == GLASS and side < 11:
                u, v = panes[j - 8:j - 6]
                glass.face((u[i], v[i], v[k], u[k]), GLASS)
                continue
            if color == GLASS:
                color = ORANGE
            if side < 4 and 6 <= j < 8:
                points = [rims[j][i], rims[j + 1][i], rims[j + 1][k], rims[j][k]]
                nose.face([nose.vertex(p) for p in points], GRAPHITE)
                continue
            shell.face((a[i], b[i], b[k], a[k]), color)
    nose.material.use_backface_culling = False
    nose.build()
    for j in (8, 11):
        trim.tube(RUBBER, .029, *rims[j][-11:], *rims[j][:12])
    for s, _ in SIDES:
        for i in (4, 7, 11):
            path = [rim[s * i] for rim in rims[8:12]]
            trim.tube(RUBBER, .052, *path)
            shell.tube(IVORY, .036, *(p + X * s * .035 for p in path))
        # Door gaskets, handles and steps.
        trim.tube(NAVY, .011, *(r[s * 7] for r in rims[8:3:-1]),
                  *rims[3][s * 7:s * 11:s], *(r[s * 11] for r in rims[3:9]))
        for z in (-1.04, .47):
            trim.block(GRAPHITE, (s * .967, 1.235, z), (.05, .066, .22))
            shell.block(STEEL, (s * .996, 1.24, z), (.03, .026, .15))
        trim.tube(STEEL, .026, (s * .65, .66, -.93), (s * 1.04, .46, -.89),
                  (s * 1.04, .46, -.02), (s * .65, .66, .02))


def cockpit(trim, shell):
    anchor("PilotEye", (0, 1.82, -.62))
    seat = Part("PilotSeat", material("Upholstery", .82))
    seat.block(INK, (0, .83, -.58), (.39, .45, .38))
    seat.block(MID, (0, 1.02, -.57), (.52, .13, .57))
    seat.block(NAVY, (0, 1.36, -.29), (.52, .76, .16), Matrix.Rotation(.1, 3, "X"))
    seat.block(GRAPHITE, (0, 1.78, -.24), (.33, .24, .17))
    seat.block(NAVY, (0, 1.02, .66), (1.44, .18, .57))
    seat.block(MID, (0, 1.31, .99), (1.37, .75, .18))
    for s, _ in SIDES:
        seat.tube(ORANGE, .021, (s * .16, 1.05, -.39), (s * .18, 1.7, -.41),
                  (s * .14, 1.73, -.26))
        seat.block(INK, (s * .4, 1.71, .97), (.34, .24, .17))
    seat.build()
    trim.block(GRAPHITE, (0, .70, -.19), (1.46, .10, 2.96))
    trim.block(INK, (0, .89, -1.76), (.54, .4, .39))
    tilt = Matrix.Rotation(-.37, 3, "X")
    center = Vector((0, 1.28, -1.59))
    trim.block(RUBBER, center - tilt @ Z * .13, (1.25, .52, .23), tilt)
    # Shallow bezel behind the live instrument display.
    trim.loft(None, MID, [(-.023, .533, .195), (-.006, .533, .195)], center, tilt @ AFT,
              n=16, square=.09)
    # Center of a 1.02 × 0.36 m screen. Local +Z faces the pilot.
    panel = anchor("InstrumentPanel", center)
    panel.rotation_euler.x = -.37
    for s, _ in SIDES:
        for y, tint in ((.12, LIME), (.045, STEEL), (-.03, ORANGE), (-.105, STEEL)):
            pos = center + tilt @ Vector((s * .557, y, -.03))
            trim.tube(tint, .022, pos, pos + tilt @ Z * .048)
        # Rudder pedals.
        trim.block(MID, (s * .17, .87, -1.37), (.2, .055, .14), tilt)
    trim.tube(STEEL, .025, (0, .74, -.99), (0, .99, -1.04), (0, 1.14, -.94))
    trim.tube(RUBBER, .036, (0, 1.12, -.95), (0, 1.26, -.99))
    shell.block(ORANGE, (0, 1.257, -.977), (.064, .033, .071))
    trim.tube(GRAPHITE, .029, (-.33, .75, -.35), (-.33, 1.04, -.85))
    trim.tube(INK, .043, (-.33, 1.04, -.85), (-.33, 1.115, -.99))


def gear(trim):
    skids = Part("Skids", trim.material)
    for s, suffix in SIDES:
        x = s * 1.0
        # Flat runners start and end at the four contact markers. The
        # upturned nose of each ski is clear of the snow.
        anchor("SkidFront" + suffix, (x, 0, -1.5))
        anchor("SkidRear" + suffix, (x, 0, 1.5))
        skids.loft(None, GRAPHITE, [(-1.5, .05, .05), (1.5, .05, .05)],
                   Vector((x, .05, 0)), AFT, 12)
        skids.tube(GRAPHITE, .05, (x, .05, -1.5), (x, .067, -1.68),
                   (x, .126, -1.82), (x, .24, -1.94))
        skids.tube(ORANGE, .053, (x, .19, -1.89), (x, .24, -1.94))
        for z in (-.96, .96):
            trim.tube(NAVY, .057, (x, .06, z), (x, .21, z), (s * .79, .53, z),
                      (s * .67, .61, z), (s * .38, .66, z))
            skids.block(MID, (x, .087, z), (.135, .102, .21))
            skids.block(STEEL, (x, .114, z), (.14, .06, .088))
    skids.build()


def basket(trim):
    rack = Part("SkiBasket", trim.material)
    for z in (-.1, 1.17):
        rack.tube(GRAPHITE, .034, (.66, .82, z), (1.34, .72, z), (1, .073, z * .7 + .16))
    for x in (1.01, 1.38):
        for y in (.75, .99):
            rack.tube(STEEL, .024, (x, y, -.38), (x, y, 1.53))
        for i in range(11):
            z = -.38 + .19 * i
            rack.tube(MID, .013, (x, .99, z), (x, .75, z))
    for z in (-.38, 1.53):
        for y in (.75, .99):
            rack.tube(MID, .025, (1.01, y, z), (1.38, y, z))
    rack.block(GRAPHITE, (1.19, .77, .58), (.36, .056, 1.9))
    # Curled tips, painted bases, toe and heel pieces and two hold-downs.
    for x, color in ((1.11, ORANGE), (1.27, LIME)):
        for y in (.82, .9):
            rack.loft(None, lambda i, j: color if j in (0, 4, 5) else IVORY if j in (1, 3) else NAVY,
                      [(-.34, .05, .016), (-.19, .061, .016), (-.1, .059, .016),
                       (1.21, .05, .016), (1.31, .055, .016), (1.51, .067, .016, -.025),
                       (1.73, .058, .016, -.18)], Vector((x, y, 0)), AFT, n=8, square=.22)
        for z in (.37, .74):
            rack.block(GRAPHITE, (x, .97, z), (.098, .115, .15))
            rack.block(color, (x, 1.02, z), (.081, .042, .12))
    for z in (.02, 1.16):
        rack.tube(ORANGE, .023, (1.01, .77, z), (1.03, .99, z),
                  (1.38, .99, z), (1.38, .77, z))
    rack.build()


def turbine(shell, trim):
    shell.loft(None, ORANGE, [(-.86, .32, .09), (-.53, .46, .23),
                              (.18, .62, .36), (.97, .51, .31), (1.5, .33, .14)],
               Y * 2.27, AFT, n=20, square=.72)
    for s, _ in SIDES:
        trim.block(NAVY, (s * .48, 2.37, .38), (.32, .22, .89))
        for i in range(8):
            trim.block(MID, (s * .634, 2.37, .07 + i * .09), (.034, .183, .04),
                       Matrix.Rotation(.22, 3, "X"))
        # Exhausts over the tail boom.
        base = Vector((s * .305, 2.38, 0))
        trim.loft(None, STEEL, [(1, .169, .16), (1.41, .159, .14, -.04),
                                (1.55, .136, .129, -.063)], base, AFT, n=16)
        trim.loft(None, INK, [(1.54, .116, .11), (1.558, .116, .11)], base + Y * .063, AFT, n=16)
        trim.tube(STEEL, .024, (s * .28, 2.55, .07), (s * .12, 2.95, .07))
    trim.loft(None, lambda i, j: (NAVY, STEEL, MID, NAVY, STEEL)[j],
              [(2.48, .32, .32), (2.67, .25, .25), (2.75, .16, .16),
               (2.86, .16, .16), (2.93, .095, .095), (3.12, .095, .095)], n=16)


def tail(shell, trim):
    # A tapered boom, interrupted by two ivory bands and a dark stripe.
    bands = [1.61, 2.4, 3.15, 3.33, 3.68, 4.27, 6.1, 6.57]
    scheme = [ORANGE, ORANGE, IVORY, NAVY, IVORY, ORANGE, RED]
    shell.loft(None, lambda i, j: scheme[j],
               [(z, .56 - .064 * z, .6 - .068 * z, -1.59 - .075 * z) for z in bands],
               ZERO, AFT, n=16, square=.82)
    trim.tube(NAVY, .025, (0, 2.11, 2.16), (0, 2.22, 6.48))
    shell.loft(None, lambda i, j: (NAVY, ORANGE, ORANGE, IVORY, NAVY, ORANGE)[j],
               [(1.2, .055, .13, 6.68), (1.34, .064, .18, 6.62),
                (2.07, .13, .46, 6.32), (2.66, .083, .34, 6.55),
                (2.8, .074, .313, 6.6), (2.92, .068, .29, 6.64),
                (3.08, .053, .23, 6.7)], n=12)
    trim.tube(GRAPHITE, .115, (-.13, 2.08, 6.52), (.35, 2.08, 6.52))
    for s, _ in SIDES:
        shell.loft(None, lambda i, j: (IVORY, NAVY, ORANGE)[j],
                   [(0, .08, .31), (.82, .051, .23, .09),
                    (1, .046, .21, .11), (1.14, .036, .18, .15)],
                   Vector((0, 1.95, 4.96)), Matrix.Rotation(-s * pi / 2, 3, "Z"), n=12)
    # glTF uses a constant emission factor per material. Vertex colours
    # alone cannot distinguish red and green when the lights are lit.
    for name, color, centers in [
        ("PortAndBeacon", (1, .01, .02), [(-1.14, 1.95, 5.11), (0, 3.1, 6.72)]),
        ("Starboard", (.01, 1, .2), [(1.14, 1.95, 5.11)]),
        ("TailLight", (1, 1, 1), [(0, 1.24, 6.8)]),
    ]:
        lamps = Part(name, material(name, .22))
        bsdf = lamps.material.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
        bsdf.inputs["Emission Strength"].default_value = 1.6
        for center in centers:
            lamps.block(NAVY, center, (.103, .094, .13))
        lamps.build()


def rotors(finish):
    for main in (True, False):
        if main:
            rotor = Part("MainRotor", finish)
            pivot, frame, count = (0, 3.14, 0), Matrix.Identity(3), 3
            radii = [.34, .69, 1.28, 4.63, 4.78, 4.94, 5.249]
            width, thickness, hub = .145, .026, .18
        else:
            rotor = Part("TailRotor", finish)
            pivot, frame, count = (.36, 2.08, 6.52), RIGHT, 2
            radii = [.08, .17, .29, .61, .67, .75, .879]
            width, thickness, hub = .063, .012, .083
        rotor.loft(None, MID, [(-hub / 2, hub, hub), (hub / 2, hub, hub),
                               (hub * .79, hub * .68, hub * .68)], ZERO, frame, n=16)
        for i in range(count):
            axis = frame @ Matrix.Rotation(tau * i / count + .35, 3, "Y") @ RIGHT
            rotor.tube(STEEL, hub * .37, ZERO, axis @ Y * radii[1])
            section = [(r, thickness, width * chord) for r, chord in
                       zip(radii, (.47, .71, 1, .96, .9, .86, .67))]
            rotor.loft(None, lambda k, j: (MID, RUBBER, GRAPHITE, IVORY, NAVY, ORANGE)[j],
                       section, ZERO, axis, n=8)
        rotor.build(pivot)


def construct():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shell = Part("Cabin", material("Enamel", .32, .14))
    shell.material.use_backface_culling = False  # Visible from the seat as well.
    trim = Part("Hardware", material("Fittings", .38, .23))
    glass = Part("Windows", material("Glazing", .13, .23))
    # Exterior tint, unobstructed view from inside via backface culling.
    glass.material.surface_render_method = "BLENDED"
    glass.material.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = .43
    cabin(shell, glass, trim)
    cockpit(trim, shell)
    gear(trim)
    basket(trim)
    turbine(shell, trim)
    tail(shell, trim)
    rotors(trim.material)
    for part in (shell, trim, glass):
        part.build()
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.shading.color_type = "VERTEX"
            view.overlay.show_overlays = False
            view.region_3d.view_location = (0, -1.3, 1.5)
            view.region_3d.view_distance = 11
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Export an edited helicopter .blend")
    argv = sys.argv[1:] if not bpy.app.binary_path else []
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else argv)
    if args.source:
        bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve()))
    elif SOURCE.exists():
        parser.error(f"Move {SOURCE} aside before rebuilding, or export it with --source")
    else:
        construct()
    if "MainRotor" not in bpy.context.scene.objects:
        parser.error("Expected the Glacier Rush helicopter scene")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT), export_format="GLB", export_vertex_color="ACTIVE",
        export_yup=True, export_animations=False,
    )
    if "FINISHED" not in result:
        raise RuntimeError("GLB export failed")


if __name__ == "__main__":
    main()
