// Pure vector, matrix, raycast, easing & PRNG helpers for 3D WebGL engine
(function () {
  const M3 = {};

  M3.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  M3.lerp = (a, b, t) => a + (b - a) * t;
  M3.smoothstep = (e0, e1, x) => {
    const t = M3.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  M3.easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  M3.easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  M3.degToRad = (d) => (d * Math.PI) / 180;

  // Deterministic seeded PRNG (Mulberry32)
  M3.createRng = (seed = 1234567) => {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Vec3 operations (arrays of 3 numbers)
  M3.v3 = (x = 0, y = 0, z = 0) => [x, y, z];
  M3.add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  M3.sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  M3.scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  M3.dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  M3.cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  M3.len = (a) => Math.hypot(a[0], a[1], a[2]);
  M3.norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  M3.dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // Mat4 (column-major Float32Array(16))
  M3.mat4 = () => {
    const m = new Float32Array(16);
    m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
    return m;
  };

  M3.mat4Identity = (out) => {
    out.fill(0);
    out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
    return out;
  };

  M3.mat4Mul = (out, a, b) => {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    let b0, b1, b2, b3;
    b0 = b[0]; b1 = b[1]; b2 = b[2]; b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  };

  M3.mat4Perspective = (out, fovy, aspect, near, far) => {
    const f = 1.0 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  };

  M3.mat4Ortho = (out, left, right, bottom, top, near, far) => {
    const lr = 1 / (left - right);
    const bt = 1 / (bottom - top);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = -2 * lr;
    out[5] = -2 * bt;
    out[10] = 2 * nf;
    out[12] = (left + right) * lr;
    out[13] = (top + bottom) * bt;
    out[14] = (far + near) * nf;
    out[15] = 1;
    return out;
  };

  M3.mat4LookAt = (out, eye, center, up) => {
    const zx = eye[0] - center[0];
    const zy = eye[1] - center[1];
    const zz = eye[2] - center[2];
    let zLen = Math.hypot(zx, zy, zz) || 1;
    const z0 = zx / zLen, z1 = zy / zLen, z2 = zz / zLen;

    let x0 = up[1] * z2 - up[2] * z1;
    let x1 = up[2] * z0 - up[0] * z2;
    let x2 = up[0] * z1 - up[1] * z0;
    let xLen = Math.hypot(x0, x1, x2) || 1;
    x0 /= xLen; x1 /= xLen; x2 /= xLen;

    const y0 = z1 * x2 - z2 * x1;
    const y1 = z2 * x0 - z0 * x2;
    const y2 = z0 * x1 - z1 * x0;

    out[0] = x0; out[1] = y0; out[2] = z0; out[3] = 0;
    out[4] = x1; out[5] = y1; out[6] = z1; out[7] = 0;
    out[8] = x2; out[9] = y2; out[10] = z2; out[11] = 0;
    out[12] = -(x0 * eye[0] + x1 * eye[1] + x2 * eye[2]);
    out[13] = -(y0 * eye[0] + y1 * eye[1] + y2 * eye[2]);
    out[14] = -(z0 * eye[0] + z1 * eye[1] + z2 * eye[2]);
    out[15] = 1;
    return out;
  };

  // Build TRS matrix using Y-X-Z Euler rotation (yaw around Y, then pitch X, then roll Z)
  M3.mat4TRS = (out, pos, rot, scale) => {
    const rx = rot ? rot[0] : 0;
    const ry = rot ? rot[1] : 0;
    const rz = rot ? rot[2] : 0;
    const sx = scale ? scale[0] : 1;
    const sy = scale ? scale[1] : 1;
    const sz = scale ? scale[2] : 1;

    const cx = Math.cos(rx), sinx = Math.sin(rx);
    const cy = Math.cos(ry), siny = Math.sin(ry);
    const cz = Math.cos(rz), sinz = Math.sin(rz);

    // R = Ry * Rx * Rz
    const r00 = cy * cz + siny * sinx * sinz;
    const r01 = cz * siny * sinx - cy * sinz;
    const r02 = cx * siny;

    const r10 = cx * sinz;
    const r11 = cx * cz;
    const r12 = -sinx;

    const r20 = cy * sinx * sinz - cz * siny;
    const r21 = cy * cz * sinx + siny * sinz;
    const r22 = cx * cy;

    out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
    out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
    out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
    out[12] = pos[0]; out[13] = pos[1]; out[14] = pos[2]; out[15] = 1;
    return out;
  };

  // Upper 3x3 inverse-transpose for normals (ignoring translation)
  M3.mat3NormalFromTRS = (out, rot, scale) => {
    const rx = rot ? rot[0] : 0;
    const ry = rot ? rot[1] : 0;
    const rz = rot ? rot[2] : 0;
    const isx = scale && Math.abs(scale[0]) > 1e-6 ? 1 / scale[0] : 1;
    const isy = scale && Math.abs(scale[1]) > 1e-6 ? 1 / scale[1] : 1;
    const isz = scale && Math.abs(scale[2]) > 1e-6 ? 1 / scale[2] : 1;

    const cx = Math.cos(rx), sinx = Math.sin(rx);
    const cy = Math.cos(ry), siny = Math.sin(ry);
    const cz = Math.cos(rz), sinz = Math.sin(rz);

    const r00 = cy * cz + siny * sinx * sinz;
    const r01 = cz * siny * sinx - cy * sinz;
    const r02 = cx * siny;
    const r10 = cx * sinz;
    const r11 = cx * cz;
    const r12 = -sinx;
    const r20 = cy * sinx * sinz - cz * siny;
    const r21 = cy * cz * sinx + siny * sinz;
    const r22 = cx * cy;

    out[0] = r00 * isx; out[1] = r10 * isx; out[2] = r20 * isx;
    out[3] = r01 * isy; out[4] = r11 * isy; out[5] = r21 * isy;
    out[6] = r02 * isz; out[7] = r12 * isz; out[8] = r22 * isz;
    return out;
  };

  // General 4x4 matrix inverse (for ray unprojection)
  M3.mat4Invert = (out, a) => {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1.0 / det;

    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  };

  M3.transformVec4 = (m, v) => [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3],
    m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3],
  ];

  // Rotate vector by Euler (Ry * Rx * Rz)^T (inverse rotation for ray-OBB)
  M3.unrotateVec = (v, rot) => {
    if (!rot || (!rot[0] && !rot[1] && !rot[2])) return [v[0], v[1], v[2]];
    const rx = rot[0], ry = rot[1], rz = rot[2];
    const cy = Math.cos(-ry), sy = Math.sin(-ry);
    const x1 = v[0] * cy + v[2] * sy;
    const y1 = v[1];
    const z1 = -v[0] * sy + v[2] * cy;

    const cx = Math.cos(-rx), sx = Math.sin(-rx);
    const x2 = x1;
    const y2 = y1 * cx - z1 * sx;
    const z2 = y1 * sx + z1 * cx;

    const cz = Math.cos(-rz), sz = Math.sin(-rz);
    return [x2 * cz - y2 * sz, x2 * sz + y2 * cz, z2];
  };

  // Ray vs Oriented Bounding Box (pos = center, size = full dimensions, rot = Euler, pad = hit slop)
  M3.rayOBB = (ro, rd, pos, size, rot, pad = 0.0) => {
    const rel = [ro[0] - pos[0], ro[1] - pos[1], ro[2] - pos[2]];
    const lo = M3.unrotateVec(rel, rot);
    const ld = M3.unrotateVec(rd, rot);
    const hx = size[0] * 0.5 + pad;
    const hy = size[1] * 0.5 + pad;
    const hz = size[2] * 0.5 + pad;

    let tmin = -Infinity;
    let tmax = Infinity;
    const half = [hx, hy, hz];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(ld[i]) < 1e-6) {
        if (lo[i] < -half[i] || lo[i] > half[i]) return null;
      } else {
        const inv = 1 / ld[i];
        let t1 = (-half[i] - lo[i]) * inv;
        let t2 = (half[i] - lo[i]) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    if (tmax < 0) return null;
    return tmin >= 0 ? tmin : tmax;
  };

  M3.hexToRgb = (hex) => {
    const h = hex.replace("#", "");
    const n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  M3.lerpRgb = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  window.M3 = M3;
})();
