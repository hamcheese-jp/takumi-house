// Open-world "みんなの街（匠のまち）" land selector & Google Sheets (GAS) shared backend client.
// Works seamlessly offline/local with starter neighbor plots, and syncs live with everyone
// once a Google Apps Script Web App URL is configured (in code DEFAULT_TOWN_API or Settings).
(function () {
  const TOWN_API_KEY = "takumi_town_api_url_v1";
  const TOWN_LOCAL_KEY = "takumi_town_local_v1";
  const TOWN_NICK_KEY = "takumi_town_nick_v1";
  const DEFAULT_TOWN_API = ""; // Paste your deployed Google Apps Script Web App URL here to share globally!

  // Town grid: 8 columns (A..H) x 6 rows (1..6), with roads, park & river integrated
  const COLS = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const ROWS = [1, 2, 3, 4, 5, 6];

  // Zoning presets matching real Japanese Building Standards Law (用途地域)
  const ZONES = {
    low:  { id: "low",  name: "第一種低層住居", short: "低層50/100", covLimit: 50, farLimit: 100, priceBase: 1480, color: "#86efac" },
    res:  { id: "res",  name: "第一種住居",     short: "住居60/200", covLimit: 60, farLimit: 200, priceBase: 1680, color: "#93c5fd" },
    comm: { id: "comm", name: "近隣商業",       short: "商業80/300", covLimit: 80, farLimit: 300, priceBase: 2250, color: "#fcd34d" },
  };

  // Special non-buildable landmark cells so the town feels alive like an open world!
  const LANDMARKS = {
    "D3": { kind: "park",    label: "匠中央公園" },
    "E3": { kind: "park",    label: "桜ひろば" },
    "D4": { kind: "pond",    label: "ホタルの池" },
    "A1": { kind: "station", label: "匠駅" },
    "B1": { kind: "plaza",   label: "駅前広場" },
  };

  function buildLotCatalog() {
    const lots = [];
    for (let r = 0; r < ROWS.length; r++) {
      for (let c = 0; c < COLS.length; c++) {
        const id = `${COLS[c]}${ROWS[r]}`;
        if (LANDMARKS[id]) continue;
        // River flows on East edge (row 5..6, col G..H? Keep all outer plots cute!)
        const isParkAdj = (Math.abs(c - 3.5) <= 1.6 && Math.abs(r - 2.5) <= 1.6);
        const isStation = r <= 1 && c <= 3;
        const zone = isStation ? ZONES.comm : (r >= 4 ? ZONES.low : ZONES.res);
        const isCorner = (c === 0 || c === 3 || c === 5 || c === 7) && (r === 1 || r === 2 || r === 4);
        const roadDir = isCorner ? "南東角地" : (r >= 4 ? "南道路" : (r <= 1 ? "北駅前通" : "東道路"));
        const lotM2 = zone.id === "low" ? 132 : (zone.id === "comm" ? 105 : 120);
        const landPrice = zone.priceBase + (isCorner ? 220 : 0) + (isParkAdj ? 180 : 0);
        lots.push({
          id, col: c, row: r,
          zoneId: zone.id,
          zoneName: zone.name,
          zoneShort: zone.short,
          covLimit: zone.covLimit,
          farLimit: zone.farLimit,
          lotM2,
          landPriceMan: landPrice,
          roadDir,
          tag: isParkAdj ? "公園ビュー" : (isStation ? "駅チカ" : (isCorner ? "角地人気" : (r === 5 ? "静かな住宅街" : "日当たり◎"))),
        });
      }
    }
    return lots;
  }

  const LOT_CATALOG = buildLotCatalog();
  const LOT_MAP = Object.fromEntries(LOT_CATALOG.map((l) => [l.id, l]));

  // Starter sample neighbors so the town feels welcoming right away even before connecting Sheets!
  function seedSampleRecords() {
    if (!window.PLAN_META) return {};
    const make = (plotId, owner, title, likes, status, plan, styles) => ({
      plotId,
      owner,
      title,
      code: window.PLAN_META.encodePlanCode(plan, styles),
      likes,
      status,
      updatedAt: "2026-12-18",
    });
    return {
      "C2": make("C2", "大工・ケンタ", "ひだまりの平屋", 14, "done",
        { shape: "rect", floors: 1, roofType: "gable", carport: "single", garden: "zen", floorHeat: "hotwater", vent: "type1", seismic: "grade3" },
        { siding: "siding_sand", roof: "roof_kawara", sash: "sash_wood", insul: "insul_neoma", wall: "wall_wabi", floor: "floor_hinoki", decor: "decor_japandi", tree: "tree_maple" }),
      "F2": make("F2", "葵アーキテクト", "屋上テラスの家", 28, "done",
        { shape: "rect", floors: 3, roofType: "flat", carport: "wide", garden: "terrace", floorHeat: "hotwater", vent: "type1", seismic: "damper" },
        { siding: "siding_greige", roof: "roof_galva", sash: "sash_dark", insul: "insul_neoma", wall: "wall_white", floor: "floor_oak", decor: "decor_modern", tree: "tree_green" }),
      "B4": make("B4", "ハルナ家族", "紺ガルバのL字邸", 19, "done",
        { shape: "l_shape", floors: 2, roofType: "shed", carport: "single", garden: "deck", floorHeat: "electric", vent: "type3", seismic: "damper" },
        { siding: "siding_galva_navy", roof: "roof_solar", sash: "sash_white", insul: "insul_urethane", wall: "wall_sage", floor: "floor_maple", decor: "decor_nordic", tree: "tree_sakura" }),
      "F5": make("F5", "ミナト工務", "焼杉モダン住宅", 9, "done",
        { shape: "l_west", floors: 2, roofType: "gable", carport: "none", garden: "zen", floorHeat: "none", vent: "type3", seismic: "grade3" },
        { siding: "siding_yakisugi", roof: "roof_slate", sash: "sash_dark", insul: "insul_gw", wall: "wall_greige", floor: "floor_walnut", decor: "decor_modern", tree: "tree_maple" }),
      "G3": make("G3", "サクラん", "レンガと桜の家", 22, "building",
        { shape: "rect", floors: 2, roofType: "gable", carport: "single", garden: "lawn", floorHeat: "hotwater", vent: "type1", seismic: "grade3" },
        { siding: "siding_brick", roof: "roof_terracotta", sash: "sash_white", insul: "insul_urethane", wall: "wall_white", floor: "floor_herringbone", decor: "decor_terra", tree: "tree_sakura" }),
    };
  }

  class TownManager {
    constructor() {
      this.apiUrl = this._loadApiUrl();
      this.nick = localStorage.getItem(TOWN_NICK_KEY) || "";
      this.records = this._loadLocalRecords();
      this.synced = false;
      this.lastError = "";
      this.selectedLotId = "C3";
      // Open-world pan/zoom camera state for town Canvas
      this.camX = 0;
      this.camY = 0;
      this.zoom = 1.0;
    }

    _loadApiUrl() {
      try {
        return localStorage.getItem(TOWN_API_KEY) || DEFAULT_TOWN_API || "";
      } catch {
        return DEFAULT_TOWN_API || "";
      }
    }

    setApiUrl(url) {
      this.apiUrl = (url || "").trim();
      try {
        if (this.apiUrl) localStorage.setItem(TOWN_API_KEY, this.apiUrl);
        else localStorage.removeItem(TOWN_API_KEY);
      } catch {}
    }

    setNick(name) {
      this.nick = (name || "").trim().slice(0, 16) || "名無しの施主";
      try { localStorage.setItem(TOWN_NICK_KEY, this.nick); } catch {}
    }

    isOnlineMode() {
      return /^https:\/\/script\.google\.com\/macros\/s\//.test(this.apiUrl);
    }

    _loadLocalRecords() {
      try {
        const raw = localStorage.getItem(TOWN_LOCAL_KEY);
        if (raw) return JSON.parse(raw);
      } catch {}
      const seeded = seedSampleRecords();
      this._saveLocalRecords(seeded);
      return seeded;
    }

    _saveLocalRecords(rec) {
      try { localStorage.setItem(TOWN_LOCAL_KEY, JSON.stringify(rec || this.records)); } catch {}
    }

    getLot(id) {
      return LOT_MAP[id] || LOT_CATALOG[0];
    }

    getRecord(id) {
      return this.records[id] || null;
    }

    async fetchTown() {
      this.lastError = "";
      if (!this.isOnlineMode()) {
        this.records = this._loadLocalRecords();
        this.synced = false;
        return { mode: "local", count: Object.keys(this.records).length };
      }
      try {
        const res = await fetch(`${this.apiUrl}?action=list&_t=${Date.now()}`, { method: "GET" });
        const data = await res.json();
        if (data && data.ok && Array.isArray(data.plots)) {
          const map = {};
          for (const row of data.plots) {
            if (row && row.plotId && LOT_MAP[row.plotId]) {
              map[row.plotId] = {
                plotId: row.plotId,
                owner: String(row.owner || "施主"),
                title: String(row.title || "マイホーム"),
                code: String(row.code || ""),
                likes: parseInt(row.likes, 10) || 0,
                status: row.status === "done" ? "done" : "building",
                updatedAt: String(row.updatedAt || ""),
              };
            }
          }
          this.records = map;
          this.synced = true;
          return { mode: "sheets", count: Object.keys(map).length };
        }
        throw new Error(data && data.error ? data.error : "Unexpected JSON");
      } catch (e) {
        this.lastError = String(e.message || e);
        this.synced = false;
        return { mode: "error", error: this.lastError, count: Object.keys(this.records).length };
      }
    }

    async _postAction(payload) {
      if (!this.isOnlineMode()) return { ok: true, mode: "local" };
      // text/plain avoids CORS preflight on Google Apps Script Web Apps!
      const res = await fetch(this.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      return res.json();
    }

    async savePlot(plotId, { owner, title, code, status }) {
      const lot = LOT_MAP[plotId];
      if (!lot) return { ok: false, error: "invalid_plot" };
      const rec = {
        plotId,
        owner: (owner || this.nick || "施主").slice(0, 16),
        title: (title || "こだわりマイホーム").slice(0, 24),
        code: code || "",
        likes: (this.records[plotId] && this.records[plotId].likes) || 0,
        status: status === "done" ? "done" : "building",
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      this.records[plotId] = rec;
      if (!this.isOnlineMode()) {
        this._saveLocalRecords();
        return { ok: true, mode: "local", record: rec };
      }
      try {
        const out = await this._postAction({ action: "upsert", ...rec });
        return { ...out, mode: "sheets", record: rec };
      } catch (e) {
        this.lastError = String(e.message || e);
        return { ok: false, mode: "sheets", error: this.lastError, record: rec };
      }
    }

    async likePlot(plotId) {
      const r = this.records[plotId];
      if (!r) return null;
      r.likes = (r.likes || 0) + 1;
      if (!this.isOnlineMode()) {
        this._saveLocalRecords();
        return r.likes;
      }
      try {
        const out = await this._postAction({ action: "like", plotId });
        if (out && typeof out.likes === "number") r.likes = out.likes;
      } catch {}
      return r.likes;
    }

    // ------------------------------------------------------------------
    // Open-World Top-Down Canvas2D Town Map Renderer (hit-testable!)
    // ------------------------------------------------------------------
    _getLayout(w, h) {
      const cell = Math.min(w / 9.2, h / 7.2) * this.zoom;
      const roadW = Math.max(8, cell * 0.20);
      const gridW = COLS.length * cell + roadW * 2;
      const gridH = ROWS.length * cell + roadW * 2;
      const ox = (w - gridW) * 0.5 + this.camX;
      const oy = (h - gridH) * 0.5 + this.camY;
      const cellRect = (c, r) => {
        const rx = ox + c * cell + (c >= 2 ? roadW : 0) + (c >= 5 ? roadW : 0);
        const ry = oy + r * cell + (r >= 2 ? roadW : 0) + (r >= 4 ? roadW : 0);
        return { x: rx, y: ry, s: cell };
      };
      return { cell, roadW, ox, oy, gridW, gridH, cellRect };
    }

    hitTest(canvas, clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const lay = this._getLayout(rect.width, rect.height);
      for (const lot of LOT_CATALOG) {
        const cr = lay.cellRect(lot.col, lot.row);
        if (x >= cr.x + 2 && x <= cr.x + cr.s - 2 && y >= cr.y + 2 && y <= cr.y + cr.s - 2) {
          return lot.id;
        }
      }
      return null;
    }

    drawMap(canvas, bp) {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || 360));
      const h = Math.max(240, Math.round(rect.height || 300));
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Rolling sunlit countryside background
      ctx.fillStyle = "#b8d4a3";
      ctx.fillRect(0, 0, w, h);

      // Gentle river ribbon running far east/south edge
      const lay = this._getLayout(w, h);
      const { cell, roadW, cellRect } = lay;

      // Draw scenic blue river below row 6
      const riverY = lay.oy + lay.gridH + 8;
      ctx.fillStyle = "#7cc4ea";
      ctx.fillRect(0, riverY, w, Math.max(0, h - riverY));
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, riverY + 6); ctx.lineTo(w, riverY + 6);
      ctx.stroke();

      // Asphalt town roads (2 horizontal + 2 vertical boulevards framing the blocks!)
      const drawRoadV = (x) => {
        ctx.fillStyle = "#525866";
        ctx.fillRect(x, lay.oy - 24, roadW, lay.gridH + 54);
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.68)";
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x + roadW * 0.5, lay.oy - 20); ctx.lineTo(x + roadW * 0.5, lay.oy + lay.gridH + 26); ctx.stroke();
        ctx.restore();
      };
      const drawRoadH = (y) => {
        ctx.fillStyle = "#525866";
        ctx.fillRect(lay.ox - 24, y, lay.gridW + 48, roadW);
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.68)";
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(lay.ox - 20, y + roadW * 0.5); ctx.lineTo(lay.ox + lay.gridW + 20, y + roadW * 0.5); ctx.stroke();
        ctx.restore();
      };
      drawRoadV(lay.ox + 2 * cell);
      drawRoadV(lay.ox + 5 * cell + roadW);
      drawRoadH(lay.oy + 2 * cell);
      drawRoadH(lay.oy + 4 * cell + roadW);

      // Draw Landmarks (Station, Plaza, Central Park, Firefly Pond)
      for (const [id, lm] of Object.entries(LANDMARKS)) {
        const c = COLS.indexOf(id[0]);
        const r = parseInt(id[1], 10) - 1;
        const cr = cellRect(c, r);
        ctx.save();
        if (lm.kind === "park") {
          ctx.fillStyle = "#8bc97c";
          ctx.fillRect(cr.x + 1, cr.y + 1, cr.s - 2, cr.s - 2);
          ctx.fillStyle = id === "E3" ? "#f9a8d4" : "#4d8b46";
          ctx.beginPath(); ctx.arc(cr.x + cr.s * 0.3, cr.y + cr.s * 0.35, cr.s * 0.16, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(cr.x + cr.s * 0.72, cr.y + cr.s * 0.65, cr.s * 0.14, 0, Math.PI * 2); ctx.fill();
        } else if (lm.kind === "pond") {
          ctx.fillStyle = "#8bc97c";
          ctx.fillRect(cr.x + 1, cr.y + 1, cr.s - 2, cr.s - 2);
          ctx.fillStyle = "#60b6e2";
          ctx.beginPath(); ctx.ellipse(cr.x + cr.s * 0.5, cr.y + cr.s * 0.5, cr.s * 0.36, cr.s * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        } else if (lm.kind === "station") {
          ctx.fillStyle = "#cbd5e1";
          ctx.fillRect(cr.x + 1, cr.y + 1, cr.s - 2, cr.s - 2);
          ctx.fillStyle = "#334155";
          ctx.fillRect(cr.x + cr.s * 0.12, cr.y + cr.s * 0.22, cr.s * 0.76, cr.s * 0.48);
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(cr.x + cr.s * 0.12, cr.y + cr.s * 0.18, cr.s * 0.76, 4);
        } else {
          ctx.fillStyle = "#e2e0d8";
          ctx.fillRect(cr.x + 1, cr.y + 1, cr.s - 2, cr.s - 2);
          ctx.strokeStyle = "#94a3b8";
          ctx.beginPath(); ctx.arc(cr.x + cr.s * 0.5, cr.y + cr.s * 0.5, cr.s * 0.22, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = lm.kind === "station" ? "#fff" : "#22332a";
        ctx.font = `bold ${Math.max(7, Math.round(cr.s * 0.17))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(lm.label, cr.x + cr.s * 0.5, cr.y + cr.s * 0.88);
        ctx.restore();
      }

      // Draw every buildable lot + miniature top-down house decoded directly from TKM-XXXXXX!
      for (const lot of LOT_CATALOG) {
        const cr = cellRect(lot.col, lot.row);
        const rec = this.records[lot.id];
        const sel = this.selectedLotId === lot.id;

        ctx.save();
        // Lot ground tint reflects zoning subtly
        ctx.fillStyle = rec ? "#e4e0d5" : (lot.zoneId === "comm" ? "#f5ebd0" : (lot.zoneId === "low" ? "#d9efc8" : "#dcebd9"));
        ctx.strokeStyle = sel ? "#c64b33" : "rgba(45, 58, 48, 0.32)";
        ctx.lineWidth = sel ? 2.6 : 1;
        ctx.fillRect(cr.x + 2, cr.y + 2, cr.s - 4, cr.s - 4);
        ctx.strokeRect(cr.x + 2, cr.y + 2, cr.s - 4, cr.s - 4);

        if (rec) {
          const decoded = window.PLAN_META && rec.code ? window.PLAN_META.decodePlanCode(rec.code) : null;
          const roofItem = decoded && bp && bp.getStyleItem ? bp.getStyleItem(decoded.styles, "roof") : null;
          const roofCol = roofItem ? roofItem.color : "#475569";
          const floors = decoded ? decoded.plan.floors : 2;
          const isL = decoded && (decoded.plan.shape === "l_shape" || decoded.plan.shape === "l_west");
          const isFlat = decoded && decoded.plan.roofType === "flat";
          const px = cr.x + cr.s * 0.22;
          const py = cr.y + cr.s * 0.24;
          const pw = cr.s * 0.56;
          const ph = cr.s * 0.44;

          // House drop shadow scales with floors (1F / 2F / 3F)!
          ctx.fillStyle = "rgba(30, 41, 59, 0.26)";
          ctx.fillRect(px + floors * 1.4, py + floors * 1.4, pw, ph);

          if (rec.status === "building") {
            // Under-construction timber frame / tarpaulin miniature
            ctx.fillStyle = "#fde68a";
            ctx.strokeStyle = "#b45309";
            ctx.lineWidth = 1.3;
            ctx.fillRect(px, py, pw, ph);
            ctx.strokeRect(px, py, pw, ph);
            ctx.fillStyle = "#92400e";
            ctx.font = `bold ${Math.max(7, Math.round(cr.s * 0.22))}px sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText("🏗", cr.x + cr.s * 0.5, py + ph * 0.72);
          } else {
            // Completed miniature roof top-view matching exact player house!
            ctx.fillStyle = isFlat ? "#d6d3cb" : roofCol;
            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = 1.0;
            ctx.fillRect(px, py, pw, ph);
            ctx.strokeRect(px, py, pw, ph);
            if (isL) {
              const ax = decoded.plan.shape === "l_west" ? px : px + pw * 0.58;
              ctx.fillRect(ax, py - ph * 0.25, pw * 0.42, ph * 0.28);
              ctx.strokeRect(ax, py - ph * 0.25, pw * 0.42, ph * 0.28);
            }
            if (isFlat) {
              ctx.fillStyle = "#a37b50";
              ctx.fillRect(px + pw * 0.28, py + ph * 0.22, pw * 0.44, ph * 0.56);
            } else if (decoded && decoded.plan.roofType === "gable") {
              ctx.strokeStyle = "rgba(255,255,255,0.45)";
              ctx.beginPath(); ctx.moveTo(px, py + ph * 0.5); ctx.lineTo(px + pw, py + ph * 0.5); ctx.stroke();
            }
          }
          // Owner tiny dot / floor badge
          ctx.fillStyle = "#0f172a";
          ctx.font = `bold ${Math.max(6.5, Math.round(cr.s * 0.16))}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(`${floors}F`, cr.x + cr.s * 0.5, cr.y + cr.s - 5);
        } else {
          // Empty buildable lot marker
          ctx.fillStyle = sel ? "#c64b33" : "rgba(34, 70, 44, 0.55)";
          ctx.font = `bold ${Math.max(7.5, Math.round(cr.s * 0.19))}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(lot.id, cr.x + cr.s * 0.5, cr.y + cr.s * 0.50);
          ctx.fillStyle = "rgba(34, 70, 44, 0.50)";
          ctx.font = `${Math.max(6, Math.round(cr.s * 0.13))}px sans-serif`;
          ctx.fillText("空", cr.x + cr.s * 0.5, cr.y + cr.s * 0.74);
        }

        if (sel) {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(cr.x + 0.5, cr.y + 0.5, cr.s - 1, cr.s - 1);
        }
        ctx.restore();
      }
    }
  }

  window.TOWN_CATALOG = { COLS, ROWS, ZONES, LANDMARKS, LOT_CATALOG, LOT_MAP };
  window.TownManager = TownManager;
})();
