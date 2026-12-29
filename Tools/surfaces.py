"""Generate Carnage's weathered floor finishes and steam from material graphs."""
import unreal as ue

edit = ue.MaterialEditingLibrary
assets = ue.get_editor_subsystem(ue.EditorAssetSubsystem)
folder = "/Game/Carnage/Models/SurfaceFX"
prop = ue.MaterialProperty
output = ue.CustomMaterialOutputType

# Value noise in world space holds still when the camera or the player moves.
noise = """
struct YardField {
    float h(float2 p) {
        float3 v = frac(float3(p.xyx)*float3(.1031,.1030,.0973));
        v += dot(v,v.yzx + 33.33);
        return frac((v.x+v.y)*v.z);
    }
    float n(float2 p) {
        float2 i = floor(p);
        float2 f = frac(p);
        f = f*f*(3.0-2.0*f);
        return lerp(lerp(h(i), h(i+float2(1,0)),f.x),
                    lerp(h(i+float2(0,1)),h(i+1),f.x), f.y);
    }
};
YardField F;
"""

steam = noise + """
float2 p = UV*2 - 1;
float2 flow = p*float2(3.1,2.4) + float2(Rnd*54.3-Clock*.17, Clock*.39);
float k = F.n(flow*.64+1.23);
float t = .46*F.n(flow+2.6*k) + .27*F.n(flow*2.7+1.21) +
          .18*F.n(flow*6.4 + k) + .09*F.n(flow*13.7);
float2 edge = p + (k-.5)*.24;
float w = saturate(1.0-dot(edge,edge));
float d = smoothstep(.19,.76,t) * w*w * .69;
return float4(lerp(float3(.17,.192,.225),float3(.4,.258,.167),Rnd)*(.79+.54*t),d);
"""

grit = noise + """
float2 pos = P.xy;
float grain = F.n(pos*.47);
float dirt = .57*F.n(pos*.032)+.43*F.n(pos*.121);
float scratch = F.n(pos*float2(.008,1.31));
"""
wear = """
float m = lerp(grain,dirt,.45);
float opacity = .70*m + .30*scratch;
return float4(TINT*(.18+.68*m), smoothstep(.22,.60,opacity));
"""
wet = """
float m = .72*dirt + .28*grain;
float thin = pow(saturate(1.05 - m),2.7);
return float4(TINT*(.17+1.6*thin),.092 + .25*m);
"""


def link(a, b, slot):
    if not edit.connect_material_expressions(a, "", b, slot):
        raise RuntimeError(f"Cannot connect {a} to {b} {slot}")


def connect(expr, slot):
    if not edit.connect_material_property(expr, "", slot):
        raise RuntimeError(f"Cannot bind {expr} to {slot}")


def node(mat, kind, x, y, **settings):
    expr = edit.create_material_expression(mat, getattr(ue, "MaterialExpression"+kind), x, y)
    for k, v in settings.items():
        expr.set_editor_property(k, v)
    return expr


def fragment(mat, code, result, x, y, **wires):
    names = []
    for key in wires:
        item = ue.CustomInput()
        item.set_editor_property("input_name", key)
        names.append(item)
    expr = node(mat, "Custom", x, y, inputs=names, output_type=result, code=code)
    for slot, expr_in in wires.items():
        link(expr_in, expr, slot)
    return expr


def material(name, tint=None, paint=False):
    vapor = tint is None
    path = folder + "/" + name
    if assets.does_asset_exist(path):
        mat = assets.load_asset(path)
        edit.delete_all_material_expressions(mat)
    else:
        mat = ue.AssetToolsHelpers.get_asset_tools().create_asset(
            name, folder, ue.Material, ue.MaterialFactoryNew())
    mat.set_editor_property("two_sided", True)
    edit.set_base_material_usage(mat, ue.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES)
    if vapor:
        mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_TRANSLUCENT)
        mat.set_editor_property("shading_model", ue.MaterialShadingModel.MSM_UNLIT)
        args = dict(UV=node(mat,"TextureCoordinate",-1230,-215),
                    Clock=node(mat,"Time",-1230,-45),
                    Rnd=node(mat,"PerInstanceRandom",-1230,135))
        code = steam
    else:
        edit.set_base_material_usage(mat, ue.MaterialUsage.MATUSAGE_NANITE)
        pos = node(mat, "WorldPosition", -1230, 0)
        args = dict(P=pos)
        code = grit + (wear if paint else wet).replace("TINT","float3("+tint+")")
        if paint:
            mat.set_editor_property("blend_mode", ue.BlendMode.BLEND_MASKED)
            mat.set_editor_property("opacity_mask_clip_value", .46)
            connect(node(mat, "Constant", -320, 235, r=.37), prop.MP_ROUGHNESS)
        coord = fragment(mat, "return P.xy/260.0;", output.CMOT_FLOAT2, -825, 375, P=pos)
        tex = assets.load_asset("/Game/Carnage/Models/Deck/Deck/Textures/nor_gl")
        nor = node(mat, "TextureSample", -474, 415, texture=tex,
                   sampler_type=ue.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        link(coord, nor, "UVs")
        connect(nor, prop.MP_NORMAL)
    result = fragment(mat, code, output.CMOT_FLOAT4, -862, -135, **args)
    color = node(mat, "ComponentMask", -331, -170, r=True, g=True, b=True, a=False)
    alpha = node(mat, "ComponentMask", -331, 42, r=False, g=False, b=False, a=True)
    link(result, color, "")
    link(result, alpha, "")
    connect(color, prop.MP_EMISSIVE_COLOR if vapor else prop.MP_BASE_COLOR)
    connect(alpha, prop.MP_OPACITY if vapor else prop.MP_OPACITY_MASK if paint else prop.MP_ROUGHNESS)
    errors = edit.recompile_material(mat)
    if errors:
        raise RuntimeError(f"Shader error in {path} {errors}")
    if not assets.save_loaded_asset(mat,False):
        raise RuntimeError(f"Failed to write {path}")
    ue.log(f"Carnage built {path}")


def generate():
    material("M_Vent")
    material("M_Blood", ".158,.0019,.004")
    material("M_Ichor", ".34,.372,.012")
    material("M_Stencil", ".425,.393,.328", paint=True)
    material("M_Stripe", ".445,.205,.018", paint=True)
