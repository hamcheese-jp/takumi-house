// Architectural pre-construction sketch & CAD drawing renderer (Canvas2D, zero-dep)
// Generates live reactive visualizations so players plan with drawings before seeing the real 3D build!
(function () {
  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width || 360));
    const h = Math.max(190, Math.round(rect.height || 230));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function sketchLine(ctx, x0, y0, x1, y1, color, lw, overshoot) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const ov = overshoot || 0;
    const ux = (dx / len) * ov, uy = (dy / len) * ov;
    ctx.save();
    ctx.strokeStyle = color || "#2c2a26";
    ctx.lineWidth = lw || 1.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0 - ux, y0 - uy);
    ctx.lineTo(x1 + ux, y1 + uy);
    ctx.stroke();
    ctx.restore();
  }

  function fillPoly(ctx, pts, fill, stroke, lw) {
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1.2;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDimLine(ctx, x0, y0, x1, y1, label, color, vertical) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Tick marks
    const t = 4;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(x0 - t, y0); ctx.lineTo(x0 + t, y0);
      ctx.moveTo(x1 - t, y1); ctx.lineTo(x1 + t, y1);
    } else {
      ctx.moveTo(x0, y0 - t); ctx.lineTo(x0, y0 + t);
      ctx.moveTo(x1, y1 - t); ctx.lineTo(x1, y1 + t);
    }
    ctx.stroke();
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
    if (vertical) {
      ctx.translate(mx - 10, my);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
    } else {
      ctx.fillText(label, mx, my - 8);
    }
    ctx.restore();
  }

  function drawTree(ctx, x, y, r, color1, color2) {
    ctx.save();
    // Soft ground shadow
    ctx.fillStyle = "rgba(42, 66, 48, 0.16)";
    ctx.beginPath();
    ctx.ellipse(x + 4, y + 3, r * 0.95, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk
    ctx.strokeStyle = "#6c4e35";
    ctx.lineWidth = Math.max(2.2, r * 0.18);
    ctx.beginPath();
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x, y - r * 1.15);
    ctx.stroke();
    // Watercolor foliage puffs
    ctx.fillStyle = color1;
    ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 1.35, r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.38, y - r * 1.32, r * 0.58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color2;
    ctx.beginPath(); ctx.arc(x, y - r * 1.65, r * 0.72, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(42, 58, 42, 0.55)";
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(x, y - r * 1.52, r * 0.85, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
    ctx.restore();
  }

  // Helper to resolve real color palette from selected material styles
  function resolvePalette(bp, styles) {
    const pick = (k, fallback) => {
      if (!bp || !bp.getStyleItem || !styles) return fallback;
      const item = bp.getStyleItem(styles, k);
      return item || fallback;
    };
    return {
      siding: pick("siding", { color: "#f0ece3", name: "白漆喰" }),
      roof: pick("roof", { color: "#3f4b56", name: "和瓦", hasSolar: false }),
      sash: pick("sash", { color: "#2d3035", name: "ブラック" }),
      tree: pick("tree", { color: "#86b078", alt: "#a4ca90", name: "紅葉モミジ" }),
    };
  }

  function shadeHex(hex, delta) {
    if (!hex || hex[0] !== "#" || hex.length !== 7) return hex || "#dad1c1";
    const c = (i) => Math.max(0, Math.min(255, parseInt(hex.slice(i, i + 2), 16) + delta));
    return `rgb(${c(1)},${c(3)},${c(5)})`;
  }

  // -------------------------------------------------------------------
  // 1. Hand-drawn Watercolor Architectural Isometric Perspective Sketch
  //    Uses ONE exact 3D->2D projection (proj(x,y,z)) so EVERY wall, annex,
  //    roof, solar panel, balcony, carport, car, and garden aligns 100%!
  // -------------------------------------------------------------------
  function drawPerspective(canvas, plan, bp, diag, styles) {
    const { ctx, w, h } = fitCanvas(canvas);
    const floors = plan.floors || 2;
    const isL = plan.shape === "l_shape" || plan.shape === "l_west";
    const isLWest = plan.shape === "l_west";
    const rt = plan.roofType || "gable";
    const cp = plan.carport || "none";
    const gd = plan.garden || "lawn";
    const pal = resolvePalette(bp, styles);
    const wallFront = pal.siding.color || "#f0ece3";
    const wallSide = shadeHex(wallFront, -26);
    const wallTop = shadeHex(wallFront, 12);
    const roofCol = pal.roof.color || "#3f4b56";
    const roofDark = shadeHex(roofCol, -22);
    const sashCol = pal.sash.color || "#2d3035";

    // Warm sketchbook paper + faint drafting grid
    const paper = ctx.createLinearGradient(0, 0, 0, h);
    paper.addColorStop(0, "#fdf9f1");
    paper.addColorStop(1, "#f3ebdc");
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(110, 130, 155, 0.08)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 18) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 0; gy < h; gy += 18) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    // Watercolor sky wash & horizon lawn
    const skyH = h * 0.72;
    const sky = ctx.createLinearGradient(0, 0, 0, skyH);
    sky.addColorStop(0, "rgba(148, 198, 232, 0.50)");
    sky.addColorStop(0.6, "rgba(214, 234, 245, 0.30)");
    sky.addColorStop(1, "rgba(255, 246, 224, 0.05)");
    ctx.fillStyle = sky;
    ctx.fillRect(6, 6, w - 12, skyH - 6);

    ctx.fillStyle = "rgba(252, 219, 130, 0.52)";
    ctx.beginPath(); ctx.arc(w * 0.14, h * 0.25, Math.min(w, h) * 0.068, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    const cloud = (cx, cy, s) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 22 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 11 * s, cy + 3 * s, 13 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 12 * s, cy + 3 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    cloud(w * 0.26, h * 0.21, 0.85);
    cloud(w * 0.76, h * 0.18, 0.95);

    const lawnY = h * 0.62;
    const lawn = ctx.createLinearGradient(0, lawnY, 0, h - 6);
    lawn.addColorStop(0, "rgba(176, 210, 152, 0.35)");
    lawn.addColorStop(1, "rgba(138, 176, 122, 0.28)");
    ctx.fillStyle = lawn;
    ctx.fillRect(6, lawnY, w - 12, h - lawnY - 6);

    // Real-world house dimensions matching blueprints.js (meters!)
    const M = 0.91;
    const HW = 4 * M;   // 3.64m (total width 7.28m)
    const HD = 3 * M;   // 2.73m (total depth 5.46m)
    const FH = 2.65;
    const foundH = 0.45;
    const wallTopY = foundH + floors * FH;
    const topPeakY = rt === "flat" ? wallTopY + 2.35 : (rt === "shed" ? wallTopY + 1.85 : wallTopY + HD * 0.45);

    // Single exact 3D camera projection (South-East 3/4 view: +X right-back, +Z left-front -> OR classic South-front view!)
    // Use crisp 3/4 Axonometric where:
    //   +X (East)  goes right & slightly up:   (0.88, -0.24)
    //   +Z (South) goes down-left slightly:    (-0.46, +0.30) -> wait: flip so +X right, -Z back-right (South facing viewer!)
    // Even clearer for Japanese houses (South = front entrance & LDK facing us!):
    //   +X (East)  -> (+0.94, +0.16)   [front-south wall faces down-left slightly]
    //   -Z (North) -> (+0.42, -0.34)   [east wall clearly visible on right!]
    //   +Y (Up)    -> (0,     -1.00)
    const xMin = isLWest ? -HW - 1.2 : -HW - 0.8;
    const xMax = cp === "wide" ? HW + 4.9 : (cp === "single" ? HW + 3.2 : HW + 1.0);
    const zMin = isL ? -HD - 2.3 : -HD - 0.6;
    const zMax = gd !== "lawn" ? HD + 2.4 : HD + 1.2;

    const rawP = (x, y, z) => [x * 0.92 - z * 0.44, -y + x * 0.14 + z * 0.28];
    // Compute exact bounding box of ALL visible extremes so the house NEVER clips or sits off-center!
    let bMinX = 1e9, bMaxX = -1e9, bMinY = 1e9, bMaxY = -1e9;
    for (const x of [xMin, xMax]) {
      for (const y of [0, topPeakY]) {
        for (const z of [zMin, zMax]) {
          const [px, py] = rawP(x, y, z);
          if (px < bMinX) bMinX = px; if (px > bMaxX) bMaxX = px;
          if (py < bMinY) bMinY = py; if (py > bMaxY) bMaxY = py;
        }
      }
    }
    const padX = 28, padTop = 36, padBot = 24;
    const scale = Math.min((w - padX * 2) / (bMaxX - bMinX), (h - padTop - padBot) / (bMaxY - bMinY));
    const midX = (bMinX + bMaxX) * 0.5;
    const midY = (bMinY + bMaxY) * 0.5;
    const ox = w * 0.5 - midX * scale;
    const oy = padTop + (h - padTop - padBot) * 0.5 - midY * scale;

    const P = (x, y, z) => {
      const [px, py] = rawP(x, y, z);
      return [ox + px * scale, oy + py * scale];
    };
    const face = (pts3d, fill, stroke, lw = 1.15) => fillPoly(ctx, pts3d.map(([x, y, z]) => P(x, y, z)), fill, stroke, lw);
    const line3 = (a, b, color, lw = 1.1) => {
      const p1 = P(...a), p2 = P(...b);
      sketchLine(ctx, p1[0], p1[1], p2[0], p2[1], color, lw, 0);
    };
    const box3 = (x0, y0, z0, x1, y1, z1, fSouth, fEast, fTop, stroke = "#322c26", lw = 1.15) => {
      if (fSouth) face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], fSouth, stroke, lw);
      if (fEast)  face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], fEast, stroke, lw);
      if (fTop)   face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], fTop, stroke, lw);
    };

    // 1. Ground lot base & shadow
    face([[xMin - 0.5, 0, zMax + 0.5], [xMax + 0.5, 0, zMax + 0.5], [xMax + 0.5, 0, zMin - 0.4], [xMin - 0.5, 0, zMin - 0.4]], "rgba(182, 206, 158, 0.55)", "rgba(85, 112, 74, 0.25)", 0.9);
    // Soft contact shadow under house
    face([[-HW + 0.2, 0.01, HD + 0.25], [HW + 0.9, 0.01, HD + 0.25], [HW + 0.9, 0.01, -HD + 0.2], [-HW + 0.2, 0.01, -HD + 0.2]], "rgba(32, 42, 34, 0.16)", null, 0);

    // 2. Back Annex Wing (L-shape NE or Reverse L-shape NW) — drawn BEFORE main house (painter's algorithm!)
    if (isL) {
      const ax0 = isLWest ? -4 * M : 1 * M;
      const ax1 = isLWest ? -1 * M : 4 * M;
      const az0 = -5 * M, az1 = -3 * M;
      box3(ax0, 0, az0, ax1, foundH, az1, "#aba8a0", "#918e86", null, "#3a342c", 1.0);
      box3(ax0, foundH, az0, ax1, wallTopY, az1, wallFront, wallSide, null, "#3a342c", 1.2);
      box3(ax0 - 0.16, wallTopY, az0 - 0.16, ax1 + 0.16, wallTopY + 0.24, az1 + 0.16, "#3b434d", "#2a3038", "#48525e", "#1f2429", 1.1);
      // Small north-west/east accent window on annex east side
      face([[ax1 + 0.02, foundH + 1.1, az0 + 0.4], [ax1 + 0.02, foundH + 1.1, az1 - 0.4], [ax1 + 0.02, foundH + 2.1, az1 - 0.4], [ax1 + 0.02, foundH + 2.1, az0 + 0.4]], "#95c2e2", sashCol, 1.0);
    }

    // 3. Garden / Deck / Zen / Terrace in front of South wall (exact Z alignment!)
    if (gd === "deck") {
      box3(-1.4 * M, 0, HD, 3.0 * M, 0.34, HD + 1.85, "#9c6d42", "#845834", "#c79764", "#4f341d", 1.0);
      for (let gx = -1.1 * M; gx < 3.0 * M; gx += 0.72) {
        line3([gx, 0.35, HD], [gx, 0.35, HD + 1.85], "rgba(79,52,29,0.32)", 0.7);
      }
      // Subtle privacy slat rail along front edge of deck
      box3(-1.4 * M, 0.34, HD + 1.78, 3.0 * M, 1.0, HD + 1.85, "#b3804e", "#8e6036", "#c79764", "#4f341d", 0.9);
    } else if (gd === "zen") {
      face([[-3.3 * M, 0.02, HD], [2.4 * M, 0.02, HD], [2.4 * M, 0.02, HD + 2.0], [-3.3 * M, 0.02, HD + 2.0]], "#dfdbd2", "#8f8b81", 0.9);
      for (let i = 0; i < 4; i++) {
        const [sx, sy] = P(-2.3 * M + i * 1.15 * M, 0.06, HD + 1.0 + (i % 2 ? 0.25 : -0.2));
        ctx.fillStyle = "#6e7378";
        ctx.beginPath(); ctx.ellipse(sx, sy, 0.28 * scale, 0.14 * scale, 0.1, 0, Math.PI * 2); ctx.fill();
      }
      const [rx, ry] = P(-2.7 * M, 0.22, HD + 0.75);
      ctx.fillStyle = "#5c6268";
      ctx.beginPath(); ctx.ellipse(rx, ry, 0.34 * scale, 0.24 * scale, 0, 0, Math.PI * 2); ctx.fill();
    } else if (gd === "terrace") {
      box3(-0.9 * M, 0, HD, 3.2 * M, 0.22, HD + 2.0, "#b6b0a6", "#9f998f", "#d5cec3", "#6b655c", 0.95);
      for (let tx = -0.2; tx <= 2.6; tx += 0.95) line3([tx, 0.23, HD], [tx, 0.23, HD + 2.0], "rgba(95,88,78,0.28)", 0.7);
      box3(0.4, 0.22, HD + 1.15, 1.9, 0.56, HD + 1.6, "#8c5c34", "#6e4726", "#b8824e", "#4a3019", 0.85);
    } else {
      // Standard modest wood deck + entry step
      box3(0.2, 0, HD, 2.9, 0.30, HD + 1.0, "#9c6d42", "#845834", "#c79764", "#4f341d", 0.95);
      box3(-2.9, 0, HD, -1.6, 0.16, HD + 0.85, "#b6b3ac", "#9b9891", "#cbc8c0", "#55524c", 0.85);
    }

    // 4. Main House Foundation & Walls (exact 3D coords!)
    box3(-HW, 0, -HD, HW, foundH, HD, "#b4b1aa", "#9a9790", null, "#3a342c", 1.15);
    box3(-HW, foundH, -HD, HW, wallTopY, HD, wallFront, wallSide, null, "#322c26", 1.4);

    // Subtle horizontal story dividing lines + windows/doors/balcony aligned to exact face planes!
    for (let f = 0; f < floors; f++) {
      const y0 = foundH + f * FH;
      const y1 = y0 + FH;
      if (f > 0) {
        line3([-HW, y0, HD], [HW, y0, HD], "rgba(65,55,44,0.28)", 0.85);
        line3([HW, y0, HD], [HW, y0, -HD], "rgba(65,55,44,0.24)", 0.8);
      }
      if (f === 0) {
        // Entrance door (South-West x: -2.7..-1.8) + crisp canopy
        face([[-2.7, y0 + 0.05, HD + 0.01], [-1.8, y0 + 0.05, HD + 0.01], [-1.8, y0 + 2.08, HD + 0.01], [-2.7, y0 + 2.08, HD + 0.01]], "#7c4e29", "#332111", 1.1);
        box3(-2.88, y0 + 2.12, HD, -1.62, y0 + 2.26, HD + 0.56, "#2c3138", "#1e2228", "#434a54", "#1b1f24", 0.9);
        // Wide LDK sliding window (South-East x: -0.2..2.9)
        face([[-0.2, y0 + 0.08, HD + 0.01], [2.9, y0 + 0.08, HD + 0.01], [2.9, y0 + 2.08, HD + 0.01], [-0.2, y0 + 2.08, HD + 0.01]], "#a8cfe6", sashCol, 1.3);
        line3([1.35, y0 + 0.08, HD + 0.01], [1.35, y0 + 2.08, HD + 0.01], sashCol, 1.0);
        // Floor-heating subtle orange indicator inside LDK floor edge
        if (plan.floorHeat && plan.floorHeat !== "none") {
          ctx.save();
          ctx.setLineDash([4, 3]);
          line3([-0.1, y0 + 0.14, HD + 0.03], [2.8, y0 + 0.14, HD + 0.03], plan.floorHeat === "hotwater" ? "#e85d35" : "#d97706", 2.0);
          ctx.restore();
        }
        // Seismic X-damper subtle red brace indicator on shear wall between door & window
        if (plan.seismic === "damper") {
          line3([-1.45, y0 + 0.15, HD + 0.02], [-0.55, y0 + 2.15, HD + 0.02], "rgba(196,48,48,0.88)", 2.0);
          line3([-0.55, y0 + 0.15, HD + 0.02], [-1.45, y0 + 2.15, HD + 0.02], "rgba(196,48,48,0.88)", 2.0);
        }
      } else {
        // Upper floor windows neatly spaced
        face([[-2.6, y0 + 0.85, HD + 0.01], [-0.8, y0 + 0.85, HD + 0.01], [-0.8, y0 + 2.05, HD + 0.01], [-2.6, y0 + 2.05, HD + 0.01]], "#a8cfe6", sashCol, 1.2);
        face([[0.3, y0 + (f === 1 ? 0.12 : 0.72), HD + 0.01], [2.9, y0 + (f === 1 ? 0.12 : 0.72), HD + 0.01], [2.9, y0 + 2.08, HD + 0.01], [0.3, y0 + 2.08, HD + 0.01]], "#a8cfe6", sashCol, 1.2);
        line3([1.6, y0 + (f === 1 ? 0.12 : 0.72), HD + 0.01], [1.6, y0 + 2.08, HD + 0.01], sashCol, 0.9);
        if (f === 1) {
          // Real 3D extruded 2F Balcony (matches blueprints.js exact south overhang!)
          box3(0.0, y0 - 0.12, HD, 3.2, y0 + 0.05, HD + 0.98, "#b0aba0", "#959086", "#d0c8ba", "#4a4238", 0.95);
          box3(0.0, y0 + 0.05, HD + 0.90, 3.2, y0 + 1.00, HD + 0.98, "rgba(255,255,255,0.52)", "rgba(220,220,215,0.65)", "#8b5c34", "#4a4238", 0.95);
          line3([3.2, y0 + 1.00, HD], [3.2, y0 + 1.00, HD + 0.98], "#8b5c34", 1.8);
          line3([0.0, y0 + 1.00, HD + 0.98], [3.2, y0 + 1.00, HD + 0.98], "#8b5c34", 1.8);
        }
      }
      // East side wall accent window (exact YZ plane x = HW + 0.01!)
      face([[HW + 0.01, y0 + 0.95, 0.9], [HW + 0.01, y0 + 0.95, -0.7], [HW + 0.01, y0 + 2.00, -0.7], [HW + 0.01, y0 + 2.00, 0.9]], "#8cb7d6", sashCol, 1.1);
    }

    // 5. Roof Geometry — 100% mathematically locked to [-HW-EX, +HW+EX] x [-HD-EZ, +HD+EZ]!
    const EX = 0.48, EZ = 0.56;
    if (rt === "gable") {
      const rH = HD * 0.45;
      const ridgeY = wallTopY + rH;
      // Painter's order from SE camera: North slope (back) -> East gable triangle -> South slope (front)
      face([[-HW - EX, wallTopY - 0.14, -HD - EZ], [HW + EX, wallTopY - 0.14, -HD - EZ], [HW + EX, ridgeY + 0.10, 0], [-HW - EX, ridgeY + 0.10, 0]], roofDark, "#20262d", 1.1);
      face([[HW, wallTopY, HD], [HW, wallTopY, -HD], [HW, ridgeY, 0]], wallSide, "#322c26", 1.25);
      // Main South roof slope (exact planar quad!)
      face([[-HW - EX, wallTopY - 0.14, HD + EZ], [HW + EX, wallTopY - 0.14, HD + EZ], [HW + EX, ridgeY + 0.10, 0], [-HW - EX, ridgeY + 0.10, 0]], roofCol, "#1e242b", 1.45);
      // Crisp ridge beam cap
      line3([-HW - EX, ridgeY + 0.10, 0], [HW + EX, ridgeY + 0.10, 0], "#1e242b", 2.2);
      // Solar PV array lying 100% coplanar on the South roof slope!
      if (pal.roof.hasSolar) {
        const slopeY = (z) => ridgeY + 0.16 - (z / (HD + EZ)) * (rH + 0.24);
        face([[-2.4, slopeY(0.55), 0.55], [2.4, slopeY(0.55), 0.55], [2.4, slopeY(2.35), 2.35], [-2.4, slopeY(2.35), 2.35]], "#1b3a66", "#93c5fd", 1.0);
        for (let sx = -0.8; sx <= 0.8; sx += 1.6) line3([sx, slopeY(0.55), 0.55], [sx, slopeY(2.35), 2.35], "rgba(186,230,253,0.65)", 0.7);
        line3([-2.4, slopeY(1.45), 1.45], [2.4, slopeY(1.45), 1.45], "rgba(186,230,253,0.65)", 0.7);
      }
    } else if (rt === "shed") {
      // Exact planar mono-pitch: North (-HD) low = wallTopY, South (+HD) high = wallTopY + rise!
      const rise = 1.65;
      const roofY = (z) => wallTopY + ((z + HD + EZ) / ((HD + EZ) * 2)) * rise;
      // Watertight South clerestory wall & East tapered triangle wall
      face([[-HW, wallTopY, HD], [HW, wallTopY, HD], [HW, roofY(HD), HD], [-HW, roofY(HD), HD]], wallFront, "#322c26", 1.25);
      face([[HW, wallTopY, HD], [HW, wallTopY, -HD], [HW, roofY(-HD), -HD], [HW, roofY(HD), HD]], wallSide, "#322c26", 1.25);
      // Clean thick fascia roof slab (exact coplanar edges!)
      const yS = roofY(HD + EZ), yN = roofY(-HD - EZ);
      // Top surface
      face([[-HW - EX, yS + 0.14, HD + EZ], [HW + EX, yS + 0.14, HD + EZ], [HW + EX, yN + 0.14, -HD - EZ], [-HW - EX, yN + 0.14, -HD - EZ]], roofCol, "#1c2229", 1.45);
      // South fascia thickness
      face([[-HW - EX, yS, HD + EZ], [HW + EX, yS, HD + EZ], [HW + EX, yS + 0.14, HD + EZ], [-HW - EX, yS + 0.14, HD + EZ]], "#232a32", "#1c2229", 1.0);
      // East fascia thickness
      face([[HW + EX, yS, HD + EZ], [HW + EX, yN, -HD - EZ], [HW + EX, yN + 0.14, -HD - EZ], [HW + EX, yS + 0.14, HD + EZ]], "#1c2229", "#1c2229", 1.0);
      if (pal.roof.hasSolar) {
        face([[-2.2, roofY(0.1) + 0.18, 0.1], [2.2, roofY(0.1) + 0.18, 0.1], [2.2, roofY(2.1) + 0.18, 2.1], [-2.2, roofY(2.1) + 0.18, 2.1]], "#1b3a66", "#93c5fd", 0.95);
      }
    } else {
      // Exact 3D Flat Rooftop Terrace (inner wood deck + 4 thick parapet walls + coping + penthouse + pergola!)
      const pTop = wallTopY + 1.08;
      const pt = 0.28;
      // Back parapet walls (North & West)
      box3(-HW, wallTopY, -HD, HW, pTop, -HD + pt, shadeHex(wallFront, -8), null, "#2c3138", "#322c26", 0.9);
      box3(-HW, wallTopY, -HD, -HW + pt, pTop, HD, null, wallSide, "#2c3138", "#322c26", 0.9);
      // Rooftop wooden deck floor recessed inside parapet walls!
      face([[-HW + pt, wallTopY + 0.16, -HD + pt], [HW - pt, wallTopY + 0.16, -HD + pt], [HW - pt, wallTopY + 0.16, HD - pt], [-HW + pt, wallTopY + 0.16, HD - pt]], "#c79764", "#6e4b2a", 0.8);
      // Penthouse access box seated squarely on rooftop floor
      box3(-2.85, wallTopY + 0.16, -2.05, -0.95, wallTopY + 2.25, -0.25, wallFront, wallSide, "#2d3238", "#322c26", 1.1);
      // Rooftop wooden pergola seated squarely on deck
      for (const [px, pz] of [[0.4, -1.7], [2.7, -1.7], [0.4, 0.6], [2.7, 0.6]]) {
        line3([px, wallTopY + 0.16, pz], [px, wallTopY + 2.05, pz], "#6b472a", 2.0);
      }
      for (let bz = -1.7; bz <= 0.61; bz += 0.57) {
        line3([0.3, wallTopY + 2.05, bz], [2.8, wallTopY + 2.05, bz], "#9c6d42", 2.2);
      }
      // Front parapet walls (South & East) drawn last with crisp dark aluminum coping!
      box3(-HW, wallTopY, HD - pt, HW, pTop, HD, wallFront, wallSide, "#2c3138", "#322c26", 1.2);
      box3(HW - pt, wallTopY, -HD, HW, pTop, HD, wallFront, wallSide, "#2c3138", "#322c26", 1.2);
      // Rooftop greenery accent
      const [gx, gy] = P(1.6, wallTopY + 0.5, 1.35);
      ctx.fillStyle = "#569650";
      ctx.beginPath(); ctx.arc(gx, gy, 0.34 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(gx + 0.36 * scale, gy + 0.08 * scale, 0.24 * scale, 0, Math.PI * 2); ctx.fill();
    }

    // 6. Carport (exact 3D right side of house, sharing the exact same projection!)
    if (cp !== "none") {
      const isWide = cp === "wide";
      const cx0 = HW + 0.25;
      const cx1 = cx0 + (isWide ? 4.35 : 2.65);
      const cz0 = -0.35, cz1 = 3.65;
      const cpH = 2.45;
      // Concrete parking pad
      face([[cx0 - 0.1, 0.02, cz1 + 0.2], [cx1 + 0.15, 0.02, cz1 + 0.2], [cx1 + 0.15, 0.02, cz0 - 0.2], [cx0 - 0.1, 0.02, cz0 - 0.2]], "#cfcdc6", "#7a7770", 0.85);
      // Back posts
      const colXs = isWide ? [cx0 + 0.2, cx1 - 0.2] : [cx1 - 0.2];
      for (const px of colXs) {
        line3([px, 0, cz0 + 0.3], [px, cpH, cz0 + 0.3], "#2c3138", 2.6);
      }
      // Simple 3D car boxes neatly centered beneath roof!
      const carN = isWide ? 2 : 1;
      for (let i = 0; i < carN; i++) {
        const kx = cx0 + (isWide ? 0.55 + i * 1.95 : 0.55);
        box3(kx, 0.15, cz0 + 0.85, kx + 1.48, 0.72, cz1 - 0.35, i === 0 ? "#cbd5e1" : "#64748b", i === 0 ? "#94a3b8" : "#475569", i === 0 ? "#e2e8f0" : "#7b8ca2", "#334155", 0.85);
        box3(kx + 0.12, 0.72, cz0 + 1.15, kx + 1.36, 1.24, cz1 - 0.95, "#e2e8f0", "#cbd5e1", "#f1f5f9", "#334155", 0.8);
      }
      // Front posts
      for (const px of colXs) {
        line3([px, 0, cz1 - 0.3], [px, cpH, cz1 - 0.3], "#2c3138", 2.8);
      }
      // Carport roof canopy (wood soffit underneath for wide SC!)
      if (isWide) {
        box3(cx0, cpH, cz0, cx1, cpH + 0.18, cz1, "#2c3138", "#1f2429", "#383f48", "#1e2228", 1.2);
        face([[cx0 + 0.08, cpH - 0.01, cz1 - 0.08], [cx1 - 0.08, cpH - 0.01, cz1 - 0.08], [cx1 - 0.08, cpH - 0.01, cz0 + 0.08], [cx0 + 0.08, cpH - 0.01, cz0 + 0.08]], "#b98452", null, 0);
      } else {
        box3(cx0, cpH, cz0, cx1, cpH + 0.12, cz1, "#2c3138", "#1f2429", "rgba(96, 134, 166, 0.62)", "#1e2228", 1.15);
      }
    }

    // 7. Symbol Tree placed cleanly in yard without blocking house!
    const [tx, ty] = P(-HW - 0.85, 0, HD - 0.35);
    drawTree(ctx, tx, ty, Math.max(8, 0.62 * scale), pal.tree.color || "#86b078", pal.tree.alt || "#a4ca90");

    // 8. Non-overlapping specification badges top-right
    ctx.save();
    const tags = [];
    if (rt === "flat") tags.push("屋上テラス＋パーゴラ");
    else if (rt === "shed") tags.push("片流れモダン屋根");
    else tags.push("切妻屋根");
    if (plan.floorHeat === "hotwater") tags.push("温水床暖房");
    else if (plan.floorHeat === "electric") tags.push("PTC床暖房");
    if (plan.vent === "type1") tags.push("第1種全熱換気");
    if (plan.seismic === "damper") tags.push("制震ダンパー");

    let tagY = 12;
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "right";
    for (const tag of tags.slice(0, 4)) {
      const tw = ctx.measureText(tag).width + 11;
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.strokeStyle = "rgba(44,62,85,0.32)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(w - 10 - tw, tagY, tw, 16, 4) : ctx.rect(w - 10 - tw, tagY, tw, 16);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2b3b4e";
      ctx.fillText(tag, w - 15.5, tagY + 11);
      tagY += 19;
    }
    ctx.restore();

    // Crisp drafting sheet border + title + red architect stamp
    ctx.strokeStyle = "rgba(110, 92, 68, 0.36)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    ctx.fillStyle = "rgba(252,248,240,0.92)";
    ctx.fillRect(10, 10, 174, 26);
    ctx.strokeStyle = "rgba(140, 110, 74, 0.35)";
    ctx.strokeRect(10, 10, 174, 26);
    ctx.fillStyle = "#2b2520";
    ctx.font = "bold 10px sans-serif";
    ctx.fillText(`完成予想パース（${floors}F・${isL ? (isLWest ? "逆L字" : "L字") : "長方"}）`, 16, 22);
    ctx.fillStyle = "#7a6d5d";
    ctx.font = "8px sans-serif";
    ctx.fillText("PLAN SKETCH ※実物は着工後のお楽しみ", 16, 32);

    ctx.save();
    ctx.translate(w - 30, h - 24);
    ctx.rotate(-0.08);
    ctx.strokeStyle = "rgba(192, 54, 42, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-18, -11, 36, 22);
    ctx.fillStyle = "rgba(192, 54, 42, 0.88)";
    ctx.font = "bold 8.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("基本設計", 0, -2);
    ctx.fillText("イメージ", 0, 8);
    ctx.restore();
  }

  // -------------------------------------------------------------------
  // 2. Authentic CAD Blueprint Floor Plan (1F / 2F / 3F)
  // -------------------------------------------------------------------
  function drawFloorPlan(canvas, plan, bp, floorNum) {
    const { ctx, w, h } = fitCanvas(canvas);
    const fl = Math.min(plan.floors || 2, Math.max(1, floorNum || 1));
    const isL = plan.shape === "l_shape" || plan.shape === "l_west";
    const isLWest = plan.shape === "l_west";
    const cp = plan.carport || "none";
    const gd = plan.garden || "lawn";
    const M = bp.M || 0.91;

    // Classic architectural blueprint navy
    ctx.fillStyle = "#0e2b47";
    ctx.fillRect(0, 0, w, h);

    // Fine white CAD grid
    ctx.strokeStyle = "rgba(180, 220, 255, 0.08)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 0; gy < h; gy += 16) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    // Outer frame border
    ctx.strokeStyle = "rgba(215, 238, 255, 0.72)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // Coordinate transform from world meters (x: -6..+7.5, z: -5.8..+5.5) into blueprint viewport
    const lotW = 14.5, lotD = 11.4;
    const drawW = w - 76, drawH = h - 54;
    const scale = Math.min(drawW / lotW, drawH / lotD);
    const cx = w * 0.44;
    const cy = h * 0.50;
    const wx = (m) => cx + m * scale;
    const wz = (m) => cy + m * scale; // +z is South (bottom)

    // Lot boundary (120m² assumed: 12m × 10m centered slightly right for carport)
    const lx0 = wx(-4.9), lx1 = wx(7.1), lz0 = wz(-5.1), lz1 = wz(4.9);
    ctx.save();
    ctx.setLineDash([7, 3, 2, 3]);
    ctx.strokeStyle = "rgba(130, 210, 255, 0.45)";
    ctx.lineWidth = 1.0;
    ctx.strokeRect(lx0, lz0, lx1 - lx0, lz1 - lz0);
    ctx.restore();
    ctx.fillStyle = "rgba(160, 220, 255, 0.65)";
    ctx.font = "8px sans-serif";
    ctx.fillText("敷地境界 120.0m²", lx0 + 4, lz0 + 10);

    // Structural column grid lines (通り芯 X1-X5, Y1-Y4)
    const HW = 4 * M, HD = 3 * M;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "rgba(120, 200, 255, 0.25)";
    ctx.lineWidth = 0.8;
    const xCols = [-4, -2, 0, 2, 4];
    xCols.forEach((xm, i) => {
      const px = wx(xm * M);
      ctx.beginPath(); ctx.moveTo(px, lz0 - 6); ctx.lineTo(px, wz(HD) + 14); ctx.stroke();
      ctx.fillStyle = "#8cd3ff"; ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`X${i + 1}`, px, lz0 - 11);
    });
    const yRows = [-3, -1, 1, 3];
    yRows.forEach((zm, i) => {
      const py = wz(zm * M);
      ctx.beginPath(); ctx.moveTo(lx0 - 10, py); ctx.lineTo(wx(HW) + 16, py); ctx.stroke();
      ctx.fillStyle = "#8cd3ff"; ctx.font = "bold 8px sans-serif"; ctx.textAlign = "right";
      ctx.fillText(`Y${4 - i}`, lx0 - 13, py + 3);
    });
    ctx.restore();

    // Carport parking space on 1F
    if (fl === 1 && cp !== "none") {
      const isWide = cp === "wide";
      const px0 = wx(isWide ? 3.05 : 3.35), pw = (isWide ? 4.45 : 2.65) * scale;
      const py0 = wz(2.65), pd = 4.25 * scale;
      ctx.save();
      ctx.fillStyle = "rgba(125, 211, 252, 0.14)";
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 2]);
      ctx.fillRect(px0, py0, pw, pd);
      ctx.strokeRect(px0, py0, pw, pd);
      ctx.setLineDash([]);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isWide ? "CP 2台木調SC" : "CP 1台片持ち", px0 + pw * 0.5, py0 + 11);
      // Car box icon(s)
      const n = isWide ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const kx = px0 + (isWide ? 0.35 + i * 2.1 : 0.48) * scale;
        ctx.strokeStyle = "rgba(224,242,254,0.7)";
        ctx.strokeRect(kx, py0 + 1.0 * scale, 1.65 * scale, 2.7 * scale);
      }
      ctx.restore();
    }

    // Main House Floor Area footprint
    const mx0 = wx(-HW), mx1 = wx(HW), mz0 = wz(-HD), mz1 = wz(HD);
    ctx.fillStyle = "rgba(220, 240, 255, 0.10)";
    ctx.fillRect(mx0, mz0, mx1 - mx0, mz1 - mz0);

    // L-Shape / Reverse L-Shape Annex footprint
    if (isL) {
      const ax0 = wx((isLWest ? -4 : 1) * M), ax1 = wx((isLWest ? -1 : 4) * M), az0 = wz(-5 * M), az1 = wz(-3 * M);
      ctx.fillStyle = "rgba(220, 240, 255, 0.14)";
      ctx.fillRect(ax0, az0, ax1 - ax0, az1 - az0);
      ctx.strokeStyle = "#f0f9ff";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(ax0, az1); ctx.lineTo(ax0, az0); ctx.lineTo(ax1, az0); ctx.lineTo(ax1, az1);
      ctx.stroke();
      ctx.fillStyle = "#e0f2fe";
      ctx.font = "bold 8.5px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(fl === 1 ? "袖・和室 3帖" : (fl === 2 ? "袖・書斎 3帖" : "袖・趣味室"), (ax0 + ax1) * 0.5, (az0 + az1) * 0.5 + 3);
      drawDimLine(ctx, ax0, az0 - 8, ax1, az0 - 8, "2,730", "#93c5fd", false);
    }

    // Outdoor garden zone on 1F CAD blueprint
    if (fl === 1 && gd !== "lawn") {
      const gx0 = wx(gd === "zen" ? -3.5 * M : -1.5 * M);
      const gx1 = wx(gd === "zen" ? 1.9 * M : 3.1 * M);
      const gz0 = wz(HD), gz1 = wz(HD + (gd === "terrace" ? 2.1 : 1.85));
      ctx.save();
      ctx.fillStyle = gd === "deck" ? "rgba(217, 155, 82, 0.25)" : (gd === "zen" ? "rgba(226, 232, 240, 0.18)" : "rgba(186, 230, 253, 0.20)");
      ctx.strokeStyle = gd === "deck" ? "#fdba74" : "#bae6fd";
      ctx.setLineDash([3, 2]);
      ctx.fillRect(gx0, gz0, gx1 - gx0, gz1 - gz0);
      ctx.strokeRect(gx0, gz0, gx1 - gx0, gz1 - gz0);
      ctx.setLineDash([]);
      ctx.fillStyle = "#e0f2fe"; ctx.font = "bold 7.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(gd === "deck" ? "ワイドウッドデッキ" : (gd === "zen" ? "枯山水・飛び石" : "タイルテラス"), (gx0 + gx1) * 0.5, (gz0 + gz1) * 0.5 + 3);
      ctx.restore();
    }

    // Exterior thick walls
    ctx.strokeStyle = "#f0f9ff";
    ctx.lineWidth = 2.2;
    ctx.strokeRect(mx0, mz0, mx1 - mx0, mz1 - mz0);

    // Interior room partitions & labels per floor
    ctx.strokeStyle = "rgba(224, 242, 254, 0.72)";
    ctx.lineWidth = 1.0;
    const roomLabel = (tx, tz, title, sub) => {
      ctx.fillStyle = "#f0f9ff";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(title, wx(tx * M), wz(tz * M) - (sub ? 2 : -2));
      if (sub) {
        ctx.fillStyle = "rgba(186, 230, 253, 0.85)";
        ctx.font = "7.5px sans-serif";
        ctx.fillText(sub, wx(tx * M), wz(tz * M) + 9);
      }
    };

    if (fl === 1) {
      // Stairwell + Genkan + Bath + Tatami nook + LDK
      ctx.strokeRect(wx(-4 * M), wz(-3 * M), 2 * M * scale, 2 * M * scale); // bath
      ctx.strokeRect(wx(-4 * M), wz(1 * M), 2 * M * scale, 2 * M * scale);  // genkan
      ctx.strokeRect(wx(-2 * M), wz(-2 * M), 1 * M * scale, 3 * M * scale); // stair
      for (let i = 1; i <= 9; i++) {
        const sy = wz(-2 * M + (i / 10) * 3 * M);
        ctx.beginPath(); ctx.moveTo(wx(-2 * M), sy); ctx.lineTo(wx(-1 * M), sy); ctx.stroke();
      }
      // Tatami corner
      ctx.fillStyle = "rgba(163, 230, 53, 0.14)";
      ctx.fillRect(wx(1.8 * M), wz(0.85 * M), 2.1 * M * scale, 2.05 * M * scale);
      ctx.strokeRect(wx(1.8 * M), wz(0.85 * M), 2.1 * M * scale, 2.05 * M * scale);

      // Floor heating coils inside LDK!
      if (plan.floorHeat && plan.floorHeat !== "none") {
        ctx.save();
        ctx.strokeStyle = plan.floorHeat === "hotwater" ? "#fb923c" : "#facc15";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ly = wz(-1.6 * M + i * 0.42 * M);
          const lxA = wx(-0.5 * M), lxB = wx(3.3 * M);
          if (i === 0) ctx.moveTo(lxA, ly);
          ctx.lineTo(i % 2 === 0 ? lxB : lxA, ly);
          if (i < 5) ctx.lineTo(i % 2 === 0 ? lxB : lxA, wz(-1.6 * M + (i + 1) * 0.42 * M));
        }
        ctx.stroke();
        ctx.fillStyle = plan.floorHeat === "hotwater" ? "#fdba74" : "#fde047";
        ctx.font = "bold 7.5px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(plan.floorHeat === "hotwater" ? "温水床暖" : "PTC床暖", wx(-0.5 * M), wz(-2.05 * M));
        ctx.restore();
      }

      // Type-1 Heat-exchange ducts overlay
      if (plan.vent === "type1") {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(wx(-2.8 * M), wz(-0.3 * M));
        ctx.lineTo(wx(3.2 * M), wz(-0.3 * M));
        ctx.moveTo(wx(1.5 * M), wz(-0.3 * M));
        ctx.lineTo(wx(1.5 * M), wz(2.1 * M));
        ctx.moveTo(wx(-2.8 * M), wz(-0.3 * M));
        ctx.lineTo(wx(-2.8 * M), wz(-2.2 * M));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(wx(-3.2 * M), wz(-0.6 * M), 0.7 * M * scale, 0.55 * M * scale);
        ctx.fillStyle = "#082032"; ctx.font = "bold 7px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("V1", wx(-2.85 * M), wz(-0.22 * M));
        ctx.restore();
      }

      // Seismic dampers red X markers on shear corners
      if (plan.seismic === "damper") {
        ctx.save();
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 2.0;
        const markX = (tx, tz) => {
          const px = wx(tx * M), py = wz(tz * M);
          ctx.beginPath();
          ctx.moveTo(px - 5, py - 5); ctx.lineTo(px + 5, py + 5);
          ctx.moveTo(px + 5, py - 5); ctx.lineTo(px - 5, py + 5);
          ctx.stroke();
        };
        markX(2.9, -2.8);
        markX(-3.8, 1.85);
        markX(-3.8, -0.5);
        ctx.fillStyle = "#fca5a5"; ctx.font = "bold 7.5px sans-serif"; ctx.textAlign = "right";
        ctx.fillText("×制震ダンパー", wx(3.85 * M), wz(-2.25 * M));
        ctx.restore();
      }

      roomLabel(-3.0, -2.0, "浴室", "2帖");
      roomLabel(-3.0, 2.0, "玄関", "土間");
      roomLabel(1.5, -0.5, "LDK", "約16帖");
      roomLabel(2.85, 1.85, "畳コーナー", "2帖");
      roomLabel(-1.5, -0.5, "階段", "UP");
    } else if (fl === 2) {
      // 2F rooms + south balcony
      ctx.beginPath();
      ctx.moveTo(wx(0), wz(-3 * M)); ctx.lineTo(wx(0), wz(3 * M));
      ctx.stroke();
      ctx.strokeRect(wx(-2 * M), wz(-2 * M), 1 * M * scale, 3 * M * scale); // stair hall
      // South Balcony
      const by0 = wz(HD), by1 = wz(HD + 1.1);
      ctx.fillStyle = "rgba(186, 230, 253, 0.16)";
      ctx.fillRect(wx(-0.4), by0, 4.4 * scale, by1 - by0);
      ctx.strokeRect(wx(-0.4), by0, 4.4 * scale, by1 - by0);
      roomLabel(1.9, 3.65, "バルコニー", "");
      roomLabel(2.0, 0, "主寝室", "約8帖");
      roomLabel(-2.6, 0, "洋室", "約6帖");
      roomLabel(-1.5, -0.5, "階段", "DN");
    } else {
      // 3F Sky Lounge
      ctx.strokeRect(wx(-2 * M), wz(-2 * M), 1 * M * scale, 3 * M * scale);
      roomLabel(1.2, -0.2, "スカイラウンジ", "大開口南窓");
      roomLabel(-2.6, 0, "マルチ部屋", "納戸/書斎");
      roomLabel(-1.5, -0.5, "階段", "DN");
    }

    // Highlight South sliding glass opening
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(wx(0.2 * M), mz1); ctx.lineTo(wx(3.2 * M), mz1); ctx.stroke();

    // Dimension lines
    drawDimLine(ctx, mx0, mz1 + (fl === 2 ? 22 : 13), mx1, mz1 + (fl === 2 ? 22 : 13), "7,280 mm (8M)", "#bae6fd", false);
    drawDimLine(ctx, mx0 - 14, mz0, mx0 - 14, mz1, "5,460 (6M)", "#bae6fd", true);

    // North Compass Symbol top-right
    const nx = w - 26, ny = 28;
    ctx.strokeStyle = "#bae6fd"; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(nx, ny, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath(); ctx.moveTo(nx, ny - 10); ctx.lineTo(nx - 4, ny + 2); ctx.lineTo(nx + 4, ny + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f0f9ff"; ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("N", nx, ny + 9);

    // Title block bottom-right
    const bw = 152, bh = 32;
    ctx.fillStyle = "rgba(9, 29, 50, 0.90)";
    ctx.fillRect(w - bw - 8, h - bh - 8, bw, bh);
    ctx.strokeStyle = "rgba(215, 238, 255, 0.7)";
    ctx.lineWidth = 1.0;
    ctx.strokeRect(w - bw - 8, h - bh - 8, bw, bh);
    ctx.fillStyle = "#f0f9ff"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(`${fl}階平面図（CADイメージ）`, w - bw, h - bh + 5);
    ctx.fillStyle = "#93c5fd"; ctx.font = "8px sans-serif";
    ctx.fillText(`建ぺい ${bp.coveragePct}% / 容積 ${bp.farPct}% / ${bp.floorAreaM2}m²`, w - bw, h - bh + 18);
  }

  // -------------------------------------------------------------------
  // 3. Elevation & Structural Section Concept Drawing (South + Cut)
  // -------------------------------------------------------------------
  function drawElevation(canvas, plan, bp, diag, styles) {
    const { ctx, w, h } = fitCanvas(canvas);
    const floors = plan.floors || 2;
    const rt = plan.roofType || "gable";
    const pal = resolvePalette(bp, styles);
    const elevWall = pal.siding.color || "#f1ece2";
    const elevRoof = pal.roof.color || "#3f4b56";

    // Crisp white architectural drafting sheet
    ctx.fillStyle = "#f7fafc";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(30, 64, 110, 0.08)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 0; gy < h; gy += 16) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1.2; ctx.strokeRect(6, 6, w - 12, h - 12);

    const floorM = 2.70;
    const eaveM = 0.55 + floors * floorM + 0.11;
    const topM = rt === "gable" ? eaveM + 1.15 : (rt === "shed" ? eaveM + 1.65 : eaveM + 2.40);
    const glY = h - 42;
    const maxDrawH = h - 78;
    const sy = maxDrawH / Math.max(9.0, topM + 0.8);
    const Y = (m) => glY - m * sy;

    // Ground line (GL ±0)
    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(16, glY); ctx.lineTo(w - 16, glY); ctx.stroke();
    ctx.fillStyle = "#64748b"; ctx.font = "bold 8.5px sans-serif"; ctx.textAlign = "left";
    ctx.fillText("GL ±0", 16, glY + 11);

    // LEFT HALF: South Elevation (南立面)
    const ex = w * 0.28;
    const ew = Math.min(130, w * 0.34);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(ex - ew * 0.5, Y(0.38), ew, glY - Y(0.38)); // foundation visible
    ctx.fillStyle = elevWall;
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1.3;
    ctx.fillRect(ex - ew * 0.5, Y(eaveM), ew, Y(0.38) - Y(eaveM));
    ctx.strokeRect(ex - ew * 0.5, Y(eaveM), ew, Y(0.38) - Y(eaveM));
    // Windows
    for (let f = 0; f < floors; f++) {
      const fy0 = Y(0.55 + f * floorM + 2.15), fy1 = Y(0.55 + f * floorM + 0.15 + (f > 0 ? 0.65 : 0));
      ctx.fillStyle = "#93c5fd";
      ctx.fillRect(ex + ew * 0.02, fy0, ew * 0.36, fy1 - fy0);
      ctx.strokeRect(ex + ew * 0.02, fy0, ew * 0.36, fy1 - fy0);
      ctx.fillStyle = f === 0 ? "#8c5b34" : "#93c5fd";
      ctx.fillRect(ex - ew * 0.36, fy0 + 2, ew * 0.19, fy1 - fy0 - 2);
      ctx.strokeRect(ex - ew * 0.36, fy0 + 2, ew * 0.19, fy1 - fy0 - 2);
    }
    // Roof elevation profile
    if (rt === "gable") {
      fillPoly(ctx, [[ex - ew * 0.56, Y(eaveM)], [ex + ew * 0.56, Y(eaveM)], [ex + ew * 0.56, Y(eaveM + 1.15)], [ex - ew * 0.56, Y(eaveM + 1.15)]], elevRoof, "#1e293b", 1.3);
    } else if (rt === "shed") {
      fillPoly(ctx, [[ex - ew * 0.56, Y(eaveM + 1.65)], [ex + ew * 0.56, Y(eaveM + 1.65)], [ex + ew * 0.56, Y(eaveM)], [ex - ew * 0.56, Y(eaveM)]], elevWall, "#1e293b", 1.2);
      ctx.fillStyle = elevRoof; ctx.fillRect(ex - ew * 0.58, Y(eaveM + 1.72), ew * 1.16, 4);
    } else {
      ctx.fillStyle = elevWall; ctx.fillRect(ex - ew * 0.5, Y(eaveM + 1.2), ew, Y(eaveM) - Y(eaveM + 1.2));
      ctx.strokeRect(ex - ew * 0.5, Y(eaveM + 1.2), ew, Y(eaveM) - Y(eaveM + 1.2));
      ctx.fillStyle = shadeHex(elevWall, -14); ctx.fillRect(ex - ew * 0.42, Y(eaveM + 2.35), ew * 0.32, Y(eaveM + 1.2) - Y(eaveM + 2.35));
      ctx.strokeRect(ex - ew * 0.42, Y(eaveM + 2.35), ew * 0.32, Y(eaveM + 1.2) - Y(eaveM + 2.35));
    }
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 9.5px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("南立面図", ex, glY + 14);

    // RIGHT HALF: Structural Section Diagram (断面矩計図)
    const sx = w * 0.72;
    const sw = Math.min(115, w * 0.28);
    // Underground mat foundation + crushed stone
    ctx.fillStyle = "#78716c"; ctx.fillRect(sx - sw * 0.55, glY + 9, sw * 1.1, 4);
    ctx.fillStyle = "#94a3b8"; ctx.fillRect(sx - sw * 0.52, glY + 4, sw * 1.04, 6);
    ctx.fillRect(sx - sw * 0.48, Y(0.38), 5, glY + 4 - Y(0.38));
    ctx.fillRect(sx + sw * 0.48 - 5, Y(0.38), 5, glY + 4 - Y(0.38));
    // Section floors + insulation + roof
    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.6;
    ctx.strokeRect(sx - sw * 0.48, Y(eaveM), sw * 0.96, Y(0.38) - Y(eaveM));
    // Insulation pink band inside outer walls
    ctx.fillStyle = "rgba(244, 114, 182, 0.35)";
    ctx.fillRect(sx - sw * 0.46, Y(eaveM), 4, Y(0.55) - Y(eaveM));
    ctx.fillRect(sx + sw * 0.46 - 4, Y(eaveM), 4, Y(0.55) - Y(eaveM));
    ctx.fillStyle = "rgba(56, 189, 248, 0.45)";
    ctx.fillRect(sx - sw * 0.44, Y(0.52), sw * 0.88, 3); // floor insulation
    for (let f = 0; f < floors; f++) {
      const fy = Y(0.55 + f * floorM);
      ctx.fillStyle = "#d4a373";
      ctx.fillRect(sx - sw * 0.48, fy, sw * 0.96, 3);
      if (f === 0 && plan.floorHeat !== "none") {
        ctx.fillStyle = "#ea580c";
        ctx.fillRect(sx - sw * 0.35, fy - 2, sw * 0.7, 2.5); // floor heating layer
      }
      if (f === 0 && plan.vent === "type1") {
        ctx.strokeStyle = "#0284c7"; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(sx - sw * 0.32, fy - floorM * sy + 6); ctx.lineTo(sx + sw * 0.32, fy - floorM * sy + 6); ctx.stroke();
      }
      if (f === 0 && plan.seismic === "damper") {
        ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx - sw * 0.38, fy); ctx.lineTo(sx - sw * 0.14, fy - floorM * sy + 4);
        ctx.moveTo(sx - sw * 0.14, fy); ctx.lineTo(sx - sw * 0.38, fy - floorM * sy + 4);
        ctx.stroke();
      }
    }
    // Roof slope in section
    if (rt === "gable") {
      fillPoly(ctx, [[sx - sw * 0.56, Y(eaveM)], [sx, Y(eaveM + 1.15)], [sx + sw * 0.56, Y(eaveM)]], "rgba(100,116,139,0.25)", "#1e293b", 1.4);
    } else if (rt === "shed") {
      fillPoly(ctx, [[sx - sw * 0.56, Y(eaveM)], [sx + sw * 0.56, Y(eaveM + 1.65)], [sx + sw * 0.56, Y(eaveM)]], "rgba(100,116,139,0.22)", "#1e293b", 1.4);
    } else {
      ctx.fillStyle = "rgba(100,116,139,0.25)";
      ctx.fillRect(sx - sw * 0.50, Y(eaveM + 1.15), sw, Y(eaveM) - Y(eaveM + 1.15));
      ctx.strokeRect(sx - sw * 0.50, Y(eaveM + 1.15), sw, Y(eaveM) - Y(eaveM + 1.15));
    }
    // Reference North setback diagonal dashed line (北側斜線 概念)
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(sx - sw * 0.72, Y(5.0)); ctx.lineTo(sx + sw * 0.58, Y(topM + 1.3)); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#b91c1c"; ctx.font = "7.5px sans-serif"; ctx.textAlign = "left";
    ctx.fillText("斜線検討", sx - sw * 0.72, Y(5.0) - 4);

    // Level height lines right side (with anti-overlap spacing!)
    const marks = [
      [topM, `最高${topM.toFixed(1)}m`],
      ...(floors >= 3 ? [[6.06, "3F FL"]] : []),
      ...(floors >= 2 ? [[3.36, "2F FL"]] : []),
      [0.55, "1F FL"],
      [0.0, "基礎+380/GL"],
    ];
    let lastLabelY = -999;
    marks.forEach(([m, lbl]) => {
      const py = Y(m);
      ctx.strokeStyle = "rgba(30, 64, 110, 0.3)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(sx + sw * 0.50, py); ctx.lineTo(w - 14, py); ctx.stroke();
      const ty = Math.max(py - 2, lastLabelY + 11);
      lastLabelY = ty;
      ctx.fillStyle = "#1e3a5f"; ctx.font = "bold 7.5px sans-serif"; ctx.textAlign = "right";
      ctx.fillText(lbl, w - 14, ty);
    });

    ctx.fillStyle = "#1e293b"; ctx.font = "bold 9.5px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("断面構造図（矩計概念）", sx, glY + 23);

    // Top-left header label
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(`立面・断面図（階高 2,700mm / ${floors}F）`, 14, 21);
    ctx.fillStyle = "#475569"; ctx.font = "8px sans-serif";
    ctx.fillText(`ベタ基礎200・砕石150・UA=${diag ? diag.ua.toFixed(2) : "0.54"}`, 14, 33);
  }

  window.BlueprintDrawer = { drawPerspective, drawFloorPlan, drawElevation };
})();
