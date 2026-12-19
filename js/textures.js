// Procedural Canvas2D textures for authentic Japanese house materials
(function () {
  function makeCanvas(size = 256) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    return [c, c.getContext("2d")];
  }

  function speckle(ctx, size, rng, count, color, minR, maxR, alpha = 0.25) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = minR + rng() * (maxR - minR);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function createTextures(gl) {
    const cache = {};
    const rng = M3.createRng(20261219);

    function register(name, size, drawFn, repeat = true) {
      const [c, ctx] = makeCanvas(size);
      drawFn(ctx, size, M3.createRng(name.split("").reduce((a, b) => a * 31 + b.charCodeAt(0), 7)));
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      cache[name] = tex;
      return tex;
    }

    // Solid white fallback
    register("white", 16, (ctx, s) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, s, s);
    });

    // Grass lawn (seamless wrapped patches for zero visible tile grid)
    register("grass", 256, (ctx, s, r) => {
      ctx.fillStyle = "#76a256";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 34; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(132,174,90,0.14)" : "rgba(82,118,56,0.12)";
        const px = r() * s, py = r() * s, rad = 22 + r() * 34;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            ctx.beginPath();
            ctx.arc(px + ox, py + oy, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      for (let i = 0; i < 950; i++) {
        const x = r() * s, y = r() * s;
        ctx.strokeStyle = r() > 0.45 ? "rgba(154,198,106,0.34)" : "rgba(64,98,42,0.34)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 6);
        ctx.stroke();
      }
    });

    // Topsoil (dark earth)
    register("soil_top", 256, (ctx, s, r) => {
      ctx.fillStyle = "#6c4e35";
      ctx.fillRect(0, 0, s, s);
      speckle(ctx, s, r, 600, "#4e3622", 1, 5, 0.35);
      speckle(ctx, s, r, 450, "#8a6848", 1, 4, 0.30);
      speckle(ctx, s, r, 120, "#a89278", 1, 2.5, 0.40);
    });

    // Subsoil strata (reddish Kanto loam)
    register("soil_sub", 256, (ctx, s, r) => {
      ctx.fillStyle = "#8a5a38";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 10) {
        ctx.fillStyle = y < s * 0.25 ? "rgba(74,50,32,0.55)" : (r() > 0.5 ? "rgba(116,74,44,0.35)" : "rgba(156,106,68,0.28)");
        ctx.fillRect(0, y, s, 8 + r() * 6);
      }
      speckle(ctx, s, r, 400, "#5e3c24", 1, 4, 0.35);
      speckle(ctx, s, r, 220, "#b98a62", 1, 3, 0.30);
    });

    // Crushed gravel (砕石)
    register("gravel", 256, (ctx, s, r) => {
      ctx.fillStyle = "#777978";
      ctx.fillRect(0, 0, s, s);
      const colors = ["#9fa19e", "#828481", "#686966", "#b2aea4", "#5c5d5a", "#928b80"];
      for (let i = 0; i < 620; i++) {
        const cx = r() * s, cy = r() * s;
        const rad = 4 + r() * 9;
        ctx.fillStyle = colors[Math.floor(r() * colors.length)];
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * Math.PI * 2 + r() * 0.5;
          const rr = rad * (0.65 + r() * 0.45);
          const px = cx + Math.cos(ang) * rr;
          const py = cy + Math.sin(ang) * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(40,42,40,0.32)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    });

    // Vapor barrier polyethylene sheet (防湿シート)
    register("vapor", 256, (ctx, s, r) => {
      ctx.fillStyle = "#cde0ec";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const x = r() * s;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.quadraticCurveTo(x + (r() - 0.5) * 40, s * 0.5, x + (r() - 0.5) * 30, s);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(44, 92, 138, 0.25)";
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.5); ctx.lineTo(s, s * 0.5);
      ctx.moveTo(s * 0.5, 0); ctx.lineTo(s * 0.5, s);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Wet poured concrete
    register("concrete_wet", 256, (ctx, s, r) => {
      ctx.fillStyle = "#7a7e80";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(155,162,166,0.22)" : "rgba(86,90,92,0.25)";
        ctx.beginPath();
        ctx.ellipse(r() * s, r() * s, 20 + r() * 44, 8 + r() * 14, (r() - 0.5) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      speckle(ctx, s, r, 350, "#5c6062", 0.8, 2.2, 0.28);
    });

    // Dry architectural cast concrete
    register("concrete_dry", 256, (ctx, s, r) => {
      ctx.fillStyle = "#c9c8c2";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(220,219,213,0.25)" : "rgba(165,164,156,0.22)";
        ctx.beginPath();
        ctx.arc(r() * s, r() * s, 18 + r() * 34, 0, Math.PI * 2);
        ctx.fill();
      }
      speckle(ctx, s, r, 480, "#8f8d86", 0.7, 2.0, 0.22);
      speckle(ctx, s, r, 240, "#e2e0da", 0.6, 1.8, 0.25);
      // Subtle formwork tie holes
      ctx.fillStyle = "rgba(110,108,102,0.38)";
      for (const x of [64, 192]) {
        for (const y of [64, 192]) {
          ctx.beginPath(); ctx.arc(x, y, 2.8, 0, Math.PI * 2); ctx.fill();
        }
      }
    });

    // Yellow-brown plywood formwork (コンパネ)
    register("plywood_form", 256, (ctx, s, r) => {
      ctx.fillStyle = "#d4a448";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        ctx.fillStyle = r() > 0.5 ? "rgba(176,126,38,0.16)" : "rgba(232,192,102,0.14)";
        ctx.fillRect(0, y, s, 2);
      }
      ctx.strokeStyle = "#8a6120";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, s - 6, s - 6);
      ctx.strokeStyle = "rgba(120,82,22,0.45)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.5); ctx.lineTo(s, s * 0.5);
      ctx.moveTo(s * 0.5, 0); ctx.lineTo(s * 0.5, s);
      ctx.stroke();
    });

    // Ribbed rebar steel (異形鉄筋)
    register("rebar", 128, (ctx, s) => {
      ctx.fillStyle = "#4b4a4c";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#6c6460";
      ctx.lineWidth = 6;
      for (let y = -s; y < s * 2; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y + 36);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(138, 78, 52, 0.25)";
      ctx.fillRect(0, 0, s, s);
    });

    // Wood helper
    function drawWood(ctx, s, r, base, dark, light, knotCount = 3, horizontal = false) {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      const count = 90;
      for (let i = 0; i < count; i++) {
        const t = (i / count) * s;
        ctx.strokeStyle = r() > 0.48 ? dark : light;
        ctx.globalAlpha = 0.08 + r() * 0.16;
        ctx.lineWidth = 1 + r() * 2.5;
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(0, t);
          ctx.bezierCurveTo(s * 0.33, t + (r() - 0.5) * 6, s * 0.66, t + (r() - 0.5) * 6, s, t);
        } else {
          ctx.moveTo(t, 0);
          ctx.bezierCurveTo(t + (r() - 0.5) * 6, s * 0.33, t + (r() - 0.5) * 6, s * 0.66, t, s);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.28;
      for (let k = 0; k < knotCount; k++) {
        const kx = 24 + r() * (s - 48), ky = 24 + r() * (s - 48);
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(kx, ky, horizontal ? 12 : 4, horizontal ? 4 : 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    register("wood_hinoki", 256, (ctx, s, r) => drawWood(ctx, s, r, "#e5c898", "#bc945a", "#f2dcba", 3, false));
    register("wood_cedar", 256, (ctx, s, r) => drawWood(ctx, s, r, "#c68954", "#8f592e", "#dca36e", 4, false));
    register("wood_dark", 256, (ctx, s, r) => drawWood(ctx, s, r, "#5c4330", "#3b291c", "#745741", 2, true));

    // Structural OSB / plywood sheathing
    register("wood_osb", 256, (ctx, s, r) => {
      ctx.fillStyle = "#c9a46d";
      ctx.fillRect(0, 0, s, s);
      const cols = ["#b3894c", "#d9b985", "#9f773d", "#c2985d", "#e1c493"];
      for (let i = 0; i < 480; i++) {
        ctx.save();
        ctx.translate(r() * s, r() * s);
        ctx.rotate(r() * Math.PI);
        ctx.fillStyle = cols[Math.floor(r() * cols.length)];
        ctx.fillRect(-10, -3, 14 + r() * 14, 4 + r() * 5);
        ctx.restore();
      }
      // Subtle board seam
      ctx.strokeStyle = "rgba(85,58,26,0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      ctx.strokeStyle = "rgba(180,55,40,0.22)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(s * 0.5, 0); ctx.lineTo(s * 0.5, s);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Underfloor rigid foam insulation (cyan/blue XPS)
    register("insulation_floor", 256, (ctx, s) => {
      ctx.fillStyle = "#62b5db";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      for (let i = 0; i < s; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(28,84,122,0.45)";
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, s - 5, s - 5);
    });

    // Wall fiberglass batt insulation (warm salmon pink)
    register("insulation_wall", 256, (ctx, s, r) => {
      ctx.fillStyle = "#e8a2aa";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        ctx.strokeStyle = r() > 0.5 ? "rgba(248,200,206,0.45)" : "rgba(198,118,128,0.35)";
        ctx.lineWidth = 2 + r() * 3;
        const x = r() * s, y = r() * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + (r() - 0.5) * 18, y + (r() - 0.5) * 18, x + (r() - 0.5) * 26, y + (r() - 0.5) * 26);
        ctx.stroke();
      }
      // Kraft paper edge markings
      ctx.strokeStyle = "rgba(255,255,255,0.38)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.25); ctx.lineTo(s, s * 0.25);
      ctx.moveTo(0, s * 0.75); ctx.lineTo(s, s * 0.75);
      ctx.stroke();
    });

    // White housewrap (透湿防水シート)
    register("housewrap", 256, (ctx, s) => {
      ctx.fillStyle = "#f4f6f7";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(56,118,176,0.22)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < s; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
      ctx.fillStyle = "rgba(56,118,176,0.26)";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("DRY-SHIELD", 22, 118);
      ctx.fillText("透湿防水", 142, 224);
      ctx.strokeStyle = "rgba(198,64,54,0.35)";
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, s * 0.5); ctx.lineTo(s, s * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Gypsum drywall (石膏ボード)
    register("drywall", 256, (ctx, s, r) => {
      ctx.fillStyle = "#ece3cf";
      ctx.fillRect(0, 0, s, s);
      speckle(ctx, s, r, 260, "#d4c8ae", 0.6, 1.8, 0.28);
      ctx.strokeStyle = "rgba(160,148,125,0.45)";
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
      ctx.beginPath();
      ctx.moveTo(s * 0.5, 0); ctx.lineTo(s * 0.5, s);
      ctx.stroke();
      // Screw dots
      ctx.fillStyle = "rgba(120,115,105,0.55)";
      for (let y = 32; y < s; y += 48) {
        ctx.beginPath(); ctx.arc(16, y, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s * 0.5 - 10, y, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s * 0.5 + 10, y, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s - 16, y, 2, 0, Math.PI * 2); ctx.fill();
      }
    });

    // Exterior siding options
    register("siding_shikkui", 256, (ctx, s, r) => {
      ctx.fillStyle = "#f2eee6";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 65; i++) {
        ctx.strokeStyle = r() > 0.5 ? "rgba(255,255,255,0.6)" : "rgba(210,202,188,0.45)";
        ctx.lineWidth = 6 + r() * 8;
        ctx.beginPath();
        const x = r() * s, y = r() * s;
        ctx.arc(x, y, 22 + r() * 28, r() * Math.PI, r() * Math.PI + 1.4);
        ctx.stroke();
      }
      speckle(ctx, s, r, 240, "#cbc3b4", 0.6, 1.5, 0.2);
    });

    register("siding_yakisugi", 256, (ctx, s, r) => {
      ctx.fillStyle = "#313031";
      ctx.fillRect(0, 0, s, s);
      const w = 32;
      for (let x = 0; x < s; x += w) {
        ctx.fillStyle = r() > 0.5 ? "rgba(62,58,56,0.55)" : "rgba(32,30,30,0.45)";
        ctx.fillRect(x, 0, w - 3, s);
        ctx.fillStyle = "#1a191a";
        ctx.fillRect(x + w - 3, 0, 3, s);
        for (let k = 0; k < 10; k++) {
          ctx.strokeStyle = "rgba(88,82,78,0.28)";
          ctx.lineWidth = 1;
          const gx = x + 3 + r() * (w - 8);
          ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, s); ctx.stroke();
        }
      }
    });

    register("siding_wood", 256, (ctx, s, r) => {
      const h = 32;
      for (let y = 0; y < s; y += h) {
        ctx.fillStyle = r() > 0.5 ? "#c28753" : "#b87c49";
        ctx.fillRect(0, y, s, h - 2);
        const grad = ctx.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, "rgba(255,235,205,0.16)");
        grad.addColorStop(1, "rgba(65,38,16,0.24)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, s, h);
        ctx.fillStyle = "#6c4221";
        ctx.fillRect(0, y + h - 2, s, 2);
      }
    });

    register("siding_greige", 256, (ctx, s, r) => {
      ctx.fillStyle = "#bbb4a8";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) {
        ctx.fillStyle = r() > 0.5 ? "rgba(210,204,193,0.28)" : "rgba(155,148,137,0.22)";
        ctx.fillRect(0, y, s, 30);
        ctx.fillStyle = "rgba(92,86,78,0.38)";
        ctx.fillRect(0, y + 30, s, 2);
      }
    });

    // Roofing felt underlayment
    register("roofing_felt", 256, (ctx, s, r) => {
      ctx.fillStyle = "#3c3f44";
      ctx.fillRect(0, 0, s, s);
      speckle(ctx, s, r, 450, "#26292d", 1, 2.5, 0.35);
      ctx.strokeStyle = "rgba(180,192,200,0.32)";
      ctx.lineWidth = 2;
      for (let y = 64; y < s; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
      }
    });

    // Roof: Japanese Kawara tile (和瓦 いぶし銀)
    register("roof_kawara", 256, (ctx, s) => {
      ctx.fillStyle = "#484d54";
      ctx.fillRect(0, 0, s, s);
      const cols = 8, rows = 8;
      const cw = s / cols, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw, y = r * rh;
          const g = ctx.createLinearGradient(x, y, x + cw, y);
          g.addColorStop(0, "#31353b");
          g.addColorStop(0.35, "#68707a");
          g.addColorStop(0.6, "#555c65");
          g.addColorStop(1, "#2a2e33");
          ctx.fillStyle = g;
          ctx.fillRect(x, y, cw, rh - 2);
          ctx.fillStyle = "#1f2226";
          ctx.fillRect(x, y + rh - 3, cw, 3);
        }
      }
    });

    // Roof: Standing seam galvalume (チャコール金属)
    register("roof_galva", 256, (ctx, s) => {
      ctx.fillStyle = "#32373d";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = "#3c424a";
        ctx.fillRect(x, 0, 26, s);
        ctx.fillStyle = "#565e68";
        ctx.fillRect(x + 26, 0, 3, s);
        ctx.fillStyle = "#1f2328";
        ctx.fillRect(x + 29, 0, 3, s);
      }
    });

    // Roof: Terracotta clay tile
    register("roof_terracotta", 256, (ctx, s, r) => {
      const cols = 8, rows = 8;
      const cw = s / cols, rh = s / rows;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = col * cw, y = row * rh;
          const shift = Math.floor((r() - 0.5) * 18);
          const g = ctx.createLinearGradient(x, y, x + cw, y);
          g.addColorStop(0, `rgb(${152 + shift},${72 + shift * 0.5},${48})`);
          g.addColorStop(0.45, `rgb(${210 + shift},${112 + shift * 0.5},${76})`);
          g.addColorStop(1, `rgb(${128 + shift},${58 + shift * 0.5},${38})`);
          ctx.fillStyle = g;
          ctx.fillRect(x, y, cw, rh - 2);
          ctx.fillStyle = "#6e3222";
          ctx.fillRect(x, y + rh - 3, cw, 3);
        }
      }
    });

    // Roof: Moss green metal
    register("roof_moss", 256, (ctx, s) => {
      ctx.fillStyle = "#3b5245";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 32) {
        ctx.fillStyle = "#455f50";
        ctx.fillRect(x, 0, 26, s);
        ctx.fillStyle = "#5c7b68";
        ctx.fillRect(x + 26, 0, 3, s);
        ctx.fillStyle = "#26362d";
        ctx.fillRect(x + 29, 0, 3, s);
      }
    });

    // Interior floors
    function drawPlanks(ctx, s, r, base, alt, dark) {
      const h = 32;
      for (let y = 0; y < s; y += h) {
        ctx.fillStyle = r() > 0.5 ? base : alt;
        ctx.fillRect(0, y, s, h - 1.5);
        for (let i = 0; i < 8; i++) {
          ctx.strokeStyle = dark;
          ctx.globalAlpha = 0.08 + r() * 0.1;
          ctx.lineWidth = 1;
          const gy = y + 3 + r() * (h - 6);
          ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(s, gy); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = dark;
        ctx.globalAlpha = 0.4;
        ctx.fillRect(0, y + h - 1.5, s, 1.5);
        const seam = ((y / h) * 97 + 40) % s;
        ctx.fillRect(seam, y, 1.5, h);
        ctx.globalAlpha = 1;
      }
    }

    register("floor_oak", 256, (ctx, s, r) => drawPlanks(ctx, s, r, "#d5b082", "#caa374", "#8f6940"));
    register("floor_walnut", 256, (ctx, s, r) => drawPlanks(ctx, s, r, "#755138", "#68462e", "#3c2718"));
    register("floor_maple", 256, (ctx, s, r) => drawPlanks(ctx, s, r, "#e8d5b8", "#dfc9a8", "#a9926f"));
    register("floor_hinoki", 256, (ctx, s, r) => drawPlanks(ctx, s, r, "#eed3a2", "#e4c690", "#a6824d"));

    // French herringbone parquet flooring (ヘリンボーン貼り)
    register("floor_herringbone", 256, (ctx, s, r) => {
      ctx.fillStyle = "#b98e5c";
      ctx.fillRect(0, 0, s, s);
      const cols = ["#cfa672", "#c19660", "#d8b382", "#b78c57", "#caa06c"];
      const pw = 32, ph = 16;
      for (let y = -s; y < s * 2; y += ph) {
        for (let x = -s; x < s * 2; x += pw) {
          ctx.save();
          ctx.translate(x, y);
          const dir = ((Math.floor(x / pw) + Math.floor(y / ph)) % 2 === 0) ? 1 : -1;
          ctx.rotate(dir * Math.PI * 0.25);
          ctx.fillStyle = cols[Math.floor(r() * cols.length)];
          ctx.fillRect(-pw * 0.5, -ph * 0.5, pw - 1, ph - 1);
          ctx.strokeStyle = "rgba(88,58,28,0.36)";
          ctx.lineWidth = 1;
          ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw - 1, ph - 1);
          ctx.restore();
        }
      }
    });

    // Architectural mortar floor tile (モルタル調フロア)
    register("floor_mortar", 256, (ctx, s, r) => {
      ctx.fillStyle = "#a8a9a5";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(195,196,192,0.22)" : "rgba(130,132,128,0.22)";
        ctx.beginPath(); ctx.arc(r() * s, r() * s, 18 + r() * 34, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "rgba(92,94,90,0.32)";
      ctx.lineWidth = 2;
      for (let i = 0; i < s; i += 128) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
      speckle(ctx, s, r, 320, "#757774", 0.6, 1.8, 0.24);
    });

    // Slate shingle roof (コロニアルクァッド)
    register("roof_slate", 256, (ctx, s, r) => {
      ctx.fillStyle = "#4c5056";
      ctx.fillRect(0, 0, s, s);
      const rh = 32, cw = 64;
      for (let row = 0; row < s / rh; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col < s / cw + 1; col++) {
          const v = 66 + Math.floor((r() - 0.5) * 18);
          ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
          ctx.fillRect(col * cw + off + 1, row * rh + 1, cw - 2, rh - 2);
          ctx.fillStyle = "rgba(25,28,32,0.55)";
          ctx.fillRect(col * cw + off, row * rh + rh - 3, cw, 3);
        }
      }
    });

    // Monocrystalline Solar PV Panel (太陽光パネル)
    register("solar_panel", 256, (ctx, s) => {
      ctx.fillStyle = "#1a2842";
      ctx.fillRect(0, 0, s, s);
      const cells = 4;
      const cs = s / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const g = ctx.createLinearGradient(x * cs, y * cs, (x + 1) * cs, (y + 1) * cs);
          g.addColorStop(0, "#1c335c");
          g.addColorStop(0.5, "#152544");
          g.addColorStop(1, "#243d6b");
          ctx.fillStyle = g;
          ctx.fillRect(x * cs + 2, y * cs + 2, cs - 4, cs - 4);
          // Fine silver busbars
          ctx.strokeStyle = "rgba(180,210,245,0.28)";
          ctx.lineWidth = 1;
          for (let b = 1; b < 4; b++) {
            ctx.beginPath();
            ctx.moveTo(x * cs + (cs * b) / 4, y * cs + 2);
            ctx.lineTo(x * cs + (cs * b) / 4, (y + 1) * cs - 2);
            ctx.stroke();
          }
        }
      }
      ctx.strokeStyle = "#b8c4d0";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, s - 6, s - 6);
    });

    // Exterior siding additions: Galvalume Navy, Brick Tile, Sand Plaster
    register("siding_galva_navy", 256, (ctx, s) => {
      ctx.fillStyle = "#26364a";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 24) {
        ctx.fillStyle = "#2e4159";
        ctx.fillRect(x, 0, 17, s);
        ctx.fillStyle = "#465f7d";
        ctx.fillRect(x + 17, 0, 3, s);
        ctx.fillStyle = "#182433";
        ctx.fillRect(x + 20, 0, 4, s);
      }
    });

    register("siding_brick", 256, (ctx, s, r) => {
      ctx.fillStyle = "#cbc3b6"; // mortar
      ctx.fillRect(0, 0, s, s);
      const rh = 24, cw = 64;
      const tones = ["#a85c44", "#9c523b", "#b6684f", "#8e4a35", "#bc7256"];
      for (let row = 0; row < Math.ceil(s / rh); row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col < Math.ceil(s / cw) + 1; col++) {
          ctx.fillStyle = tones[Math.floor(r() * tones.length)];
          ctx.fillRect(col * cw + off + 2, row * rh + 2, cw - 4, rh - 4);
        }
      }
      speckle(ctx, s, r, 240, "#5c3022", 0.6, 1.5, 0.22);
    });

    register("siding_sand", 256, (ctx, s, r) => {
      ctx.fillStyle = "#dfd2bc";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 65; i++) {
        ctx.strokeStyle = r() > 0.5 ? "rgba(255,248,236,0.45)" : "rgba(186,170,144,0.38)";
        ctx.lineWidth = 4 + r() * 7;
        ctx.beginPath();
        const x = r() * s, y = r() * s;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 24 + r() * 28, y + (r() - 0.5) * 6);
        ctx.stroke();
      }
      speckle(ctx, s, r, 380, "#b09e82", 0.6, 1.6, 0.25);
    });

    // Interior wallpaper finishes (内装クロス)
    function makeWallpaper(ctx, s, r, base, fleckA, fleckB) {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 3) {
        ctx.fillStyle = r() > 0.5 ? fleckA : fleckB;
        ctx.fillRect(0, y, s, 1.2);
      }
      speckle(ctx, s, r, 180, fleckB, 0.6, 1.5, 0.16);
    }
    register("wall_greige", 256, (ctx, s, r) => makeWallpaper(ctx, s, r, "#dcd5c9", "rgba(255,255,255,0.16)", "rgba(160,150,136,0.18)"));
    register("wall_sage", 256, (ctx, s, r) => makeWallpaper(ctx, s, r, "#cdd8cf", "rgba(245,252,246,0.2)", "rgba(128,150,134,0.18)"));
    register("wall_wabi", 256, (ctx, s, r) => makeWallpaper(ctx, s, r, "#dfd3be", "rgba(252,244,228,0.2)", "rgba(162,142,110,0.2)"));

    // High-grade insulation alternatives
    register("insulation_urethane", 256, (ctx, s, r) => {
      ctx.fillStyle = "#f2e2b6";
      ctx.fillRect(0, 0, s, s);
      speckle(ctx, s, r, 480, "#e2cc92", 3, 10, 0.45);
      speckle(ctx, s, r, 320, "#fcf2d8", 2, 7, 0.35);
    });
    register("insulation_neoma", 256, (ctx, s) => {
      ctx.fillStyle = "#a3dcd4";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(42,118,108,0.28)";
      ctx.lineWidth = 2;
      for (let i = 0; i < s; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
      ctx.fillStyle = "rgba(32,96,88,0.34)";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("NEOMA λ0.020", 42, 134);
    });

    // Bookshelf colorful book spines
    register("bookshelf_spines", 256, (ctx, s, r) => {
      ctx.fillStyle = "#3f2e21";
      ctx.fillRect(0, 0, s, s);
      const cols = ["#c65b45","#3c658a","#597d56","#d4a84f","#e6decb","#7d586e","#4a525a","#b57c4b"];
      for (let shelf = 0; shelf < 4; shelf++) {
        const sy = shelf * 64;
        ctx.fillStyle = "#5c4230";
        ctx.fillRect(0, sy + 56, s, 8);
        let x = 6;
        while (x < s - 14) {
          const bw = 9 + Math.floor(r() * 14);
          const bh = 36 + Math.floor(r() * 16);
          ctx.fillStyle = cols[Math.floor(r() * cols.length)];
          ctx.fillRect(x, sy + 56 - bh, bw - 1, bh);
          ctx.fillStyle = "rgba(255,255,255,0.25)";
          ctx.fillRect(x + 2, sy + 56 - bh + 5, bw - 5, 3);
          x += bw + 1;
        }
      }
    });

    // Woven living rug texture
    register("rug_woven", 256, (ctx, s, r) => {
      ctx.fillStyle = "#e3d8c6";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? "rgba(182,162,134,0.34)" : "rgba(255,250,242,0.3)";
        ctx.fillRect(0, y, s, 3);
      }
      ctx.strokeStyle = "rgba(116,98,74,0.45)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 32) {
        ctx.moveTo(x, 0); ctx.lineTo(x + 16, 20); ctx.lineTo(x + 32, 0);
        ctx.moveTo(x, s); ctx.lineTo(x + 16, s - 20); ctx.lineTo(x + 32, s);
      }
      ctx.stroke();
      speckle(ctx, s, r, 140, "#a89882", 0.6, 1.4, 0.16);
    });

    // Subtle OLED TV ambient nature screen
    register("tv_screen", 256, (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, "#1c364d");
      g.addColorStop(0.55, "#42708f");
      g.addColorStop(0.75, "#c99a6d");
      g.addColorStop(1, "#2a3b31");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "rgba(255,235,190,0.4)";
      ctx.beginPath(); ctx.arc(s * 0.68, s * 0.42, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1d2922";
      ctx.beginPath();
      ctx.moveTo(0, s * 0.8); ctx.lineTo(s * 0.3, s * 0.62); ctx.lineTo(s * 0.6, s * 0.78);
      ctx.lineTo(s * 0.85, s * 0.64); ctx.lineTo(s, s * 0.74); ctx.lineTo(s, s); ctx.lineTo(0, s);
      ctx.closePath(); ctx.fill();
    });

    register("tatami", 256, (ctx, s) => {
      ctx.fillStyle = "#c2c588";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 3) {
        ctx.fillStyle = y % 6 === 0 ? "rgba(154,160,98,0.35)" : "rgba(218,220,164,0.35)";
        ctx.fillRect(0, y, s, 1.5);
      }
      ctx.strokeStyle = "#3f4b38";
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, s - 12, s - 12);
    });

    // Porch / tile textures
    register("tile_porch", 256, (ctx, s, r) => {
      ctx.fillStyle = "#c4beb5";
      ctx.fillRect(0, 0, s, s);
      const step = 64;
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          ctx.fillStyle = r() > 0.5 ? "#b4ada3" : "#a9a298";
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
      speckle(ctx, s, r, 320, "#7c766d", 0.6, 1.6, 0.25);
    });

    register("tile_bath", 256, (ctx, s) => {
      ctx.fillStyle = "#d9e6ea";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 32) {
        for (let x = 0; x < s; x += 32) {
          ctx.fillStyle = "#f2f7f8";
          ctx.fillRect(x + 1.5, y + 1.5, 29, 29);
        }
      }
    });

    // Wood deck slats
    register("deck_wood", 256, (ctx, s, r) => {
      const h = 32;
      for (let y = 0; y < s; y += h) {
        ctx.fillStyle = r() > 0.5 ? "#a96d3f" : "#9c6236";
        ctx.fillRect(0, y, s, h - 4);
        ctx.fillStyle = "#3e2715";
        ctx.fillRect(0, y + h - 4, s, 4);
      }
    });

    // Asphalt road
    register("road", 256, (ctx, s, r) => {
      ctx.fillStyle = "#52555a";
      ctx.fillRect(0, 0, s, s);
      speckle(ctx, s, r, 700, "#3b3e42", 0.8, 2.2, 0.42);
      speckle(ctx, s, r, 450, "#74787e", 0.6, 1.8, 0.28);
    });

    // Blueprint grid for unbuilt guide mat
    register("blueprint", 256, (ctx, s) => {
      ctx.fillStyle = "#265280";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "rgba(180,224,255,0.22)";
      ctx.lineWidth = 1;
      for (let i = 0; i < s; i += 16) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(215,242,255,0.5)";
      ctx.lineWidth = 2;
      for (let i = 0; i < s; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
      }
    });

    return {
      get: (name) => cache[name] || cache.white,
      all: cache,
    };
  }

  window.createTextures = createTextures;
})();
