"""Build Glacier Rush's mountain helicopter in Blender 4.5.

From a fresh checkout with bpy 4.5.4, run:
.cache-assets/blender/bin/python scripts/helicopter.py

Move .cache-assets/helicopter.blend aside before rebuilding, or use
--source .cache-assets/helicopter.blend to export an edited scene.
Both commands write src/assets/models/helicopter.glb.
"""

import argparse
import sys
from math import asin, cos, pi, sin, tau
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
FROST, HIVIS = 0xB9DDE8, 0xFF7A00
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

    def strokes(self, tint, lines, width, place):
        """Flat lettering: lines of (u, v) in letter space, laid on a surface by place(u, v)."""
        for line in lines:
            for a, b in zip(line, line[1:]):
                a, b = Vector(a), Vector(b)
                along = (b - a).normalized()
                side = Vector((-along.y, along.x)) * width / 2
                # Overrun each end by half the width, so corners join, and follow the curve.
                a, b = a - along * width / 2, b + along * width / 2
                steps = max(1, round((b - a).length / .07))
                rows = [[self.vertex(place(*(a.lerp(b, k / steps) + way))) for way in (side, -side)]
                        for k in range(steps + 1)]
                for p, q in zip(rows, rows[1:]):
                    self.face((p[0], p[1], q[1], q[0]), tint)

    def build(self, pivot=ZERO, placed=False, glazing=None):
        """The object's origin is the pivot. Points are drawn around it, or in the aircraft's space
        when placed. Glazing is a second part whose faces join this one under its own material."""
        origin = Vector(xyz(pivot))
        points, faces, pigment = self.points, self.faces, self.pigment
        if glazing:
            start = len(points)
            points = points + glazing.points
            faces = faces + [tuple(i + start for i in face) for face in glazing.faces]
            pigment = pigment + glazing.pigment
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([Vector(p) - origin for p in points] if placed else points, [], faces)
        mesh.materials.append(self.material)
        if glazing:
            mesh.materials.append(glazing.material)
            for face in mesh.polygons[len(self.faces):]:
                face.material_index = 1
        colors = mesh.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="CORNER")
        colors.data.foreach_set("color", pigment)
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
    # The rear doors slide aft. Each is the cabin's own faces inside its gasket, with its window.
    doors = {s: (Part("Door" + suffix, shell.material), Part("DoorGlass" + suffix, glass.material))
             for s, suffix in SIDES}
    rows = [[shell.vertex(p) for p in rim] for rim in rims]
    panes = [[glass.vertex(p) for p in rim] for rim in rims[8:12]]
    shell.face(rows[0], GRAPHITE)
    shell.face(rows[-1][::-1], ORANGE)
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for i in range(len(a)):
            k = (i + 1) % len(a)
            side = min(i, len(a) - 1 - i)
            color = profile[j][4]
            door = doors[1 if i < 16 else -1] if 7 <= side < 11 and 3 <= j < 11 else None
            if door:
                rim, tint = rims[j:j + 2], color
                if color == GLASS and j == 8:
                    tint = FROST
                part = door[color == GLASS]
                part.face([part.vertex(p) for p in (rim[0][i], rim[1][i], rim[1][k], rim[0][k])], tint)
                continue
            if color == GLASS and side < 11:
                u, v = panes[j - 8:j - 6]
                # Frost along the foot of the lower windows.
                glass.face((u[i], v[i], v[k], u[k]), FROST if j == 8 and side >= 4 else GLASS)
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
        door, window = doors[s]
        for z, frame, grip in ((-1.04, trim, shell), (.47, door, door)):
            frame.block(GRAPHITE, (s * .967, 1.235, z), (.05, .066, .22))
            grip.block(STEEL, (s * .996, 1.24, z), (.03, .026, .15))

        # The company mark on the ivory band: three summits, ahead of the handle.
        def belt(u, v, s=s):
            low, high = rims[6:8]
            y = 1.28 + v
            t = (y - low[0].y) / (high[0].y - low[0].y)
            z = .02 + u * -s
            ring = [low[s * i].lerp(high[s * i], t) for i in range(7, 12)]
            a, b = next((a, b) for a, b in zip(ring, ring[1:]) if a.z <= z <= b.z)
            p = a.lerp(b, (z - a.z) / (b.z - a.z))
            return p + X * s * .006

        door.strokes(NAVY, [[(-.2, -.07), (-.1, .04), (-.05, -.01), (.03, .08), (.17, -.07)]], .026, belt)
        door.strokes(ORANGE, [[(-.2, -.1), (.17, -.1)]], .018, belt)
        door.build((s * .95, 1.5, .1), placed=True, glazing=window)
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
    for s, suffix in SIDES:
        for y, tint in ((.12, LIME), (.045, STEEL), (-.03, ORANGE), (-.105, STEEL)):
            pos = center + tilt @ Vector((s * .557, y, -.03))
            trim.tube(tint, .022, pos, pos + tilt @ Z * .048)
        # Rudder pedals.
        pedal = Part("Pedal" + suffix, trim.material)
        pedal.block(MID, (s * .17, .87, -1.37), (.2, .055, .14), tilt)
        pedal.tube(STEEL, .016, (s * .17, .75, -1.44), (s * .17, .87, -1.39))
        pedal.build((s * .17, .75, -1.44), placed=True)
    stick = Part("Cyclic", trim.material)
    stick.tube(STEEL, .025, (0, .74, -.99), (0, .99, -1.04), (0, 1.14, -.94))
    stick.tube(RUBBER, .036, (0, 1.12, -.95), (0, 1.26, -.99))
    stick.block(ORANGE, (0, 1.257, -.977), (.064, .033, .071))
    stick.build((0, .74, -.99), placed=True)
    lever = Part("Collective", trim.material)
    lever.tube(GRAPHITE, .029, (-.33, .75, -.35), (-.33, 1.04, -.85))
    lever.tube(INK, .043, (-.33, 1.04, -.85), (-.33, 1.115, -.99))
    lever.build((-.33, .75, -.35), placed=True)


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
        # Bear paws spread the load on snow. Their soles stay above the runners' contact line.
        skids.loft(None, lambda i, j: (GRAPHITE, NAVY, GRAPHITE)[j],
                   [(-.012, .15, .3), (-.008, .17, .33), (.008, .17, .33), (.012, .15, .3)],
                   Vector((x, .036, 1.02)), None, 12, .55)
    skids.build()


def fittings(trim):
    """Mountain kit: a pitot tube, wire cutters over the windshield and the landing light."""
    trim.tube(STEEL, .014, (.52, .86, -2.22), (.52, .84, -2.44), (.52, .84, -2.72))
    trim.tube(GRAPHITE, .02, (.52, .84, -2.44), (.52, .84, -2.56))
    trim.loft(None, GRAPHITE, [(0, .018, .15), (.17, .015, .1, -.07), (.31, .008, .03, -.17)],
              Vector((0, 2.27, -1.02)), None, 8)
    trim.tube(STEEL, .009, (0, 2.36, -1.19), (0, 2.57, -1.225))
    trim.loft(None, GRAPHITE, [(0, .016, .12), (-.14, .012, .07, -.05), (-.24, .007, .025, -.11)],
              Vector((0, .6, -1.86)), None, 8)
    trim.loft(None, GRAPHITE, [(-.075, .12, .12), (.02, .135, .135), (.075, .12, .12)],
              Vector((0, .5, -1.32)), None, 14)


def registration(shell):
    """NGR13 along both sides of the boom, read from the ground. A US mark needs a digit right
    after its N, so no real aircraft can carry this one."""
    glyphs = {
        "N": [[(0, 0), (0, 1), (.62, 0), (.62, 1)]],
        "1": [[(.12, .78), (.36, 1), (.36, 0)]],
        "3": [[(0, 1), (.6, 1), (.24, .57), (.6, .4), (.56, 0), (0, 0)]],
        "G": [[(.62, .82), (.5, 1), (.1, 1), (0, .8), (0, .2), (.1, 0), (.62, 0), (.62, .48), (.34, .48)]],
        "R": [[(0, 0), (0, 1), (.6, 1), (.6, .5), (0, .5)], [(.26, .5), (.62, 0)]],
    }
    size, step = .3, .2
    for s, _ in SIDES:
        def place(u, v, s=s):
            # Letters read toward the tail on the left and toward the nose on the right.
            z = 2.6 - s * (u - 2 * step - .09)
            wide, high, middle = .56 - .064 * z, .6 - .068 * z, 1.59 + .075 * z
            # The boom's own section: a sixteen-sided superellipse.
            t = min(.98, abs(v) / high)
            a = asin(t ** (1 / .82))
            k = int(a / (tau / 16))
            y0, y1 = (sin(n * tau / 16) ** .82 for n in (k, k + 1))
            x0, x1 = (cos(n * tau / 16) ** .82 if n < 4 else 0 for n in (k, k + 1))
            x = x0 + (x1 - x0) * (t - y0) / (y1 - y0)
            return Vector((s * (wide * x + .006), middle + v, z))

        for i, letter in enumerate("NGR13"):
            lines = [[(i * step + x * size * .88, (y - .5) * size) for x, y in line]
                     for line in glyphs[letter]]
            shell.strokes(IVORY, lines, .036, place)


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
        ("Strobe", (1, 1, 1), [(0, 3.0, 6.99)]),
    ]:
        lamps = Part(name, material(name, .22))
        bsdf = lamps.material.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
        bsdf.inputs["Emission Strength"].default_value = 1.6
        for center in centers:
            lamps.block(NAVY, center, (.103, .094, .13))
        lamps.build(centers[0] if name == "Strobe" else ZERO, placed=True)
    # The lens of the landing light, set in its housing under the nose.
    lens = Part("LandingLight", material("LandingLight", .12))
    bsdf = lens.material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value = (1, .93, .78, 1)
    bsdf.inputs["Emission Strength"].default_value = 1
    lens.loft(None, IVORY, [(-.028, .06, .06), (-.012, .096, .096), (.03, .1, .1)],
              Vector((0, .42, -1.32)), None, 14)
    lens.build((0, .42, -1.32), placed=True)


def rotors(finish):
    for main in (True, False):
        if main:
            rotor = Part("MainRotor", finish)
            pivot, frame, count = (0, 3.14, 0), Matrix.Identity(3), 3
            radii = [.34, .69, 1.28, 4.4, 4.55, 4.7, 5.249]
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
            rotor.loft(None, lambda k, j: (MID, RUBBER, GRAPHITE, IVORY, NAVY, HIVIS)[j],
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
    fittings(trim)
    registration(shell)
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
