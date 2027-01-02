# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "opencv-python-headless", "pillow"]
# ///
"""Puts new clothes into a study, so that pack-body.ts can make files of them.

uv run tools/fit-clothes.py <study> <woman.glb of the study> <clothes.glb> <id> <clothes.json>

The clothes come as a model of the same bald woman who wears them, in the same pose. Her bare skin is pulled onto the
woman of the study, the cloth comes along. Then skin is cut away, each point of the cloth learns which points of the
body it lies on, and the body learns what it need not draw. The study gets `data/<id>?.webp` and a new entry in
`model.js`; an older one with this id is replaced. The json says what a program cannot know:

{ "main": [[250, 320, 0.2, 1, 0, 1]],     which colors one can dye: hue from, to, saturation from, to, light from, to.
                                          What lies in here is never taken for skin
  "second": [[30, 50, 0.4, 1, 0.3, 1]],
  "loose": 0.48,                          how far down a coat or skirt hangs, in meters: a little below its hem. 1 if nothing hangs
  "cuff": 0.03,                           how far a sleeve reaches past the wrist
  "collar": 1.40,                         what stands away from the neck above this goes with the shoulders, not the head
  "neck": 1.40 }                          below this no bare skin is looked for at the neck
"""
import base64, ctypes, gzip, io, json, os, struct, subprocess, sys, tempfile
import cv2
import numpy as np
import scipy.sparse as sp
import scipy.sparse.csgraph as graph
from PIL import Image
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree

Image.MAX_IMAGE_PIXELS = None
SIZE = 2048
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def step(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def load(path):
    """A model with one mesh, its pictures and its bones. `welded`: points that lie on the same spot are one."""
    data = open(path, "rb").read()
    size = struct.unpack("<I", data[12:16])[0]
    doc, rest = json.loads(data[20:20 + size]), data[28 + size:]

    def read(i):
        a = doc["accessors"][i]
        view = doc["bufferViews"][a["bufferView"]]
        at, count, kind = view.get("byteOffset", 0) + a.get("byteOffset", 0), WIDTHS[a["type"]], np.dtype(TYPES[a["componentType"]])
        stride = view.get("byteStride") or count * kind.itemsize
        raw = np.frombuffer(rest, np.uint8, count=stride * (a["count"] - 1) + count * kind.itemsize, offset=at)
        out = np.lib.stride_tricks.as_strided(raw, (a["count"], count * kind.itemsize), (stride, 1)).copy().view(kind).reshape(a["count"], count)
        return out.astype(np.float32) / np.iinfo(kind).max if a.get("normalized") else out

    def picture(i):
        view = doc["bufferViews"][doc["images"][doc["textures"][i]["source"]]["bufferView"]]
        at = view.get("byteOffset", 0)
        return np.array(Image.open(io.BytesIO(rest[at:at + view["byteLength"]])).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS))

    part = doc["meshes"][0]["primitives"][0]
    has = part["attributes"]
    m = {"place": read(has["POSITION"]).astype(float), "uv": read(has["TEXCOORD_0"]).astype(float), "triangles": read(part["indices"]).reshape(-1, 3).astype(np.int64)}
    material = doc["materials"][part["material"]]
    metal = material["pbrMetallicRoughness"]
    m["color"] = picture(metal["baseColorTexture"]["index"])
    if "metallicRoughnessTexture" in metal:
        m["metal"] = picture(metal["metallicRoughnessTexture"]["index"])
    if "normalTexture" in material:
        m["normal"] = picture(material["normalTexture"]["index"])
    if "skins" in doc:
        skin = doc["skins"][0]
        m["bones"] = [doc["nodes"][i].get("name") for i in skin["joints"]]
        m["bone"], weight = read(has["JOINTS_0"]).astype(int), read(has["WEIGHTS_0"]).astype(float)
        m["weight"] = weight / weight.sum(1, keepdims=True)
    _, first, same = np.unique(np.round(m["place"] * 2e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    m["point"], m["first"], m["welded"] = same.ravel(), first, m["place"][first]
    t = m["point"][m["triangles"]]
    m["points"] = t
    m["sound"] = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    return m


def normals(place, triangles):
    face = np.cross(place[triangles[:, 1]] - place[triangles[:, 0]], place[triangles[:, 2]] - place[triangles[:, 0]])
    out = np.zeros_like(place)
    for i in range(3):
        np.add.at(out, triangles[:, i], face)
    return unit(out)


def neighbours(count, triangles):
    edges = np.vstack([triangles[:, [0, 1]], triangles[:, [1, 2]], triangles[:, [2, 0]]])
    edges = np.vstack([edges, edges[:, ::-1]])
    a = sp.coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), shape=(count, count)).tocsr()
    a.data[:] = 1
    return a


def smooth(x, near, times):
    count = np.maximum(np.asarray(near.sum(1)).ravel(), 1)
    for _ in range(times):
        x = 0.4 * x + 0.6 * (near @ x) / (count if x.ndim == 1 else count[:, None])
    return x


def scatter(place, triangles, count, seed):
    """Spots spread evenly over a surface, with the triangle of each and where its face looks."""
    a, b, c = (place[triangles[:, i]] for i in range(3))
    cross = np.cross(b - a, c - a)
    area = np.linalg.norm(cross, axis=1)
    chance = np.random.default_rng(seed)
    pick = chance.choice(len(triangles), count, p=area / area.sum())
    u = chance.random((count, 2))
    over = u.sum(1) > 1
    u[over] = 1 - u[over]
    return a[pick] * (1 - u.sum(1, keepdims=True)) + b[pick] * u[:, :1] + c[pick] * u[:, 1:], unit(cross)[pick], pick


def hsv(color):
    c = np.asarray(color, np.float32) / 255
    most, least = c.max(-1), c.min(-1)
    d = most - least + 1e-9
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    hue = np.where(most == r, ((g - b) / d) % 6, np.where(most == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return hue, d / np.maximum(most, 1e-6), most


def like_skin(color):
    h, s, v = hsv(color)
    return ((h < 32) | (h > 345)) & (s > 0.20) & (s < 0.80) & (v > 0.34)


def within(tone, ranges):
    """Which colors lie in one of the ranges of the json."""
    h, s, v = tone
    hit = np.zeros(h.shape, bool)
    for a, b, s0, s1, v0, v1 in ranges:
        hit |= (h >= a) & (h <= b) & (s >= s0) & (s <= s1) & (v >= v0) & (v <= v1)
    return hit


def at_uv(picture, uv):
    x, y = (np.clip((uv[:, i] * SIZE).astype(int), 0, SIZE - 1) for i in (0, 1))
    return picture[y, x]


def pieces(mask, near, least):
    """Only the connected pieces of a mask that have more points than `least`."""
    at = np.where(mask)[0]
    out = np.zeros_like(mask)
    if len(at):
        label = graph.connected_components(near[at][:, at])[1]
        out[at[np.bincount(label)[label] > least]] = True
    return out


RASTER = """#include <math.h>
void raster(int S,int n,const int*t,const double*uv,int*tri,float*bar){for(int k=0;k<n;k++){double x[3],y[3];for(int i=0;i<3;i++){x[i]=uv[2*t[3*k+i]]*S-.5;y[i]=uv[2*t[3*k+i]+1]*S-.5;}
double d=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0]);if(fabs(d)<1e-12)continue;
int x0=fmax(0,floor(fmin(x[0],fmin(x[1],x[2])))-1),x1=fmin(S-1,ceil(fmax(x[0],fmax(x[1],x[2])))+1),y0=fmax(0,floor(fmin(y[0],fmin(y[1],y[2])))-1),y1=fmin(S-1,ceil(fmax(y[0],fmax(y[1],y[2])))+1);
for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){double b=((i-x[0])*(y[2]-y[0])-(x[2]-x[0])*(j-y[0]))/d,c=((x[1]-x[0])*(j-y[0])-(i-x[0])*(y[1]-y[0]))/d,a=1-b-c,m=fmin(a,fmin(b,c));int q=j*S+i;
if(m<-.001){if(tri[q]>=0)continue;double w=1.2*fmax(fabs(x[1]-x[0])+fabs(x[2]-x[1])+fabs(x[0]-x[2]),fabs(y[1]-y[0])+fabs(y[2]-y[1])+fabs(y[0]-y[2]))/fabs(d);if(m<-w||m<-.9)continue;}
tri[q]=k;bar[3*q]=a;bar[3*q+1]=b;bar[3*q+2]=c;}}}"""


def raster(triangles, uv):
    """For each spot of the picture: which triangle has it, and where in it."""
    folder = tempfile.mkdtemp()
    code, lib = os.path.join(folder, "raster.c"), os.path.join(folder, "raster.so")
    open(code, "w").write(RASTER)
    subprocess.check_call(["cc", "-O3", "-shared", "-fPIC", "-o", lib, code, "-lm"])
    which, share = np.full(SIZE * SIZE, -1, np.int32), np.zeros((SIZE * SIZE, 3), np.float32)
    t, uv = np.ascontiguousarray(triangles, np.int32), np.ascontiguousarray(uv, np.float64)
    ctypes.CDLL(lib).raster(SIZE, len(t), *(x.ctypes.data_as(ctypes.c_void_p) for x in (t, uv, which, share)))
    return which, share


def spread(picture, there, times=12):
    """Draws colors out over the edge, so that no background shines in."""
    picture, there, one = picture.copy(), there.astype(np.uint8), np.ones((3, 3), np.uint8)
    for _ in range(times):
        more = cv2.dilate(there, one)
        ring = (more > 0) & (there == 0)
        total, count = cv2.blur(picture.astype(np.float32) * there[..., None], (3, 3)), cv2.blur(there.astype(np.float32), (3, 3))
        picture[ring] = (total[ring] / np.maximum(count[ring], 1e-6)[:, None]).astype(np.uint8)
        there = more
    return picture


def fit(place, triangles, skin, body, looks, margin=0.003, edge=0.035):
    """Pulls bare skin onto the body and pushes cloth close to it out of the body. The rest follows softly."""
    n, tree = len(place), cKDTree(body)
    push = ~skin & (cKDTree(place[skin]).query(place)[0] < edge)
    near = neighbours(n, triangles)
    even = sp.eye(n) - sp.diags(1 / np.maximum(np.asarray(near.sum(1)).ravel(), 1)) @ near
    stiff = (even.T @ even).tocsc()
    x, row = place.copy(), np.arange(n)
    for alpha in (80, 30, 10, 4, 2):
        for _ in range(2):
            far, at = tree.query(x, k=10, workers=-1)
            dot = np.einsum("ik,ijk->ij", normals(x, triangles), looks[at])
            cost = far + np.where((dot < 0.2) & skin[:, None], 1, 0)
            best = cost.argmin(1)
            spot, face = body[at[row, best]], looks[at[row, best]]
            out = ((x - spot) * face).sum(1)
            inside = push & (out < margin) & (far[row, best] < 0.05)
            weight = np.where(skin & (cost[row, best] < 0.08), 1.0, np.where(inside, 0.7, 0))
            move = np.where(skin[:, None], spot - x, (margin - out)[:, None] * face)
            move[skin] = 0.8 * ((move * face).sum(1, keepdims=True) * face)[skin] + 0.2 * move[skin]
            w = sp.diags(weight)
            lu = splu((alpha * stiff + w + sp.eye(n) * 1e-6).tocsc(), permc_spec="MMD_AT_PLUS_A", options=dict(SymmetricMode=True))
            x = place + lu.solve(w @ (x - place + move) + 1e-6 * (x - place))
        print(f"  stiffness {alpha}: bare skin {np.abs(out[skin]).mean() * 1000:.2f} mm off, {inside.mean() * 100:.1f} % of the cloth inside", flush=True)
    return x


def keep_triangles(m, mask):
    keep = np.zeros(len(m["triangles"]), bool)
    for share in [(1 / 3, 1 / 3, 1 / 3), (0.8, 0.1, 0.1), (0.1, 0.8, 0.1), (0.1, 0.1, 0.8), (0.45, 0.45, 0.1), (0.1, 0.45, 0.45), (0.45, 0.1, 0.45)]:
        keep |= at_uv(mask, sum(m["uv"][m["triangles"][:, i]] * share[i] for i in range(3))) > 100
    return keep


def without_crumbs(points, keep, count, least=60):
    t = points[keep]
    edges = np.vstack([t[:, [0, 1]], t[:, [1, 2]]])
    label = graph.connected_components(sp.coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), (count, count)), directed=False)[1]
    out = keep.copy()
    out[keep] = np.bincount(label)[label][t[:, 0]] >= least
    return out


def without_lining(points, keep, place):
    """A layer below another one of the same clothes is never seen: a short walk outwards meets cloth that looks the same way."""
    t = points[keep]
    spots, looks, _ = scatter(place, t, 900000, 2)
    tree, out, below = cKDTree(spots), normals(place, points), np.zeros(len(place), bool)
    for far in np.arange(0.004, 0.040, 0.003):
        d, i = tree.query(place + out * far, workers=-1)
        below |= (d < 0.0026) & (np.einsum("ij,ij->i", out, looks[i]) > 0.35)
    near, open_ = neighbours(len(place), points), ~below
    for _ in range(2):
        open_ = ((near @ open_.astype(float)) > 0) | open_
    result = keep.copy()
    result[keep] = open_[t].any(1)
    print(f"  lining left out: {keep.sum() - result.sum()} triangles")
    return result


def four(weights):
    at = np.argsort(-weights, 1)[:, :4]
    share = np.take_along_axis(weights, at, 1)
    share = np.round(share / share.sum(1, keepdims=True) * 255)
    share[:, 0] += 255 - share.sum(1)
    return at, share


def main(study, woman_file, clothes_file, name, words_file):
    words = json.load(open(words_file))
    text = open(os.path.join(study, "model.js")).read()
    model = json.loads(text[text.index("=") + 1:text.index(";\nexport const D")])
    blob = gzip.decompress(base64.b64decode(text[text.index('D="') + 3:text.rindex('"')]))
    kinds = {"i8": np.int8, "u8": np.uint8, "i16": np.int16, "u16": np.uint16, "u32": np.uint32, "f32": np.float32}
    get = lambda ref: np.frombuffer(blob, kinds[ref["t"]], ref["n"], ref["o"]) * ref.get("s", 1)
    added, end = [], len(blob)

    def put(a, kind, scale=None):
        nonlocal end
        a = np.asarray(a)
        a = np.round(a / scale).astype(kinds[kind]) if scale else a.astype(kinds[kind])
        data = a.tobytes()
        data += b"\0" * (-len(data) % 4)
        added.append(data)
        ref = {"o": end, "n": int(a.size), "t": kind, **({"s": scale} if scale else {})}
        end += len(data)
        return ref

    woman, clothes = load(woman_file), load(clothes_file)
    body, body_points = get(model["body"]["F"]).reshape(-1, 3), woman["points"]
    if len(body) != len(woman["welded"]) or np.abs(body - woman["welded"]).max() > 1e-3:
        raise SystemExit("this is not the woman the study was made with")
    spots, looks, _ = scatter(body, woman["sound"], 500000, 3)
    tree = cKDTree(spots)
    body_near = neighbours(len(body), woman["sound"])

    # The bones of the body, with the ends of fingers and toes counted to what they are on.
    bones = model["joints"]["names"]
    ends = {"head_end": "Head", "headfront": "Head", "LeftHand_End": "LeftHand", "RightHand_End": "RightHand", "LeftToe_end": "LeftToeBase", "RightToe_end": "RightToeBase"}
    one = np.zeros(len(body), int)
    one[woman["point"]] = np.arange(len(woman["place"]))
    hold = np.zeros((len(body), len(bones)))
    for k in range(4):
        column = np.array([bones.index(ends.get(bone, bone)) for bone in woman["bones"]])[woman["bone"][one][:, k]]
        np.add.at(hold, (np.arange(len(body)), column), woman["weight"][one][:, k])
    hold /= hold.sum(1, keepdims=True)
    wrist = model["joints"]["F"][bones.index("LeftHand")]

    # ---- fit ----
    print(name, "fitting")
    place, near = clothes["welded"], neighbours(len(clothes["welded"]), clothes["sound"])
    count = np.bincount(clothes["point"], minlength=len(place))
    seen = at_uv(clothes["color"], clothes["uv"])
    warm = like_skin(seen) & ~within(hsv(seen), words["main"] + words["second"])
    warm = smooth(np.bincount(clothes["point"], warm.astype(float), len(place)) / count, near, 2)
    y, x = place[:, 1], np.abs(place[:, 0])
    bare = pieces((warm > 0.6) & ((y > words.get("neck", 1.36)) & (x < 0.13) | (x > 0.24) & (y < 1.35)), near, 150)
    moved, head = place.copy(), bare & (y > 1.45)
    for _ in range(30):
        moved += np.median(spots[tree.query(moved[head], workers=-1)[1]] - moved[head], axis=0)
    # No picture gives quite the same pose. Hands and feet are brought to those of the body first, arms and legs bend along.
    for side in (1, -1):
        hand, out = bare & (y < 1.35) & (place[:, 0] * side > 0.3), moved[:, 0] * side
        if hand.sum() < 50:
            continue
        for _ in range(30):
            by = np.median(spots[tree.query(moved[hand], workers=-1)[1]] - moved[hand], axis=0)
            moved += (step(0.16, 0.5, out) * step(0.7, 0.85, moved[:, 1]))[:, None] * by
    middle = lambda p: (p[p[:, 1] < 0.06].max(0) + p[p[:, 1] < 0.06].min(0)) / 2
    moved[:, 2] += (middle(body) - middle(moved))[2] * (1 - step(0, 1.3, moved[:, 1]))
    print(f"  bare points {bare.sum()}, moved by {np.round((moved - place)[0] * 1000, 1)} mm")
    place = fit(moved, clothes["sound"], bare, spots, looks)

    # ---- cut out ----
    which, share = raster(clothes["triangles"], clothes["uv"])
    there = which >= 0
    lies = np.zeros((SIZE * SIZE, 3))
    lies[there] = np.einsum("ij,ijk->ik", share[there], place[clothes["points"][which[there]]])
    far = np.zeros(SIZE * SIZE)
    far[there] = tree.query(lies[there].astype(np.float32), workers=-1)[0]
    color = clothes["color"].reshape(-1, 3)
    tone = hsv(color)
    x, y = np.abs(lies[:, 0]), lies[:, 1]
    warm = like_skin(color) & ~within(tone, words["main"] + words["second"])
    along = (x - wrist[0]) * 0.667 - (y - wrist[1]) * 0.745
    skin = warm & ((y > words.get("neck", 1.33)) & (x < 0.15) | (x > 0.2) & (y < 1.36))
    skin |= (y > 1.462) & (far < 0.02) & (warm | (y > 1.49))
    skin |= (along > words.get("cuff", 0.03)) & (x > 0.33) & (y > 0.7)
    mask = (there & ~skin).reshape(SIZE, SIZE).astype(np.uint8) * 255
    mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5))), cv2.MORPH_OPEN, np.ones((7, 7)))
    mask = np.where(there.reshape(SIZE, SIZE), mask, cv2.dilate(mask, np.ones((7, 7))))

    def dyed(ranges):
        hit = within(tone, ranges)
        return cv2.medianBlur(hit.reshape(SIZE, SIZE).astype(np.uint8) * 255, 5) > 0

    first = dyed(words["main"])
    second = dyed(words["second"]) & ~first

    # ---- what is left, tied to body and bones ----
    keep = without_lining(clothes["points"], without_crumbs(clothes["points"], keep_triangles(clothes, mask), len(place)), place)
    used = np.unique(clothes["points"][keep])
    new = -np.ones(len(place), int)
    new[used] = np.arange(len(used))
    cloth, t = place[used], new[clothes["points"][keep]]
    sound = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    near = neighbours(len(cloth), sound)
    corner = np.unique(clothes["triangles"][keep])
    place_of = -np.ones(len(clothes["place"]), int)
    place_of[corner] = np.arange(len(corner))

    # A collar that stands up lies beside the chin, but it belongs to the shoulders.
    gap, y = cKDTree(body).query(cloth)[0], cloth[:, 1]
    collar = y > words["collar"] if "collar" in words else np.zeros(len(cloth), bool)
    low = np.where(hold[:, bones.index("Head")] < 0.02)[0]
    at = cKDTree(body).query(cloth, k=10, workers=-1)[1]
    if collar.any():
        at[collar] = low[cKDTree(body[low]).query(cloth[collar], k=10, workers=-1)[1]]
    d = np.linalg.norm(cloth[:, None] - body[at], axis=2)
    weight = np.exp(-((d - d[:, :1]) / np.maximum(d[:, :1], 0.006)) ** 2)
    weight /= weight.sum(1, keepdims=True)
    held = smooth(np.einsum("ij,ijk->ik", weight, hold[at]), near, 8)

    # What hangs from the hips swings on twelve bones of a skirt.
    skirt, hem = np.zeros((len(cloth), 12)), words.get("loose", 1)
    loose = (gap > 0.024) & (y < 0.99) & (np.abs(cloth[:, 0]) < np.where(y < 0.7, 0.36, 0.29))
    # The cuff of a boot stands off too, at the height of a long hem. It is no piece with what begins at the hips.
    link = near.tocoo()
    both = loose[link.row] & loose[link.col]
    piece = graph.connected_components(sp.coo_matrix((np.ones(both.sum()), (link.row[both], link.col[both])), near.shape), directed=False)[1]
    loose &= np.isin(piece, np.unique(piece[loose & (y > 0.6) & (y < 0.9)]))
    loose = smooth(loose.astype(float), near, 6)
    loose = np.clip(loose * step(hem - 0.03, hem + 0.02, y) * step(1.0, 0.93, y) * 1.5, 0, 1)
    swing = loose * step(0.94, 0.72, y)
    held *= (1 - loose)[:, None]
    held[:, bones.index("Hips")] += loose - swing
    angle = (np.arctan2(cloth[:, 0], cloth[:, 2] + 0.015) / (2 * np.pi) * 12) % 12
    k = np.floor(angle).astype(int) % 12
    f = step(0, 1, angle - np.floor(angle))
    skirt[np.arange(len(cloth)), k] += swing * (1 - f)
    skirt[np.arange(len(cloth)), (k + 1) % 12] += swing * f
    bone, share4 = four(np.hstack([held, skirt]))

    # Below cloth the body is not drawn. Bare is what lies closer to skin than to cloth, and a little around it.
    a, _, pick = scatter(place, clothes["points"], 600000, 1)
    full = keep_triangles(clothes, mask)[pick]
    bare = cKDTree(a[~full]).query(body, workers=-1)[0]
    bare = (bare < cKDTree(a[full]).query(body, workers=-1)[0]) & (bare < 0.03) & ((body[:, 1] > min(1.425, words.get("neck", 1.425))) | (np.abs(body[:, 0]) > 0.2) & (body[:, 1] > 0.7))
    bare = pieces(bare, body_near, 150)
    for _ in range(2):
        bare = ((body_near @ bare.astype(float)) > 0) | bare
    shows = bare[body_points].any(1)

    linear = (color / 255.0) ** 2.2
    usual = [linear[it.ravel() & (mask.ravel() > 200)].mean(0).round(4).tolist() for it in (first, second)]
    model["outfits"][name] = {
        "n": len(cloth), "F": put(cloth, "i16", model["body"]["F"]["s"]), "weld": put(new[clothes["point"][corner]], "u16"), "uv": put(np.clip(clothes["uv"][corner], 0, 1) * 65535, "u16"),
        "idx": put(place_of[clothes["triangles"][keep]], "u16"), "ji": put(bone, "u8"), "jw": put(share4, "u8"), "bi": put(at[:, :8], "u16"), "bw": put(np.round(weight[:, :8] / weight[:, :8].sum(1, keepdims=True) * 255), "u8"),
        "avg": usual, "body": put(np.packbits(shows), "u8"),
    }
    print(f"  {len(cloth)} points, {int(keep.sum())} triangles, {int(shows.sum())} of the body still drawn, {(swing > 0.1).mean() * 100:.0f} % swing, usual colors {usual}")

    soft = lambda it: cv2.GaussianBlur(it.astype(np.uint8) * 255 if it.dtype == bool else it, (0, 0), 1.0)
    save = lambda picture, letter, quality, size=SIZE: Image.fromarray(picture).resize((size, size), Image.LANCZOS).save(os.path.join(study, "data", f"{name}{letter}.webp"), quality=quality, method=6)
    save(spread(clothes["color"], mask > 100), "c", 86)
    save(np.stack([soft(first), soft(second), soft(mask)], 2), "m", 88)
    save(clothes["normal"], "n", 82)
    save(clothes["metal"], "r", 84, 512)
    packed = base64.b64encode(gzip.compress(blob + b"".join(added), 6)).decode()
    open(os.path.join(study, "model.js"), "w").write(f"export const M={json.dumps(model, separators=(',', ':'))};\nexport const D=\"{packed}\";\n")


if __name__ == "__main__":
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
