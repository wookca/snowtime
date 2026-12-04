# 맵 둘레 눈나무(models/trees.glb) 삼각형 줄이기 — 모양은 그대로 두고 면 수만 줄임
# 방법: 꼭짓점 합치기(QEM, 면에서 벗어나는 정도가 가장 작은 모서리부터 하나씩 접음)
# 실행: python3 tools/simplify_trees.py [원본.glb] [결과.glb] [남길 비율=0.3]
#   잎(눈 덮인 부분)만 줄이고, 줄기(삼각형 96개)는 그대로 둠
import heapq
import json
import struct
import sys

import numpy as np


def read_glb(path):
    d = open(path, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n])
    off = 20 + n
    blen = struct.unpack('<I', d[off:off + 4])[0]
    return j, d[off + 8:off + 8 + blen]


def accessor(j, buf, i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    item = np.dtype(dt).itemsize * ncomp
    stride = v.get('byteStride', item)
    if stride != item:   # 위치·법선이 섞여 저장된 경우 (한 꼭짓점 = stride 바이트)
        raw = np.frombuffer(buf, np.uint8, stride * (a['count'] - 1) + item, start)
        rows = np.lib.stride_tricks.as_strided(raw, (a['count'], item), (stride, 1))
        return np.ascontiguousarray(rows).view(dt).reshape(a['count'], ncomp)
    arr = np.frombuffer(buf, dt, a['count'] * ncomp, start)
    return arr.reshape(a['count'], ncomp) if ncomp > 1 else arr


def simplify(V, F, ratio):
    """QEM 모서리 접기. V: (n,3) float, F: (m,3) int → 줄인 (V, F)"""
    # 1) 같은 위치 꼭짓점 합치기
    key = np.round(V, 5)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    nv = inv.max() + 1
    P = np.zeros((nv, 3))
    P[inv] = V
    F = inv[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    target = max(8, int(len(F) * ratio))

    def plane(f):
        a, b, c = P[f[0]], P[f[1]], P[f[2]]
        n = np.cross(b - a, c - a)
        area = np.linalg.norm(n)
        if area < 1e-12:
            return None, 0
        n /= area
        return np.append(n, -n.dot(a)), area

    Q = np.zeros((nv, 4, 4))
    faces = {i: list(f) for i, f in enumerate(F)}
    vfaces = [set() for _ in range(nv)]
    for i, f in faces.items():
        p, area = plane(f)
        if p is None:
            continue
        K = np.outer(p, p) * area
        for v in f:
            Q[v] += K
            vfaces[v].add(i)
    # 열린 가장자리는 지키기 (가장자리에 수직인 가상 면을 무겁게)
    edge_count = {}
    for f in faces.values():
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            e = (min(a, b), max(a, b))
            edge_count[e] = edge_count.get(e, 0) + 1
    for (a, b), c in edge_count.items():
        if c != 1:
            continue
        fid = next(iter(vfaces[a] & vfaces[b]))
        p, _ = plane(faces[fid])
        d = P[b] - P[a]
        n = np.cross(d, p[:3])
        ln = np.linalg.norm(n)
        if ln < 1e-12:
            continue
        n /= ln
        pp = np.append(n, -n.dot(P[a]))
        K = np.outer(pp, pp) * 1000 * np.dot(d, d)
        Q[a] += K
        Q[b] += K

    def best(a, b):
        Qs = Q[a] + Q[b]
        A = Qs.copy()
        A[3] = [0, 0, 0, 1]
        cands = [P[a], P[b], (P[a] + P[b]) / 2]
        try:
            if abs(np.linalg.det(A)) > 1e-10:
                cands.insert(0, np.linalg.solve(A, [0, 0, 0, 1])[:3])
        except np.linalg.LinAlgError:
            pass
        best_v, best_c = None, None
        for v in cands:
            h = np.append(v, 1)
            c = h @ Qs @ h
            if best_c is None or c < best_c:
                best_v, best_c = v, c
        return best_c, best_v

    alive = np.ones(nv, bool)
    ver = np.zeros(nv, int)
    heap = []
    for (a, b) in edge_count:
        c, v = best(a, b)
        heapq.heappush(heap, (c, a, b, ver[a], ver[b]))

    def flips(v, other, newp):
        # 접었을 때 주변 면이 뒤집히면 안 됨
        for fid in vfaces[v]:
            f = faces.get(fid)
            if f is None or other in f:
                continue
            pts = [P[x] for x in f]
            n0 = np.cross(pts[1] - pts[0], pts[2] - pts[0])
            pts = [newp if x == v else P[x] for x in f]
            n1 = np.cross(pts[1] - pts[0], pts[2] - pts[0])
            if np.dot(n0, n1) <= 1e-12 * (np.linalg.norm(n0) + 1e-12):
                return True
        return False

    nf = len(faces)
    while nf > target and heap:
        c, a, b, va, vb = heapq.heappop(heap)
        if not (alive[a] and alive[b]) or ver[a] != va or ver[b] != vb:
            continue
        if not (vfaces[a] & vfaces[b]):
            continue
        _, newp = best(a, b)
        # 접어도 모양이 꼬이지 않는지: 두 점의 공통 이웃이 정확히 2개(닫힌 면) 이하
        na = {x for fid in vfaces[a] for x in faces[fid]} - {a}
        nb = {x for fid in vfaces[b] for x in faces[fid]} - {b}
        if len((na & nb) - {a, b}) > 2:
            continue
        if flips(a, b, newp) or flips(b, a, newp):
            continue
        # b → a 로 합치기
        P[a] = newp
        Q[a] = Q[a] + Q[b]
        alive[b] = False
        for fid in list(vfaces[b]):
            f = faces[fid]
            if a in f:
                for x in f:
                    vfaces[x].discard(fid)
                del faces[fid]
                nf -= 1
            else:
                faces[fid] = [a if x == b else x for x in f]
                vfaces[a].add(fid)
        vfaces[b] = set()
        ver[a] += 1
        nbrs = {x for fid in vfaces[a] for x in faces[fid]} - {a}
        for x in nbrs:
            cc, _ = best(a, x)
            e = (min(a, x), max(a, x))
            heapq.heappush(heap, (cc, e[0], e[1], ver[e[0]], ver[e[1]]))

    used = sorted({x for f in faces.values() for x in f})
    remap = {v: i for i, v in enumerate(used)}
    V2 = P[used].astype(np.float32)
    F2 = np.array([[remap[x] for x in f] for f in faces.values()], np.uint32)
    return V2, F2


def smooth_normals(V, F):
    N = np.zeros_like(V, dtype=np.float64)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    return N.astype(np.float32)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else 'models/trees.glb'
    dst = sys.argv[2] if len(sys.argv) > 2 else src
    ratio = float(sys.argv[3]) if len(sys.argv) > 3 else 0.3
    j, buf = read_glb(src)
    out = bytearray()
    views, accs = [], []

    def add(arr, target, kind, comp):
        nonlocal out
        while len(out) % 4:
            out += b'\0'
        b = arr.tobytes()
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b), 'target': target})
        out += b
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': kind}
        if kind == 'VEC3' and comp == 5126:
            a['min'] = arr.min(0).tolist()
            a['max'] = arr.max(0).tolist()
        accs.append(a)
        return len(accs) - 1

    for m in j['meshes']:
        for p in m['primitives']:
            V = accessor(j, buf, p['attributes']['POSITION']).astype(np.float64)
            F = accessor(j, buf, p['indices']).reshape(-1, 3).astype(np.int64)
            N = accessor(j, buf, p['attributes']['NORMAL']).astype(np.float32)
            before = len(F)
            if p.get('material') == 0:   # 잎(눈) 부분만 줄임
                V, F = simplify(V, F, ratio)
                N = smooth_normals(V, F)
            else:
                V = V.astype(np.float32)
                F = F.astype(np.uint32)
            print(f"{m.get('name')} 재질{p.get('material')}: 삼각형 {before} → {len(F)}")
            p['attributes'] = {'POSITION': add(np.ascontiguousarray(V, np.float32), 34962, 'VEC3', 5126),
                               'NORMAL': add(np.ascontiguousarray(N, np.float32), 34962, 'VEC3', 5126)}
            p['indices'] = add(np.ascontiguousarray(F.reshape(-1), np.uint32), 34963, 'SCALAR', 5125)
    j['bufferViews'] = views
    j['accessors'] = accs
    while len(out) % 4:
        out += b'\0'
    j['buffers'] = [{'byteLength': len(out)}]
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    total = 12 + 8 + len(js) + 8 + len(out)
    glb = struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out
    open(dst, 'wb').write(glb)
    print('저장', dst, len(glb), 'bytes')


if __name__ == '__main__':
    main()
