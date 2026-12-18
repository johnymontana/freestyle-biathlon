"""Shared Blender finishing steps for the Glacier Rush model libraries."""

import subprocess
from math import cos, sin, sqrt
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def pack_model(raw, output, *, skinned=False):
    """Compress without simplifying or merging named pivots and materials."""
    pack = Path(__file__).resolve().parents[1] / ".cache-assets/tools/node_modules/gltfpack/cli.js"
    # Float UVs preserve the out-of-range forest tags and animal ring grid.
    # Keep extra precision on the skier for morph normals, paint and fabric UVs.
    flags = ["-cc", "-kn", "-km", "-ke", "-kv", "-vpf", "-vtf", "-vp", "16"]
    if skinned:
        flags.extend(["-vnf", "-vt", "16", "-vn", "16", "-vc", "16"])
    subprocess.run(["node", str(pack), "-i", str(raw), "-o", str(output), *flags], check=True)


def shade_contacts(objects, radius, strength=0.68):
    """Cast cosine-weighted rays within one assembly, in its parent's space."""
    points, triangles, normals = [], [], []
    for obj in objects:
        mesh = obj.data
        start = len(points)
        transform = obj.matrix_local
        normal_matrix = transform.to_3x3().inverted_safe().transposed()
        points.extend(transform @ v.co for v in mesh.vertices)
        normals.extend((normal_matrix @ v.normal).normalized() for v in mesh.vertices)
        triangles.extend(tuple(start + k for k in tri.vertices) for tri in mesh.loop_triangles)
    tree = BVHTree.FromPolygons(points, triangles, all_triangles=True)

    # A fixed spherical Fibonacci lattice keeps the bake repeatable, including
    # at doubled UV seams. Fade blockers with distance to avoid hard outlines.
    directions = []
    for i in range(40):
        z = (i + 0.5) / 20 - 1
        r = sqrt(1 - z * z)
        directions.append(Vector((r * cos(i * 2.39996), r * sin(i * 2.39996), z)))

    gain = np.ones(len(points), dtype=np.float32)
    for i, (p, normal) in enumerate(zip(points, normals)):
        origin = p + normal * (radius * 0.014)
        blocked = 0
        for direction in directions:
            weight = normal.dot(direction)
            if weight > 0:
                distance = tree.ray_cast(origin, direction, radius)[3]
                if distance is not None:
                    blocked += weight * (1 - distance / radius)
        gain[i] -= strength * min(1, blocked / 10)

    start = 0
    for obj in objects:
        mesh = obj.data
        pigment = mesh.color_attributes["Pigment"]
        light = gain[start : start + len(mesh.vertices)]
        if pigment.domain == "CORNER":
            corners = np.empty(len(mesh.loops), dtype=np.int32)
            mesh.loops.foreach_get("vertex_index", corners)
            light = light[corners]
        rgba = np.empty(len(light) * 4, dtype=np.float32)
        pigment.data.foreach_get("color", rgba)
        rgba.reshape(-1, 4)[:, :3] *= light[:, None]
        pigment.data.foreach_set("color", rgba)
        start += len(mesh.vertices)
