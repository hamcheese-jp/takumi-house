// Pure WebGL 1 3D Engine: RGBA soft PCF shadow map, world-scaled box UVs,
// dynamic time-of-day sky dome, hemisphere + sun + night point lights, ghost blueprints, particles
(function () {
  // ---- Geometry Builders ----
  function makeUnitBox() {
    // Each face has exact normals and 0..1 UVs aligned with world box axes
    const p = [
      // +Z front
      -0.5,-0.5, 0.5,  0.5,-0.5, 0.5,  0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
      // -Z back
       0.5,-0.5,-0.5, -0.5,-0.5,-0.5, -0.5, 0.5,-0.5,  0.5, 0.5,-0.5,
      // +X right
       0.5,-0.5, 0.5,  0.5,-0.5,-0.5,  0.5, 0.5,-0.5,  0.5, 0.5, 0.5,
      // -X left
      -0.5,-0.5,-0.5, -0.5,-0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5,-0.5,
      // +Y top
      -0.5, 0.5, 0.5,  0.5, 0.5, 0.5,  0.5, 0.5,-0.5, -0.5, 0.5,-0.5,
      // -Y bottom
      -0.5,-0.5,-0.5,  0.5,-0.5,-0.5,  0.5,-0.5, 0.5, -0.5,-0.5, 0.5,
    ];
    const n = [
      0,0,1, 0,0,1, 0,0,1, 0,0,1,
      0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
      1,0,0, 1,0,0, 1,0,0, 1,0,0,
      -1,0,0, -1,0,0, -1,0,0, -1,0,0,
      0,1,0, 0,1,0, 0,1,0, 0,1,0,
      0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0,
    ];
    const uv = [];
    for (let i = 0; i < 6; i++) uv.push(0,0, 1,0, 1,1, 0,1);
    const idx = [];
    for (let i = 0; i < 6; i++) {
      const o = i * 4;
      idx.push(o, o+1, o+2, o, o+2, o+3);
    }
    return { pos: p, norm: n, uv, idx, isBox: true };
  }

  function makeCylinder(segs = 14) {
    const pos = [], norm = [], uv = [], idx = [];
    // Side surface (radius 0.5, y in [-0.5, 0.5])
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      pos.push(cx * 0.5, -0.5, cz * 0.5, cx * 0.5, 0.5, cz * 0.5);
      norm.push(cx, 0, cz, cx, 0, cz);
      uv.push(i / segs, 0, i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const o = i * 2;
      idx.push(o, o+3, o+2, o, o+1, o+3);
    }
    // Top cap
    const tc = pos.length / 3;
    pos.push(0, 0.5, 0); norm.push(0, 1, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5);
      norm.push(0, 1, 0);
      uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 0; i < segs; i++) idx.push(tc, tc + i + 2, tc + i + 1);
    // Bottom cap
    const bc = pos.length / 3;
    pos.push(0, -0.5, 0); norm.push(0, -1, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * 0.5, -0.5, Math.sin(a) * 0.5);
      norm.push(0, -1, 0);
      uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 0; i < segs; i++) idx.push(bc, bc + i + 1, bc + i + 2);
    return { pos, norm, uv, idx, isBox: false };
  }

  function makeCone(segs = 14) {
    const pos = [], norm = [], uv = [], idx = [];
    const slope = 0.5;
    const invL = 1 / Math.hypot(1, slope);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      const nx = cx * invL, ny = slope * invL, nz = cz * invL;
      pos.push(cx * 0.5, -0.5, cz * 0.5, 0, 0.5, 0);
      norm.push(nx, ny, nz, nx, ny, nz);
      uv.push(i / segs, 0, i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const o = i * 2;
      idx.push(o, o + 1, o + 2);
    }
    const bc = pos.length / 3;
    pos.push(0, -0.5, 0); norm.push(0, -1, 0); uv.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * 0.5, -0.5, Math.sin(a) * 0.5);
      norm.push(0, -1, 0);
      uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    }
    for (let i = 0; i < segs; i++) idx.push(bc, bc + i + 1, bc + i + 2);
    return { pos, norm, uv, idx, isBox: false };
  }

  function makeSphere(lat = 10, lon = 14) {
    const pos = [], norm = [], uv = [], idx = [];
    for (let y = 0; y <= lat; y++) {
      const v = y / lat;
      const phi = v * Math.PI;
      for (let x = 0; x <= lon; x++) {
        const u = x / lon;
        const theta = u * Math.PI * 2;
        const sx = -Math.cos(theta) * Math.sin(phi);
        const sy = Math.cos(phi);
        const sz = Math.sin(theta) * Math.sin(phi);
        pos.push(sx * 0.5, sy * 0.5, sz * 0.5);
        norm.push(sx, sy, sz);
        uv.push(u, 1 - v);
      }
    }
    for (let y = 0; y < lat; y++) {
      for (let x = 0; x < lon; x++) {
        const a = y * (lon + 1) + x;
        const b = a + lon + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { pos, norm, uv, idx, isBox: false };
  }

  // Triangular prism gable running along X axis (thickness X in [-0.5, 0.5], base Z in [-0.5, 0.5], apex at y=+0.5, z=0)
  function makeGable() {
    const pos = [], norm = [], uv = [], idx = [];
    function pushFace(verts, n, uvs) {
      const base = pos.length / 3;
      for (let i = 0; i < verts.length; i++) {
        pos.push(verts[i][0], verts[i][1], verts[i][2]);
        norm.push(n[0], n[1], n[2]);
        uv.push(uvs[i][0], uvs[i][1]);
      }
      if (verts.length === 3) idx.push(base, base + 1, base + 2);
      else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    // +X triangle
    pushFace([[0.5,-0.5,0.5],[0.5,-0.5,-0.5],[0.5,0.5,0]], [1,0,0], [[0,0],[1,0],[0.5,1]]);
    // -X triangle
    pushFace([[-0.5,-0.5,-0.5],[-0.5,-0.5,0.5],[-0.5,0.5,0]], [-1,0,0], [[0,0],[1,0],[0.5,1]]);
    // Bottom
    pushFace([[-0.5,-0.5,-0.5],[0.5,-0.5,-0.5],[0.5,-0.5,0.5],[-0.5,-0.5,0.5]], [0,-1,0], [[0,0],[1,0],[1,1],[0,1]]);
    // +Z slope (normal ~ (0, 0.5, 1) normalized)
    const sl = M3.norm([0, 0.5, 1]);
    pushFace([[-0.5,-0.5,0.5],[0.5,-0.5,0.5],[0.5,0.5,0],[-0.5,0.5,0]], sl, [[0,0],[1,0],[1,1],[0,1]]);
    // -Z slope
    const sb = M3.norm([0, 0.5, -1]);
    pushFace([[0.5,-0.5,-0.5],[-0.5,-0.5,-0.5],[-0.5,0.5,0],[0.5,0.5,0]], sb, [[0,0],[1,0],[1,1],[0,1]]);
    return { pos, norm, uv, idx, isBox: false };
  }

  function makeQuad() {
    return {
      pos: [-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],
      norm: [0,0,1, 0,0,1, 0,0,1, 0,0,1],
      uv: [0,0, 1,0, 1,1, 0,1],
      idx: [0,1,2, 0,2,3],
      isBox: false,
    };
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(sh), src);
      return null;
    }
    return sh;
  }

  function linkProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  const PREC = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
  `;

  // ---- Sky Gradient Shader ----
  const SKY_VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    varying vec2 vUv;
    void main() {
      vUv = aUv;
      gl_Position = vec4(aPos.xy, 0.9999, 1.0);
    }
  `;
  const SKY_FS = `
    ${PREC}
    varying vec2 vUv;
    uniform vec3 uSkyTop;
    uniform vec3 uSkyHorizon;
    uniform vec3 uSunScreen;
    uniform vec3 uSunColor;
    uniform float uNight;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    void main() {
      float h = clamp(vUv.y, 0.0, 1.0);
      vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.72));
      // Warm sun halo
      vec2 d = vUv - uSunScreen.xy;
      d.x *= 1.5;
      float sd = length(d);
      if (uSunScreen.z > 0.0) {
        col += uSunColor * exp(-sd * 5.2) * 0.45 * (1.0 - uNight * 0.8);
        col += uSunColor * smoothstep(0.055, 0.025, sd) * 0.7 * (1.0 - uNight * 0.9);
      }
      // Stars at night
      if (uNight > 0.25 && h > 0.35) {
        vec2 cell = floor(vUv * vec2(140.0, 85.0));
        float r = hash(cell);
        if (r > 0.991) {
          float tw = 0.65 + 0.35 * sin(uTime * 2.5 + r * 90.0);
          col += vec3(0.95, 0.97, 1.0) * smoothstep(0.25, 0.85, uNight) * tw * (h - 0.3);
        }
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // ---- Shadow Map Pack Shader (RGBA depth) ----
  const SHADOW_VS = `
    attribute vec3 aPos;
    uniform mat4 uLightMVP;
    void main() {
      gl_Position = uLightMVP * vec4(aPos, 1.0);
    }
  `;
  const SHADOW_FS = `
    ${PREC}
    vec4 packDepth(float d) {
      vec4 enc = vec4(1.0, 255.0, 65025.0, 16581375.0) * d;
      enc = fract(enc);
      enc -= enc.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0);
      return enc;
    }
    void main() {
      gl_FragColor = packDepth(gl_FragCoord.z);
    }
  `;

  // ---- Main Lit Textured + Shadowed Shader ----
  const MAIN_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    uniform mat4 uVP;
    uniform mat4 uModel;
    uniform mat3 uNormalMat;
    uniform mat4 uLightVP;
    uniform vec3 uScale;
    uniform vec2 uUvTile;
    uniform float uIsBox;
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying vec4 vShadowPos;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(uNormalMat * aNorm);
      if (uIsBox > 0.5) {
        vec3 an = abs(aNorm);
        vec2 span = an.x > 0.5 ? uScale.zy : (an.y > 0.5 ? uScale.xz : uScale.xy);
        vUv = aUv * span / uUvTile;
      } else {
        vUv = aUv / uUvTile;
      }
      vShadowPos = uLightVP * wp;
      gl_Position = uVP * wp;
    }
  `;
  const MAIN_FS = `
    ${PREC}
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying vec4 vShadowPos;

    uniform sampler2D uTex;
    uniform sampler2D uShadowMap;
    uniform vec3 uColor;
    uniform float uAlpha;
    uniform vec3 uEmissive;
    uniform float uSpec;
    uniform float uUnlit;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uSkyAmbient;
    uniform vec3 uGroundAmbient;
    uniform vec3 uFogColor;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform vec3 uEyePos;
    uniform vec3 uPointPos[6];
    uniform vec3 uPointCol[6];
    uniform float uPointCount;
    uniform float uShadowEnabled;

    float unpackDepth(vec4 c) {
      return dot(c, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0));
    }

    float calcShadow(vec3 N, vec3 L) {
      if (uShadowEnabled < 0.5) return 1.0;
      vec3 sp = vShadowPos.xyz / vShadowPos.w;
      sp = sp * 0.5 + 0.5;
      if (sp.x < 0.0 || sp.x > 1.0 || sp.y < 0.0 || sp.y > 1.0 || sp.z > 1.0) return 1.0;
      float bias = max(0.0022, 0.0065 * (1.0 - max(0.0, dot(N, L))));
      float texel = 1.0 / 1024.0;
      float sum = 0.0;
      // 3x3 soft PCF kernel
      for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
          float sd = unpackDepth(texture2D(uShadowMap, sp.xy + vec2(float(x), float(y)) * texel * 1.35));
          sum += (sp.z - bias <= sd) ? 1.0 : 0.0;
        }
      }
      float sh = sum / 9.0;
      // Smooth edge fade
      float edge = smoothstep(0.0, 0.08, min(min(sp.x, 1.0 - sp.x), min(sp.y, 1.0 - sp.y)));
      return mix(1.0, sh, edge);
    }

    void main() {
      vec3 albedo = texture2D(uTex, vUv).rgb * uColor;
      if (uUnlit > 0.5) {
        vec3 col = albedo + uEmissive;
        float dist = length(vWorldPos - uEyePos);
        float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
        gl_FragColor = vec4(mix(col, uFogColor, fog), uAlpha);
        return;
      }

      vec3 N = normalize(vNormal);
      vec3 L = normalize(uSunDir);
      vec3 V = normalize(uEyePos - vWorldPos);

      float ndl = max(0.0, dot(N, L));
      float shadow = ndl > 0.001 ? calcShadow(N, L) : 0.0;

      // Hemisphere ambient
      float hemi = N.y * 0.5 + 0.5;
      vec3 amb = mix(uGroundAmbient, uSkyAmbient, hemi);
      // Subtle grounded AO near excavation pit floor
      float lowAo = mix(0.84, 1.0, clamp((vWorldPos.y + 0.8) / 1.4, 0.0, 1.0));
      amb *= lowAo;

      vec3 lit = albedo * amb;
      lit += albedo * uSunColor * ndl * mix(0.18, 1.0, shadow);

      // Subtle rim / sky specular
      vec3 H = normalize(L + V);
      float spec = pow(max(0.0, dot(N, H)), 36.0) * uSpec * shadow;
      lit += uSunColor * spec * 0.55;

      // Warm Fresnel rim glow for readability
      float rim = pow(1.0 - max(0.0, dot(N, V)), 3.0) * 0.10;
      lit += uSkyAmbient * rim;

      // Warm indoor / garden point lights (visible at dusk/night)
      for (int i = 0; i < 6; i++) {
        if (float(i) < uPointCount) {
          vec3 pd = uPointPos[i] - vWorldPos;
          float d2 = dot(pd, pd);
          float att = 1.0 / (1.0 + d2 * 0.24);
          float pndl = max(0.18, dot(N, normalize(pd)));
          lit += albedo * uPointCol[i] * att * pndl;
        }
      }

      // Soft highlight compression so close indoor lamps never blow walls out to flat white
      lit = lit / (vec3(1.0) + max(lit - vec3(0.65), vec3(0.0)) * 0.85);
      lit += uEmissive;

      float dist = length(vWorldPos - uEyePos);
      float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      gl_FragColor = vec4(mix(lit, uFogColor, fog * 0.85), uAlpha);
    }
  `;

  // ---- Engine Class ----
  class Engine3D {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext("webgl", {
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true, // allows PNG screenshot export
      }) || canvas.getContext("experimental-webgl", { preserveDrawingBuffer: true });
      if (!gl) throw new Error("WebGL not supported");
      this.gl = gl;

      this.textures = createTextures(gl);
      this.skyProg = linkProgram(gl, SKY_VS, SKY_FS);
      this.shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS);
      this.mainProg = linkProgram(gl, MAIN_VS, MAIN_FS);

      this.meshes = {
        box: this._uploadMesh(makeUnitBox()),
        cylinder: this._uploadMesh(makeCylinder(14)),
        cone: this._uploadMesh(makeCone(14)),
        sphere: this._uploadMesh(makeSphere(9, 12)),
        gable: this._uploadMesh(makeGable()),
        quad: this._uploadMesh(makeQuad()),
      };

      // Cache uniform/attrib locations
      this.mainLoc = this._getLocs(this.mainProg, [
        "uVP","uModel","uNormalMat","uLightVP","uScale","uUvTile","uIsBox",
        "uTex","uShadowMap","uColor","uAlpha","uEmissive","uSpec","uUnlit",
        "uSunDir","uSunColor","uSkyAmbient","uGroundAmbient",
        "uFogColor","uFogNear","uFogFar","uEyePos","uPointCount","uShadowEnabled",
        "uPointPos","uPointCol"
      ], ["aPos","aNorm","aUv"]);
      this.shadowLoc = this._getLocs(this.shadowProg, ["uLightMVP"], ["aPos"]);
      this.skyLoc = this._getLocs(this.skyProg, ["uSkyTop","uSkyHorizon","uSunScreen","uSunColor","uNight","uTime"], ["aPos","aUv"]);

      // Shadow map FBO (1024x1024 RGBA)
      this.shadowSize = 1024;
      this._initShadowFBO();

      // Reusable matrices
      this.matView = M3.mat4();
      this.matProj = M3.mat4();
      this.matVP = M3.mat4();
      this.matInvVP = M3.mat4();
      this.matModel = M3.mat4();
      this.matNormal = new Float32Array(9);
      this.matLightView = M3.mat4();
      this.matLightProj = M3.mat4();
      this.matLightVP = M3.mat4();
      this.matLightMVP = M3.mat4();

      // Camera orbit state
      this.cam = {
        yaw: 0.72,
        pitch: 0.56,
        dist: 17.5,
        target: [0, 1.3, 0.3],
        eye: [12, 10, 12],
        // smooth target
        tYaw: 0.72,
        tPitch: 0.56,
        tDist: 17.5,
        tTarget: [0, 1.3, 0.3],
      };

      this.timeOfDay = 0.38;
      this.elapsed = 0;
      this.particles = [];
      this.pointLights = [];

      // Frame draw queues
      this.opaqueList = [];
      this.transList = [];
      this.ghostList = [];

      this.resize();
    }

    _uploadMesh(data) {
      const gl = this.gl;
      const vboPos = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.pos), gl.STATIC_DRAW);

      const vboNorm = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.norm), gl.STATIC_DRAW);

      const vboUv = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vboUv);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.uv), gl.STATIC_DRAW);

      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.idx), gl.STATIC_DRAW);

      return { vboPos, vboNorm, vboUv, ibo, count: data.idx.length, isBox: data.isBox };
    }

    _getLocs(prog, uniforms, attribs) {
      const gl = this.gl;
      const out = { u: {}, a: {} };
      for (const name of uniforms) {
        let loc = gl.getUniformLocation(prog, name);
        if (loc === null) loc = gl.getUniformLocation(prog, name + "[0]");
        out.u[name] = loc;
      }
      for (const name of attribs) out.a[name] = gl.getAttribLocation(prog, name);
      return out;
    }

    _initShadowFBO() {
      const gl = this.gl;
      this.shadowTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.shadowSize, this.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize);

      this.shadowFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shadowTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      this.shadowOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.aspect = w / h;
    }

    updateCamera(dt) {
      const c = this.cam;
      const k = 1 - Math.exp(-10 * dt);
      if (this.fpv && this.fpv.active) {
        const f = this.fpv;
        f.yaw += (f.tYaw - f.yaw) * Math.min(1, k * 1.4);
        f.pitch += (f.tPitch - f.pitch) * Math.min(1, k * 1.4);
        const cp = Math.cos(f.pitch);
        c.eye = [f.x, f.y, f.z];
        c.target = [f.x + Math.sin(f.yaw) * cp, f.y + Math.sin(f.pitch), f.z + Math.cos(f.yaw) * cp];
        M3.mat4LookAt(this.matView, c.eye, c.target, [0, 1, 0]);
        M3.mat4Perspective(this.matProj, M3.degToRad(66), this.aspect, 0.08, 160);
        M3.mat4Mul(this.matVP, this.matProj, this.matView);
        M3.mat4Invert(this.matInvVP, this.matVP);
        return;
      }
      c.yaw += (c.tYaw - c.yaw) * k;
      c.pitch += (c.tPitch - c.pitch) * k;
      c.dist += (c.tDist - c.dist) * k;
      for (let i = 0; i < 3; i++) c.target[i] += (c.tTarget[i] - c.target[i]) * k;

      const cp = Math.cos(c.pitch);
      c.eye = [
        c.target[0] + Math.sin(c.yaw) * cp * c.dist,
        c.target[1] + Math.sin(c.pitch) * c.dist,
        c.target[2] + Math.cos(c.yaw) * cp * c.dist,
      ];
      M3.mat4LookAt(this.matView, c.eye, c.target, [0, 1, 0]);
      M3.mat4Perspective(this.matProj, M3.degToRad(38), this.aspect, 0.35, 160);
      M3.mat4Mul(this.matVP, this.matProj, this.matView);
      M3.mat4Invert(this.matInvVP, this.matVP);
    }

    screenToRay(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
      const pNear = M3.transformVec4(this.matInvVP, [nx, ny, -1, 1]);
      const pFar = M3.transformVec4(this.matInvVP, [nx, ny, 1, 1]);
      const near = [pNear[0] / pNear[3], pNear[1] / pNear[3], pNear[2] / pNear[3]];
      const far = [pFar[0] / pFar[3], pFar[1] / pFar[3], pFar[2] / pFar[3]];
      return { ro: near, rd: M3.norm(M3.sub(far, near)) };
    }

    worldToScreen(pos) {
      const v = M3.transformVec4(this.matVP, [pos[0], pos[1], pos[2], 1]);
      if (v[3] <= 0.01) return null;
      const rect = this.canvas.getBoundingClientRect();
      const nx = v[0] / v[3];
      const ny = v[1] / v[3];
      if (nx < -1.15 || nx > 1.15 || ny < -1.15 || ny > 1.15) return null;
      return {
        x: rect.left + (nx * 0.5 + 0.5) * rect.width,
        y: rect.top + (1 - (ny * 0.5 + 0.5)) * rect.height,
      };
    }

    // Atmosphere palette from timeOfDay in [0, 1]
    getAtmosphere() {
      const t = this.timeOfDay;
      // 0.0 dawn, 0.38 bright day, 0.70 golden sunset, 0.92 night
      const keyframes = [
        { t: 0.00, top: [0.22,0.30,0.52], hor: [0.95,0.68,0.52], sun: [1.0,0.72,0.52], skyA: [0.55,0.58,0.72], gndA: [0.32,0.28,0.26], night: 0.35, elev: 0.28, azim: -1.15 },
        { t: 0.28, top: [0.30,0.58,0.88], hor: [0.80,0.90,0.97], sun: [1.0,0.96,0.88], skyA: [0.60,0.69,0.82], gndA: [0.38,0.36,0.30], night: 0.0,  elev: 0.72, azim: -0.58 },
        { t: 0.50, top: [0.28,0.56,0.90], hor: [0.82,0.91,0.98], sun: [1.0,0.97,0.92], skyA: [0.64,0.72,0.84], gndA: [0.40,0.38,0.32], night: 0.0,  elev: 1.05, azim: 0.30 },
        { t: 0.74, top: [0.18,0.22,0.44], hor: [0.92,0.52,0.30], sun: [1.0,0.58,0.28], skyA: [0.46,0.39,0.46], gndA: [0.24,0.18,0.16], night: 0.35, elev: 0.24, azim: 1.15 },
        { t: 0.90, top: [0.04,0.06,0.14], hor: [0.10,0.14,0.25], sun: [0.32,0.40,0.62], skyA: [0.13,0.17,0.28], gndA: [0.07,0.08,0.12], night: 1.0,  elev: 0.65, azim: 1.55 },
        { t: 1.00, top: [0.04,0.06,0.14], hor: [0.10,0.14,0.25], sun: [0.32,0.40,0.62], skyA: [0.13,0.17,0.28], gndA: [0.07,0.08,0.12], night: 1.0,  elev: 0.65, azim: 1.55 },
      ];
      let a = keyframes[0], b = keyframes[1];
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (t >= keyframes[i].t && t <= keyframes[i + 1].t) {
          a = keyframes[i]; b = keyframes[i + 1]; break;
        }
      }
      const u = (b.t === a.t) ? 0 : M3.clamp((t - a.t) / (b.t - a.t), 0, 1);
      const elev = M3.lerp(a.elev, b.elev, u);
      const azim = M3.lerp(a.azim, b.azim, u);
      const sunDir = M3.norm([Math.sin(azim) * Math.cos(elev), Math.sin(elev), Math.cos(azim) * Math.cos(elev) + 0.42]);
      return {
        top: M3.lerpRgb(a.top, b.top, u),
        hor: M3.lerpRgb(a.hor, b.hor, u),
        sun: M3.lerpRgb(a.sun, b.sun, u),
        skyA: M3.lerpRgb(a.skyA, b.skyA, u),
        gndA: M3.lerpRgb(a.gndA, b.gndA, u),
        night: M3.lerp(a.night, b.night, u),
        sunDir,
      };
    }

    beginFrame() {
      this.opaqueList.length = 0;
      this.transList.length = 0;
      this.ghostList.length = 0;
      this.pointLights.length = 0;
    }

    pushDraw(item) {
      if (item.isGhost) this.ghostList.push(item);
      else if ((item.alpha !== undefined && item.alpha < 0.985) || item.transparent) this.transList.push(item);
      else this.opaqueList.push(item);
    }

    pushLight(pos, color) {
      if (this.pointLights.length < 6) this.pointLights.push({ pos, color });
    }

    spawnParticles(pos, count, colorHex, opts = {}) {
      const rgb = M3.hexToRgb(colorHex);
      const speed = opts.speed ?? 2.6;
      const spread = opts.spread ?? 0.35;
      const gravity = opts.gravity ?? 7.8;
      const size = opts.size ?? 0.085;
      const lifeBase = opts.life ?? 0.55;
      const upBias = opts.upBias ?? 2.2;
      for (let i = 0; i < count; i++) {
        this.particles.push({
          pos: [
            pos[0] + (Math.random() - 0.5) * spread,
            pos[1] + (Math.random() - 0.5) * spread * 0.6,
            pos[2] + (Math.random() - 0.5) * spread,
          ],
          vel: [
            (Math.random() - 0.5) * speed,
            upBias * (0.5 + Math.random() * 0.7),
            (Math.random() - 0.5) * speed,
          ],
          rot: [Math.random() * 3, Math.random() * 3, Math.random() * 3],
          color: opts.rainbow ? M3.hexToRgb(["#ffd166","#ef476f","#06d6a0","#ffffff","#f4a261"][i % 5]) : rgb,
          size: size * (0.65 + Math.random() * 0.7),
          life: lifeBase * (0.7 + Math.random() * 0.6),
          maxLife: lifeBase,
          gravity,
          shape: opts.shape || "box",
        });
      }
      if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vel[1] -= p.gravity * dt;
        p.pos[0] += p.vel[0] * dt;
        p.pos[1] += p.vel[1] * dt;
        p.pos[2] += p.vel[2] * dt;
        p.rot[0] += 5 * dt;
        p.rot[1] += 4 * dt;
        if (p.pos[1] < -0.55) {
          p.pos[1] = -0.55;
          p.vel[1] *= -0.25;
          p.vel[0] *= 0.6;
          p.vel[2] *= 0.6;
        }
      }
    }

    _bindMeshAttrs(mesh, locs) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboPos);
      gl.enableVertexAttribArray(locs.a.aPos);
      gl.vertexAttribPointer(locs.a.aPos, 3, gl.FLOAT, false, 0, 0);

      if (locs.a.aNorm !== undefined && locs.a.aNorm >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboNorm);
        gl.enableVertexAttribArray(locs.a.aNorm);
        gl.vertexAttribPointer(locs.a.aNorm, 3, gl.FLOAT, false, 0, 0);
      }
      if (locs.a.aUv !== undefined && locs.a.aUv >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboUv);
        gl.enableVertexAttribArray(locs.a.aUv);
        gl.vertexAttribPointer(locs.a.aUv, 2, gl.FLOAT, false, 0, 0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
    }

    render(dt) {
      this.elapsed += dt;
      this.resize();
      this.updateCamera(dt);
      this.updateParticles(dt);

      const gl = this.gl;
      const atmo = this.getAtmosphere();

      // Build light matrices covering the whole lot
      const lightPos = M3.scale(atmo.sunDir, 26);
      M3.mat4LookAt(this.matLightView, lightPos, [0, 1.5, 0], [0, 1, 0]);
      M3.mat4Ortho(this.matLightProj, -13.5, 13.5, -13.5, 13.5, 4, 56);
      M3.mat4Mul(this.matLightVP, this.matLightProj, this.matLightView);

      // ---- Pass 1: Shadow Map ----
      if (this.shadowOk) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);

        gl.useProgram(this.shadowProg);
        let boundMesh = null;
        for (const item of this.opaqueList) {
          if (item.noShadow) continue;
          const mesh = this.meshes[item.shape || "box"];
          if (mesh !== boundMesh) {
            this._bindMeshAttrs(mesh, this.shadowLoc);
            boundMesh = mesh;
          }
          M3.mat4TRS(this.matModel, item.pos, item.rot, item.size);
          M3.mat4Mul(this.matLightMVP, this.matLightVP, this.matModel);
          gl.uniformMatrix4fv(this.shadowLoc.u.uLightMVP, false, this.matLightMVP);
          gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      // ---- Pass 2: Screen Setup & Sky Gradient ----
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(atmo.hor[0], atmo.hor[1], atmo.hor[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.useProgram(this.skyProg);
      this._bindMeshAttrs(this.meshes.quad, this.skyLoc);
      gl.uniform3fv(this.skyLoc.u.uSkyTop, atmo.top);
      gl.uniform3fv(this.skyLoc.u.uSkyHorizon, atmo.hor);
      const sunWorld = M3.scale(atmo.sunDir, 50);
      const sv = M3.transformVec4(this.matVP, [sunWorld[0], sunWorld[1], sunWorld[2], 1]);
      if (sv[3] > 0) {
        gl.uniform3f(this.skyLoc.u.uSunScreen, sv[0] / sv[3] * 0.5 + 0.5, sv[1] / sv[3] * 0.5 + 0.5, 1.0);
      } else {
        gl.uniform3f(this.skyLoc.u.uSunScreen, 0.5, 0.8, 0.0);
      }
      gl.uniform3fv(this.skyLoc.u.uSunColor, atmo.sun);
      gl.uniform1f(this.skyLoc.u.uNight, atmo.night);
      gl.uniform1f(this.skyLoc.u.uTime, this.elapsed);
      gl.drawElements(gl.TRIANGLES, this.meshes.quad.count, gl.UNSIGNED_SHORT, 0);

      // ---- Pass 3: Main Lit Opaque World ----
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      gl.useProgram(this.mainProg);
      const u = this.mainLoc.u;
      gl.uniformMatrix4fv(u.uVP, false, this.matVP);
      gl.uniformMatrix4fv(u.uLightVP, false, this.matLightVP);
      gl.uniform3fv(u.uSunDir, atmo.sunDir);
      gl.uniform3fv(u.uSunColor, atmo.sun);
      gl.uniform3fv(u.uSkyAmbient, atmo.skyA);
      gl.uniform3fv(u.uGroundAmbient, atmo.gndA);
      gl.uniform3fv(u.uFogColor, atmo.hor);
      gl.uniform1f(u.uFogNear, 28);
      gl.uniform1f(u.uFogFar, 88);
      gl.uniform3fv(u.uEyePos, this.cam.eye);
      gl.uniform1f(u.uShadowEnabled, this.shadowOk ? 1.0 : 0.0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(u.uShadowMap, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.uTex, 0);

      // Upload up to 6 point lights
      const pPos = new Float32Array(18);
      const pCol = new Float32Array(18);
      const pCount = Math.min(6, this.pointLights.length);
      for (let i = 0; i < pCount; i++) {
        pPos.set(this.pointLights[i].pos, i * 3);
        pCol.set(this.pointLights[i].color, i * 3);
      }
      gl.uniform3fv(u.uPointPos, pPos);
      gl.uniform3fv(u.uPointCol, pCol);
      gl.uniform1f(u.uPointCount, pCount);

      const drawItem = (item) => {
        const mesh = this.meshes[item.shape || "box"];
        this._bindMeshAttrs(mesh, this.mainLoc);
        M3.mat4TRS(this.matModel, item.pos, item.rot, item.size);
        M3.mat3NormalFromTRS(this.matNormal, item.rot, item.size);
        gl.uniformMatrix4fv(u.uModel, false, this.matModel);
        gl.uniformMatrix3fv(u.uNormalMat, false, this.matNormal);
        gl.uniform3fv(u.uScale, item.size);
        const tile = item.uvTile ?? 1.2;
        gl.uniform2f(u.uUvTile, Array.isArray(tile) ? tile[0] : tile, Array.isArray(tile) ? tile[1] : tile);
        gl.uniform1f(u.uIsBox, mesh.isBox && item.worldUV !== false ? 1.0 : 0.0);

        gl.bindTexture(gl.TEXTURE_2D, this.textures.get(item.tex || "white"));
        const col = item.colorRgb || [1, 1, 1];
        gl.uniform3fv(u.uColor, col);
        gl.uniform1f(u.uAlpha, item.alpha ?? 1.0);
        const em = item.emissive || [0, 0, 0];
        gl.uniform3fv(u.uEmissive, em);
        gl.uniform1f(u.uSpec, item.spec ?? 0.08);
        gl.uniform1f(u.uUnlit, item.unlit ? 1.0 : 0.0);
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      };

      for (const item of this.opaqueList) drawItem(item);

      // ---- Pass 4: Transparent & Cutaway Objects (sorted back-to-front) ----
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);

      const eye = this.cam.eye;
      this.transList.sort((a, b) => {
        const da = (a.pos[0]-eye[0])**2 + (a.pos[1]-eye[1])**2 + (a.pos[2]-eye[2])**2;
        const db = (b.pos[0]-eye[0])**2 + (b.pos[1]-eye[1])**2 + (b.pos[2]-eye[2])**2;
        return db - da;
      });
      for (const item of this.transList) drawItem(item);

      // ---- Pass 5: Blueprint Ghost Highlights ----
      this.ghostList.sort((a, b) => {
        const da = (a.pos[0]-eye[0])**2 + (a.pos[1]-eye[1])**2 + (a.pos[2]-eye[2])**2;
        const db = (b.pos[0]-eye[0])**2 + (b.pos[1]-eye[1])**2 + (b.pos[2]-eye[2])**2;
        return db - da;
      });
      for (const item of this.ghostList) drawItem(item);

      // ---- Pass 6: Dynamic Particles ----
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      for (const p of this.particles) {
        const s = p.size * Math.min(1, p.life / (p.maxLife * 0.45));
        drawItem({
          shape: p.shape,
          pos: p.pos,
          rot: p.rot,
          size: [s, s, s],
          tex: "white",
          colorRgb: p.color,
          unlit: true,
          alpha: Math.min(1, p.life / 0.25),
        });
      }

      gl.disable(gl.BLEND);
    }
  }

  window.Engine3D = Engine3D;
})();
