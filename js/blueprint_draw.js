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
  // 1. Hand-drawn Watercolor Architectural Perspective Sketch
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
    const wallSide = shadeHex(wallFront, -24);
    const roofCol = pal.roof.color || "#3f4b56";
    const sashCol = pal.sash.color || "#2d3035";

    // Warm sketchbook paper + faint drafting grid
    const paper = ctx.createLinearGradient(0, 0, 0, h);
    paper.addColorStop(0, "#fdf9f1");
    paper.addColorStop(1, "#f4ecdd");
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(110, 130, 155, 0.08)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 18) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 0; gy < h; gy += 18) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    // Watercolor sky wash
    const skyH = h * 0.72;
    const sky = ctx.createLinearGradient(0, 0, 0, skyH);
    sky.addColorStop(0, "rgba(148, 198, 232, 0.55)");
    sky.addColorStop(0.55, "rgba(210, 232, 244, 0.35)");
    sky.addColorStop(1, "rgba(255, 246, 224, 0.08)");
    ctx.fillStyle = sky;
    ctx.fillRect(8, 8, w - 16, skyH - 8);

    // Sun & soft clouds
    ctx.fillStyle = "rgba(252, 219, 130, 0.55)";
    ctx.beginPath(); ctx.arc(w * 0.16, h * 0.22, Math.min(w, h) * 0.075, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    const cloud = (cx, cy, s) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 24 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 12 * s, cy + 3 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 14 * s, cy + 3 * s, 16 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    cloud(w * 0.27, h * 0.20, 0.85);
    cloud(w * 0.78, h * 0.17, 1.0);

    // Distant hills & warm lawn ground
    const groundY = h * 0.76;
    ctx.fillStyle = "rgba(155, 186, 152, 0.28)";
    ctx.beginPath();
    ctx.moveTo(8, groundY);
    ctx.quadraticCurveTo(w * 0.25, groundY - 26, w * 0.52, groundY - 12);
    ctx.quadraticCurveTo(w * 0.78, groundY - 30, w - 8, groundY - 6);
    ctx.lineTo(w - 8, groundY + 12);
    ctx.lineTo(8, groundY + 12);
    ctx.closePath();
    ctx.fill();

    const lawn = ctx.createLinearGradient(0, groundY - 4, 0, h - 8);
    lawn.addColorStop(0, "rgba(164, 200, 142, 0.45)");
    lawn.addColorStop(1, "rgba(130, 166, 114, 0.30)");
    ctx.fillStyle = lawn;
    ctx.fillRect(8, groundY - 4, w - 16, h - groundY - 4);

    // Simple oblique-perspective house projection centered cleanly!
    const s = Math.min(w / 430, h / 255);
    const ox = w * (cp === "wide" ? 0.40 : cp === "single" ? 0.43 : 0.48);
    const baseY = groundY + 10 * s;

    const hw = 78 * s;      // front-half width
    const sideDx = 48 * s;  // right perspective depth X
    const sideDy = -16 * s; // right perspective rise Y
    const foundH = 9 * s;
    const flH = (floors === 3 ? 34 : floors === 1 ? 48 : 40) * s;
    const wallH = flH * floors;
    const topY = baseY - foundH - wallH;

    // Concrete walkway / driveway apron
    fillPoly(ctx, [
      [ox - hw - 18 * s, baseY + 18 * s],
      [ox + hw + sideDx + (cp !== "none" ? 68 : 26) * s, baseY + 18 * s],
      [ox + hw + sideDx + (cp !== "none" ? 56 : 16) * s, baseY + 2 * s],
      [ox - hw - 8 * s, baseY + 2 * s],
    ], "rgba(195, 192, 184, 0.55)", "rgba(95, 92, 86, 0.25)", 0.8);

    // Back L-shape / Reverse L-shape annex peeking out realistically
    if (isL) {
      const ax0 = isLWest ? ox - hw - 18 * s : ox + hw * 0.22;
      const ax1 = isLWest ? ox - hw * 0.20 : ox + hw + 12 * s;
      const asx = 26 * s, asy = -11 * s;
      const aBase = baseY - 22 * s;
      const aTop = aBase - wallH * 0.92;
      fillPoly(ctx, [[ax0, aTop], [ax1, aTop], [ax1, aBase], [ax0, aBase]], wallFront, "#3b352d", 1.1);
      fillPoly(ctx, [[ax1, aTop], [ax1 + asx, aTop + asy], [ax1 + asx, aBase + asy], [ax1, aBase]], wallSide, "#3b352d", 1.1);
      fillPoly(ctx, [[ax0 - 4 * s, aTop - 4 * s], [ax1 + 4 * s, aTop - 4 * s], [ax1 + asx + 4 * s, aTop + asy - 4 * s], [ax0 + asx - 4 * s, aTop + asy - 4 * s]], "#3c434d", "#262a30", 1.1);
      fillPoly(ctx, [[ax0 + 10 * s, aTop + 14 * s], [ax0 + 26 * s, aTop + 14 * s], [ax0 + 26 * s, aTop + 29 * s], [ax0 + 10 * s, aTop + 29 * s]], "#8ab6d6", sashCol, 1.0);
    }

    // Main House Left/Front face (South) & Right face (East)
    const xL = ox - hw, xR = ox + hw;
    const xS = xR + sideDx, yS = baseY + sideDy;

    // Foundation stem wall
    fillPoly(ctx, [[xL, baseY - foundH], [xR, baseY - foundH], [xR, baseY], [xL, baseY]], "#b9b6af", "#3d3932", 1.2);
    fillPoly(ctx, [[xR, baseY - foundH], [xS, yS - foundH], [xS, yS], [xR, baseY]], "#9e9b93", "#3d3932", 1.2);

    // Front exterior wall matching selected siding material!
    const frontWall = ctx.createLinearGradient(xL, topY, xR, baseY);
    frontWall.addColorStop(0, shadeHex(wallFront, 12));
    frontWall.addColorStop(1, wallFront);
    fillPoly(ctx, [[xL, topY], [xR, topY], [xR, baseY - foundH], [xL, baseY - foundH]], frontWall, "#3a342c", 1.5);

    // East side wall (warm shaded tone)
    fillPoly(ctx, [[xR, topY], [xS, topY + sideDy], [xS, yS - foundH], [xR, baseY - foundH]], wallSide, "#3a342c", 1.5);

    // Front outdoor garden style (lawn / wide deck / zen gravel / tile terrace)
    if (gd === "deck") {
      fillPoly(ctx, [[xL + 2 * s, baseY - 2 * s], [xR + 8 * s, baseY - 2 * s], [xR + 14 * s, baseY + 14 * s], [xL - 2 * s, baseY + 14 * s]], "#c08d5a", "#5c3f24", 1.1);
      sketchLine(ctx, xL - 2 * s, baseY + 4 * s, xR + 12 * s, baseY + 4 * s, "#7c522d", 1.6, 0);
      sketchLine(ctx, xL - 2 * s, baseY + 8 * s, xR + 12 * s, baseY + 8 * s, "#7c522d", 1.6, 0);
    } else if (gd === "zen") {
      fillPoly(ctx, [[xL - 12 * s, baseY + 2 * s], [xR + 6 * s, baseY + 2 * s], [xR + 12 * s, baseY + 16 * s], [xL - 18 * s, baseY + 16 * s]], "#dedad0", "#8b877d", 0.9);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = "#6b7075";
        ctx.beginPath(); ctx.ellipse(xL + (10 + i * 32) * s, baseY + (9 + (i % 2) * 3) * s, 9 * s, 3.2 * s, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#5a6066";
      ctx.beginPath(); ctx.ellipse(xL - 4 * s, baseY + 5 * s, 8 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
    } else if (gd === "terrace") {
      fillPoly(ctx, [[xL + 6 * s, baseY - 1 * s], [xR + 6 * s, baseY - 1 * s], [xR + 14 * s, baseY + 15 * s], [xL + 2 * s, baseY + 15 * s]], "#d2cbc0", "#6b655c", 1.0);
      sketchLine(ctx, xL + 42 * s, baseY + 1 * s, xL + 42 * s, baseY + 15 * s, "rgba(80,74,66,0.35)", 0.8, 0);
      sketchLine(ctx, xL + 92 * s, baseY + 1 * s, xL + 92 * s, baseY + 15 * s, "rgba(80,74,66,0.35)", 0.8, 0);
      fillPoly(ctx, [[xL + 74 * s, baseY + 3 * s], [xL + 104 * s, baseY + 3 * s], [xL + 104 * s, baseY + 7 * s], [xL + 74 * s, baseY + 7 * s]], "#9c6d42", "#4a321d", 0.8);
    } else {
      fillPoly(ctx, [
        [xL + 8 * s, baseY - 2 * s],
        [xR - 6 * s, baseY - 2 * s],
        [xR - 2 * s, baseY + 8 * s],
        [xL + 4 * s, baseY + 8 * s],
      ], "#c89b6a", "#5c3f24", 1.0);
    }

    // Subtle floor guide lines + hand-drawn warm windows per floor
    for (let f = 0; f < floors; f++) {
      const fy1 = baseY - foundH - f * flH;
      const fy0 = fy1 - flH;
      if (f > 0) {
        sketchLine(ctx, xL, fy1, xR, fy1, "rgba(100,88,72,0.28)", 0.9, 0);
        sketchLine(ctx, xR, fy1, xS, fy1 + sideDy, "rgba(80,70,56,0.24)", 0.8, 0);
      }
      const winGrad = ctx.createLinearGradient(0, fy0 + 6 * s, 0, fy1 - 6 * s);
      winGrad.addColorStop(0, "#8eb8d8");
      winGrad.addColorStop(0.55, "#c5dfee");
      winGrad.addColorStop(1, "#f2dfb5");
      if (f === 0) {
        // Entrance door (left) + wide sliding LDK window (right)
        fillPoly(ctx, [[xL + 16 * s, fy0 + 10 * s], [xL + 38 * s, fy0 + 10 * s], [xL + 38 * s, fy1 - 2 * s], [xL + 16 * s, fy1 - 2 * s]], "#8c5b34", "#3b2817", 1.3);
        ctx.fillStyle = "#e6cfa4"; ctx.fillRect(xL + 33 * s, fy0 + 23 * s, 2.5 * s, 6 * s);
        // Porch canopy
        fillPoly(ctx, [[xL + 11 * s, fy0 + 8 * s], [xL + 43 * s, fy0 + 8 * s], [xL + 46 * s, fy0 + 12 * s], [xL + 14 * s, fy0 + 12 * s]], "#3c4147", "#24272b", 0.9);
        // Wide LDK terrace window
        fillPoly(ctx, [[xL + 60 * s, fy0 + 9 * s], [xR - 14 * s, fy0 + 9 * s], [xR - 14 * s, fy1 - 2 * s], [xL + 60 * s, fy1 - 2 * s]], winGrad, sashCol, 1.5);
        sketchLine(ctx, (xL + 60 * s + xR - 14 * s) * 0.5, fy0 + 9 * s, (xL + 60 * s + xR - 14 * s) * 0.5, fy1 - 2 * s, sashCol, 1.1, 0);
      } else {
        // Upper floor wide balcony / panorama window!
        fillPoly(ctx, [[xL + 22 * s, fy0 + 8 * s], [xL + 66 * s, fy0 + 8 * s], [xL + 66 * s, fy1 - 10 * s], [xL + 22 * s, fy1 - 10 * s]], winGrad, sashCol, 1.4);
        fillPoly(ctx, [[xR - 64 * s, fy0 + 8 * s], [xR - 16 * s, fy0 + 8 * s], [xR - 16 * s, fy1 - 7 * s], [xR - 64 * s, fy1 - 7 * s]], winGrad, sashCol, 1.4);
        if (f === 1) {
          // 2F Balcony railing accent
          fillPoly(ctx, [[xR - 70 * s, fy1 - 13 * s], [xR - 8 * s, fy1 - 13 * s], [xR - 8 * s, fy1 + 1 * s], [xR - 70 * s, fy1 + 1 * s]], "rgba(255,255,255,0.45)", "#4d453b", 1.1);
          sketchLine(ctx, xR - 70 * s, fy1 - 13 * s, xR - 8 * s, fy1 - 13 * s, "#8b5c34", 2.0, 0);
        }
      }
      // Side accent windows
      fillPoly(ctx, [
        [xR + 14 * s, fy0 + 11 * s + sideDy * 0.3],
        [xR + 30 * s, fy0 + 11 * s + sideDy * 0.62],
        [xR + 30 * s, fy0 + 25 * s + sideDy * 0.62],
        [xR + 14 * s, fy0 + 25 * s + sideDy * 0.3],
      ], winGrad, sashCol, 1.2);
    }

    // Seismic X-damper subtle callout on lower corner when enabled
    if (plan.seismic === "damper") {
      const dx0 = xL + 46 * s, dy0 = baseY - foundH - flH + 10 * s;
      ctx.save();
      ctx.strokeStyle = "rgba(196, 48, 48, 0.85)";
      ctx.lineWidth = 2.0 * s;
      ctx.beginPath();
      ctx.moveTo(dx0, dy0); ctx.lineTo(dx0 + 12 * s, dy0 + flH - 16 * s);
      ctx.moveTo(dx0 + 12 * s, dy0); ctx.lineTo(dx0, dy0 + flH - 16 * s);
      ctx.stroke();
      ctx.restore();
    }

    // Floor-heating subtle orange wave along 1F floor when enabled
    if (plan.floorHeat && plan.floorHeat !== "none") {
      ctx.save();
      ctx.strokeStyle = plan.floorHeat === "hotwater" ? "#e85d35" : "#d97706";
      ctx.lineWidth = 1.6 * s;
      ctx.setLineDash([4 * s, 3 * s]);
      ctx.beginPath();
      ctx.moveTo(xL + 60 * s, baseY - foundH - 3 * s);
      ctx.lineTo(xR - 14 * s, baseY - foundH - 3 * s);
      ctx.stroke();
      ctx.restore();
    }

    // Roof silhouette matched 100% to plan.roofType!
    let roofPeakY = topY;
    if (rt === "gable") {
      const rH = 38 * s;
      const ridgeX = (xR + xS) * 0.5;
      const ridgeY = topY + sideDy * 0.5 - rH;
      roofPeakY = ridgeY;
      // Front roof slope (matches selected roof material + solar PV panels!)
      fillPoly(ctx, [
        [xL - 12 * s, topY + 6 * s],
        [xR + 8 * s, topY + 6 * s],
        [ridgeX + 4 * s, ridgeY],
        [xL + sideDx * 0.5 - 8 * s, topY - rH + sideDy * 0.5],
      ], roofCol, "#232930", 1.5);
      if (pal.roof.hasSolar) {
        fillPoly(ctx, [
          [xL + 16 * s, topY - 4 * s],
          [xR - 14 * s, topY - 4 * s],
          [xR + 4 * s, ridgeY + 8 * s],
          [xL + 30 * s, ridgeY + 8 * s],
        ], "#1b365d", "#93c5fd", 0.9);
      }
      // Gable triangle on right (east) wall
      fillPoly(ctx, [
        [xR, topY],
        [xS, topY + sideDy],
        [ridgeX, ridgeY + 2 * s],
      ], wallSide, "#3a342c", 1.3);
      // Eave overhang & solar panels hint
      sketchLine(ctx, xL - 14 * s, topY + 6 * s, xR + 9 * s, topY + 6 * s, "#1f2429", 2.2 * s, 2);
      // Drafting overshoot pencil lines
      sketchLine(ctx, xL - 18 * s, topY + 6 * s, xR + 18 * s, topY + 6 * s, "rgba(60,52,40,0.28)", 0.7, 8);
    } else if (rt === "shed") {
      // Bold mono-pitch sloping up toward front-south (+1.65m higher)
      const rise = 32 * s;
      roofPeakY = topY - rise;
      fillPoly(ctx, [
        [xL - 10 * s, topY - rise + 6 * s],
        [xR + 10 * s, topY - rise + 6 * s],
        [xR + 10 * s, topY + 2 * s],
        [xL - 10 * s, topY + 2 * s],
      ], shadeHex(wallFront, 6), "#3a342c", 1.2);
      fillPoly(ctx, [
        [xR, topY],
        [xS, topY + sideDy],
        [xR, topY - rise + 2 * s],
      ], wallSide, "#3a342c", 1.2);
      fillPoly(ctx, [
        [xL - 12 * s, topY - rise + 4 * s],
        [xR + 12 * s, topY - rise + 4 * s],
        [xS + 10 * s, topY + sideDy + 2 * s],
        [xL + sideDx - 4 * s, topY + sideDy + 2 * s],
      ], roofCol, "#1d242c", 1.5);
      // Crisp high fascia highlight
      sketchLine(ctx, xL - 13 * s, topY - rise + 4 * s, xR + 13 * s, topY - rise + 4 * s, "#20252b", 2.6 * s, 2);
    } else {
      // FLAT ROOFTOP TERRACE (Parapet + Penthouse + Pergola + Trees!)
      const pH = 14 * s;
      roofPeakY = topY - pH - 22 * s;
      fillPoly(ctx, [[xL - 2 * s, topY - pH], [xR + 2 * s, topY - pH], [xR + 2 * s, topY + 2 * s], [xL - 2 * s, topY + 2 * s]], shadeHex(wallFront, 6), "#3a342c", 1.3);
      fillPoly(ctx, [[xR + 2 * s, topY - pH], [xS + 2 * s, topY + sideDy - pH], [xS + 2 * s, topY + sideDy + 2 * s], [xR + 2 * s, topY + 2 * s]], wallSide, "#3a342c", 1.3);
      // Aluminum coping trim
      sketchLine(ctx, xL - 4 * s, topY - pH, xR + 4 * s, topY - pH, "#2b3036", 2.6 * s, 2);
      sketchLine(ctx, xR + 2 * s, topY - pH, xS + 3 * s, topY + sideDy - pH, "#2b3036", 2.2 * s, 1);
      // Penthouse access box
      fillPoly(ctx, [[xL + 14 * s, topY - pH - 22 * s], [xL + 58 * s, topY - pH - 22 * s], [xL + 58 * s, topY - pH], [xL + 14 * s, topY - pH]], shadeHex(wallFront, 4), "#3a342c", 1.2);
      fillPoly(ctx, [[xL + 58 * s, topY - pH - 22 * s], [xL + 74 * s, topY - pH - 28 * s], [xL + 74 * s, topY - pH - 6 * s], [xL + 58 * s, topY - pH]], wallSide, "#3a342c", 1.1);
      sketchLine(ctx, xL + 12 * s, topY - pH - 22 * s, xL + 60 * s, topY - pH - 22 * s, "#2b3036", 2.2 * s, 1);
      // Rooftop wood pergola beams & greenery!
      for (const px of [xR - 54 * s, xR - 14 * s]) {
        sketchLine(ctx, px, topY - pH, px, topY - pH - 20 * s, "#6b472a", 2.2 * s, 0);
      }
      sketchLine(ctx, xR - 60 * s, topY - pH - 20 * s, xR - 8 * s, topY - pH - 20 * s, "#9c6d42", 2.6 * s, 2);
      ctx.fillStyle = "rgba(95, 152, 92, 0.85)";
      ctx.beginPath(); ctx.arc(xR - 36 * s, topY - pH - 4 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(xR - 27 * s, topY - pH - 5 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
    }

    // Carport (none / single cantilever / wide wood-soffit SC)
    if (cp !== "none") {
      const isWide = cp === "wide";
      const cx0 = xR + 4 * s;
      const cx1 = cx0 + (isWide ? 74 : 46) * s;
      const cpTopY = baseY - 38 * s;
      // Columns
      const cols = isWide ? [cx0 + 6 * s, cx1 - 6 * s] : [cx1 - 6 * s];
      for (const colX of cols) {
        sketchLine(ctx, colX, cpTopY, colX, baseY + 6 * s, "#2c3138", 3.2 * s, 0);
        sketchLine(ctx, colX + 16 * s, cpTopY - 8 * s, colX + 16 * s, baseY - 3 * s, "#3d444d", 2.4 * s, 0);
      }
      // Roof canopy
      fillPoly(ctx, [
        [cx0, cpTopY],
        [cx1, cpTopY],
        [cx1 + 18 * s, cpTopY - 10 * s],
        [cx0 + 18 * s, cpTopY - 10 * s],
      ], isWide ? "#2c3138" : "rgba(96, 130, 158, 0.58)", "#1f2429", 1.3);
      if (isWide) {
        // Warm cedar wood soffit visible underneath!
        fillPoly(ctx, [
          [cx0 + 2 * s, cpTopY + 1 * s],
          [cx1 - 2 * s, cpTopY + 1 * s],
          [cx1 + 14 * s, cpTopY - 5 * s],
          [cx0 + 14 * s, cpTopY - 5 * s],
        ], "#b98452", "#5a3c22", 0.9);
      }
      // Simple car silhouettes parked beneath carport
      const carN = isWide ? 2 : 1;
      for (let i = 0; i < carN; i++) {
        const kx = cx0 + (isWide ? 10 + i * 32 : 11) * s;
        fillPoly(ctx, [[kx, baseY - 6 * s], [kx + 24 * s, baseY - 6 * s], [kx + 24 * s, baseY + 4 * s], [kx, baseY + 4 * s]], i === 0 ? "#cbd5e1" : "#64748b", "#334155", 0.9);
        fillPoly(ctx, [[kx + 4 * s, baseY - 13 * s], [kx + 18 * s, baseY - 13 * s], [kx + 21 * s, baseY - 6 * s], [kx + 2 * s, baseY - 6 * s]], "#e2e8f0", "#334155", 0.8);
      }
    }

    // Trees positioned thoughtfully to frame the house sketch (matches selected symbol tree!)
    drawTree(ctx, xL - 30 * s, baseY + 6 * s, 14 * s, pal.tree.color || "#86b078", pal.tree.alt || "#a4ca90");
    if (cp !== "wide") {
      drawTree(ctx, xS + 26 * s, yS + 10 * s, 12 * s, pal.tree.color || "#c87d55", pal.tree.alt || "#dfa276");
    }

    // Hand-drawn Architect callouts (non-overlapping top-right / top-left!)
    ctx.save();
    const tags = [];
    if (rt === "flat") tags.push("屋上テラス＋パーゴラ");
    else if (rt === "shed") tags.push("片流れモダン屋根");
    else tags.push("切妻屋根");
    if (plan.floorHeat === "hotwater") tags.push("温水床暖房");
    else if (plan.floorHeat === "electric") tags.push("PTC床暖房");
    if (plan.vent === "type1") tags.push("第1種全熱換気");
    if (plan.seismic === "damper") tags.push("制震ダンパー");

    let tx = w - 12, ty = 14;
    ctx.font = "bold 9.5px sans-serif";
    ctx.textAlign = "right";
    for (const tag of tags.slice(0, 4)) {
      const tw = ctx.measureText(tag).width + 12;
      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.strokeStyle = "rgba(44, 62, 85, 0.35)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(tx - tw, ty, tw, 17, 4) : ctx.rect(tx - tw, ty, tw, 17);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2b3b4e";
      ctx.fillText(tag, tx - 6, ty + 11.5);
      ty += 21;
    }
    ctx.restore();

    // Subtle paper border + Title & red architect stamp (clearly communicates "concept sketch, not final 3D!")
    ctx.strokeStyle = "rgba(110, 92, 68, 0.36)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    ctx.fillStyle = "rgba(252,248,240,0.92)";
    ctx.fillRect(10, 10, 152, 26);
    ctx.strokeStyle = "rgba(140, 110, 74, 0.35)";
    ctx.strokeRect(10, 10, 152, 26);
    ctx.fillStyle = "#2b2520";
    ctx.font = "bold 10.5px sans-serif";
    ctx.fillText(`完成予想パース（${floors}F・${isL ? "L字" : "長方"}）`, 16, 22);
    ctx.fillStyle = "#7a6d5d";
    ctx.font = "8.5px sans-serif";
    ctx.fillText("PLAN SKETCH ※実物は着工後のお楽しみ", 16, 32);

    // Architect's red seal stamp bottom-right
    ctx.save();
    ctx.translate(w - 30, h - 25);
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
