"""Model the spitter's illuminated throat, attached to its animated jaw."""
from math import cos, sin, tau

import bpy
import numpy as np
from mathutils import Vector


def membrane():
    # Keep the branching surface detail shared across every pose. Generate a
    # periodic UV field so the texture stays continuous at the back seam.
    mat = bpy.data.materials.get("Venom")
    if mat:
        return mat
    h, w = 256, 512
    y, x = np.mgrid[0:h, 0:w]
    x = x / w * tau
    y = y / h
    fold = x + .19 * np.sin(y * 9 + x * 3) + .062 * np.sin(y * 21 - x * 6)
    veins = np.abs(np.sin(fold * 5 + .31 * np.cos(x * 13 + y * 18)))
    branches = np.abs(np.sin(fold * 17 - 21 * y + np.sin(x * 7 - y * 43)))
    pigment = np.clip(veins * 5, 0., 1.) * (.55 + .45 * np.clip(branches * 7, 0., 1.))
    grain = np.random.default_rng(3589).uniform(.92, 1, (h, w))
    strength = pigment * grain * np.sin(y * 2.98) ** .59
    rgba = np.stack((.09 + .85 * strength, .009 + .405 * strength ** 1.8,
                     .003 + .024 * strength ** 2, np.ones_like(x)), axis=-1)
    image = bpy.data.images.new("Venom", width=w, height=h, alpha=False)
    image.pixels.foreach_set(rgba.astype('f').ravel())
    image.update()
    image.pack()
    mat = bpy.data.materials.new("Venom")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    surface = nodes.get("Principled BSDF")
    surface.inputs["Roughness"].default_value = .29
    surface.inputs["Emission Strength"].default_value = 1.82
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    for target in ("Base Color", "Emission Color"):
        mat.node_tree.links.new(tex.outputs["Color"], surface.inputs[target])
    return mat


def throat(body, anchor, close_up):
    # The largest lobe hangs beneath the jaw. Smaller lobes fuse it into the
    # skin so the silhouette stays readable even when the head turns.
    parts = [body]
    for i, side in enumerate((0, -1, 1)):
        main = i == 0
        center = anchor + Vector((-.053 if main else -.107, side * .14, -.183 if main else -.112))
        radius = (.157, .174, .169) if main else (.094, .087, .13)
        steps = (48 if main else 28) if close_up else (16 if main else 10)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=steps, ring_count=steps//2, location=center)
        piece = bpy.context.object
        for v in piece.data.vertices:
            x, y, z = v.co
            bulge = 1 - .25*z + .052*sin(7*x + z*3)*cos(8*y + z)
            v.co = (radius[0]*x*bulge - .044*z, radius[1]*y*bulge, radius[2]*z)
        piece.data.materials.append(membrane())
        for poly in piece.data.polygons:
            poly.use_smooth = True
        parts.append(piece)
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
