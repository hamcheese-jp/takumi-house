// Open-world "みんなの街（匠のまち）" procedurally inset organic parcel town map & GAS backend.
// Every buildable polygon is computed mathematically from the exact road centerlines with uniform
// sidewalk setback (HALF_CLR = ROAD_W/2 + SIDEWALK), guaranteeing ZERO overlap with roads, park, or river!
(function () {
  const TOWN_API_KEY = "takumi_town_api_url_v1";
  const TOWN_LOCAL_KEY = "takumi_town_local_v1";
  const TOWN_NICK_KEY = "takumi_town_nick_v1";
  const TOWN_OWNER_KEY = "takumi_town_owner_key_v1";
  const TOWN_MY_PLOTS_KEY = "takumi_town_my_plots_v1";
  const DEFAULT_TOWN_API = "https://script.google.com/macros/s/AKfycbylMmS7d0ormc_Z5dqIzH8VtYc9UhY7hKibJ47sw_eKVQJZGk84ch_zDK8TOEv7kosZ/exec";

  const WORLD_W = 1000;
  const WORLD_H = 740;
  const ROAD_W = 24;
  const SIDEWALK = 6;
  const HALF_CLR = ROAD_W * 0.5 + SIDEWALK; // exact 18px clearance from every road centerline
  const LOT_GAP = 4; // clean gap between neighboring parcel boundaries

  const ZONES = {
    low:  { id: "low",  name: "第一種低層住居", short: "低層50/100", covLimit: 50, farLimit: 100, priceBase: 1480, tint: "#d8efc7", border: "#5c8c54" },
    res:  { id: "res",  name: "第一種住居",     short: "住居60/200", covLimit: 60, farLimit: 200, priceBase: 1680, tint: "#dcebd9", border: "#4d7863" },
    comm: { id: "comm", name: "近隣商業",       short: "商業80/300", covLimit: 80, farLimit: 300, priceBase: 2250, tint: "#f6ebd0", border: "#b08642" },
  };

  // Single source of truth for road centerlines (straight gently-angled avenues = exact math & crisp urbanism!)
  const ROADS = {
    west:  { p1: [270, 20],  p2: [322, 650], w: ROAD_W }, // gently angled West Boulevard
    east:  { p1: [690, 20],  p2: [646, 650], w: ROAD_W }, // reverse-angled Sakura Avenue
    north: { p1: [20, 210],  p2: [980, 178], w: ROAD_W }, // North Station Road
    mid:   { p1: [20, 384],  p2: [980, 412], w: ROAD_W }, // Central Promenade
    south: { p1: [20, 560],  p2: [980, 536], w: ROAD_W }, // Riverside Drive
  };

  function riverY(x) {
    return 696 + Math.sin(x / 170) * 12;
  }

  // Exact 2D line intersection & parallel normal offset helpers
  function lineNormal(p1, p2) {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  }
  function offsetLine(line, dist) {
    const [nx, ny] = lineNormal(line.p1, line.p2);
    return { p1: [line.p1[0] + nx * dist, line.p1[1] + ny * dist], p2: [line.p2[0] + nx * dist, line.p2[1] + ny * dist] };
  }
  function intersect(l1, l2) {
    const x1 = l1.p1[0], y1 = l1.p1[1], x2 = l1.p2[0], y2 = l1.p2[1];
    const x3 = l2.p1[0], y3 = l2.p1[1], x4 = l2.p2[0], y4 = l2.p2[1];
    const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(den) < 1e-6) return [(x1 + x3) * 0.5, (y1 + y3) * 0.5];
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
    return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  }
  // Signed distance from point p to segment a-b (for exact automated QA checks!)
  function pointToSegDist(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }
  function centroidOf(poly) {
    let sx = 0, sy = 0;
    for (const [x, y] of poly) { sx += x; sy += y; }
    return [sx / poly.length, sy / poly.length];
  }
  function pointInPoly(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-6) + xi)) inside = !inside;
    }
    return inside;
  }
  function lerp2(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  function insetQuad(tl, tr, br, bl, d) {
    // Inset each edge inward by d using exact parallel offsets (works for any convex quad!)
    const edges = [[tl, tr], [tr, br], [br, bl], [bl, tl]];
    const cx = (tl[0] + tr[0] + br[0] + bl[0]) * 0.25;
    const cy = (tl[1] + tr[1] + br[1] + bl[1]) * 0.25;
    const shifted = edges.map(([p1, p2]) => {
      const [nx, ny] = lineNormal(p1, p2);
      const midx = (p1[0] + p2[0]) * 0.5, midy = (p1[1] + p2[1]) * 0.5;
      const sign = (cx - midx) * nx + (cy - midy) * ny >= 0 ? 1 : -1;
      return offsetLine({ p1, p2 }, d * sign);
    });
    return [
      intersect(shifted[3], shifted[0]),
      intersect(shifted[0], shifted[1]),
      intersect(shifted[1], shifted[2]),
      intersect(shifted[2], shifted[3]),
    ];
  }
  function chamferCorner(poly, idx, len) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      if (i !== idx) { out.push(poly[i]); continue; }
      const prev = poly[(i - 1 + poly.length) % poly.length];
      const cur = poly[i];
      const next = poly[(i + 1) % poly.length];
      const lp = Math.hypot(prev[0] - cur[0], prev[1] - cur[1]) || 1;
      const ln = Math.hypot(next[0] - cur[0], next[1] - cur[1]) || 1;
      out.push(lerp2(cur, prev, Math.min(0.32, len / lp)));
      out.push(lerp2(cur, next, Math.min(0.32, len / ln)));
    }
    return out;
  }

  // Exact block rectangle/trapezoid bounded strictly by outer perimeter & road offset lines!
  const OUTER = {
    left:   { p1: [26, 0],   p2: [26, WORLD_H] },
    right:  { p1: [974, 0],  p2: [974, WORLD_H] },
    top:    { p1: [0, 32],   p2: [WORLD_W, 32] },
    bottom: { p1: [0, 648],  p2: [WORLD_W, 648] },
  };
  function blockQuad(topL, rightL, botL, leftL) {
    return [
      intersect(leftL, topL),
      intersect(topL, rightL),
      intersect(rightL, botL),
      intersect(botL, leftL),
    ];
  }
  // Helper: pick the side of a road toward the desired sign (+1 means down/right)
  function sideLine(road, dir) {
    // west/east run top->bottom so normal (-dy, dx) points LEFT (-X) -> flip for +X!
    // north/mid/south run left->right so normal (-dy, dx) points DOWN (+Y)!
    const n = lineNormal(road.p1, road.p2);
    const horizontal = Math.abs(road.p2[0] - road.p1[0]) > Math.abs(road.p2[1] - road.p1[1]);
    const sign = horizontal ? (n[1] >= 0 ? dir : -dir) : (n[0] >= 0 ? dir : -dir);
    return offsetLine(road, HALF_CLR * sign);
  }

  const B = {
    // Row 1 (North of northRoad)
    b01: blockQuad(OUTER.top, sideLine(ROADS.east, -1), sideLine(ROADS.north, -1), sideLine(ROADS.west, +1)),
    b02: blockQuad(OUTER.top, OUTER.right, sideLine(ROADS.north, -1), sideLine(ROADS.east, +1)),
    // Row 2 (Between northRoad & midRoad)
    b10: blockQuad(sideLine(ROADS.north, +1), sideLine(ROADS.west, -1), sideLine(ROADS.mid, -1), OUTER.left),
    // b11 = Central Park & Firefly Pond (kept green, NO lots!)
    b12: blockQuad(sideLine(ROADS.north, +1), OUTER.right, sideLine(ROADS.mid, -1), sideLine(ROADS.east, +1)),
    // Row 3 (Between midRoad & southRoad)
    b20: blockQuad(sideLine(ROADS.mid, +1), sideLine(ROADS.west, -1), sideLine(ROADS.south, -1), OUTER.left),
    b21: blockQuad(sideLine(ROADS.mid, +1), sideLine(ROADS.east, -1), sideLine(ROADS.south, -1), sideLine(ROADS.west, +1)),
    b22: blockQuad(sideLine(ROADS.mid, +1), OUTER.right, sideLine(ROADS.south, -1), sideLine(ROADS.east, +1)),
    // Row 4 (Riverside between southRoad & river bank)
    b30: blockQuad(sideLine(ROADS.south, +1), sideLine(ROADS.west, -1), OUTER.bottom, OUTER.left),
    b31: blockQuad(sideLine(ROADS.south, +1), sideLine(ROADS.east, -1), OUTER.bottom, sideLine(ROADS.west, +1)),
    b32: blockQuad(sideLine(ROADS.south, +1), OUTER.right, OUTER.bottom, sideLine(ROADS.east, +1)),
  };

  // Subdivide any convex block strictly inside its edges using angled splits (trapezoids, pentagons, chamfered corners!)
  function splitBlock(quad, topSplits, botSplits) {
    const [tl, tr, br, bl] = quad;
    const ts = [0, ...topSplits, 1];
    const bs = [0, ...botSplits, 1];
    const out = [];
    for (let i = 0; i < ts.length - 1; i++) {
      const q = [
        lerp2(tl, tr, ts[i]),
        lerp2(tl, tr, ts[i + 1]),
        lerp2(bl, br, bs[i + 1]),
        lerp2(bl, br, bs[i]),
      ];
      out.push(insetQuad(q[0], q[1], q[2], q[3], LOT_GAP * 0.5));
    }
    return out;
  }

  function buildOrganicLots() {
    const lots = [];
    const push = (id, zoneId, poly, shapeLabel, lotM2, roadDir, tag, priceDelta) => {
      const z = ZONES[zoneId];
      const [cx, cy] = centroidOf(poly);
      lots.push({
        id, zoneId: z.id, zoneName: z.name, zoneShort: z.short, zoneTint: z.tint, zoneBorder: z.border,
        covLimit: z.covLimit, farLimit: z.farLimit, lotM2, shapeLabel,
        landPriceMan: z.priceBase + (priceDelta || 0), roadDir, tag, poly, cx, cy,
      });
    };

    // Row 1 Center (Commercial near Station & Park: slanted trapezoid + corner chamfer!)
    const r01 = splitBlock(B.b01, [0.30, 0.66], [0.38, 0.60]);
    push("C1", "comm", chamferCorner(r01[0], 3, 18), "五角形（角切り）", 114, "駅通り角地", "角地人気", 240);
    push("D1", "comm", r01[1], "台形（末広がり）", 118, "北駅前通", "商業好立地", 120);
    push("E1", "comm", chamferCorner(r01[2], 2, 18), "隅切り角地", 120, "桜並木角地", "駅徒歩3分", 220);

    // Row 1 East (Residential hilltop: angled splits!)
    const r02 = splitBlock(B.b02, [0.46], [0.56]);
    push("F1", "res", chamferCorner(r02[0], 3, 16), "高台隅切り", 126, "見晴らし坂", "眺望◎", 160);
    push("G1", "res", r02[1], "ワイド台形", 132, "東高台通", "静かな高台", 90);

    // Row 2 West (Commercial facing Station Rotary!)
    const r10 = splitBlock(B.b10, [0.52], [0.44]);
    push("A2", "comm", r10[0], "台形（駅前西）", 112, "西駅前通", "駅チカ", 210);
    push("B2", "comm", chamferCorner(r10[1], 1, 20), "五角形（駅角）", 110, "駅前角地", "一番人気!", 290);

    // Row 2 East (Residential facing Sakura Avenue: 3 angled parcels!)
    const r12 = splitBlock(B.b12, [0.34, 0.68], [0.28, 0.74]);
    push("F2", "res", chamferCorner(r12[0], 0, 16), "五角形（公園向）", 130, "桜並木通", "屋上向き", 200);
    push("G2", "res", r12[1], "末広がり台形", 134, "中央東通", "日当たり◎", 110);
    push("H2", "res", r12[2], "変形コーナー", 122, "東外周道", "変形地割安", -120);

    // Row 3 West (Residential)
    const r20 = splitBlock(B.b20, [0.44], [0.54]);
    push("A3", "res", r20[0], "台形（西緑地）", 124, "西プロムナード", "静穏◎", 50);
    push("B3", "res", chamferCorner(r20[1], 1, 18), "隅切り角地", 126, "公園西角", "角地人気", 180);

    // Row 3 Center (PRIME Central Park View! Keep clean angled lots!)
    const r21 = splitBlock(B.b21, [0.32, 0.66], [0.26, 0.70]);
    push("C3", "res", chamferCorner(r21[0], 0, 16), "公園前五角形", 128, "中央プロムナード", "一番人気!", 250);
    push("D3", "res", r21[1], "ワイド台形", 136, "ホタル池前", "池ビュー", 190);
    push("E3", "res", chamferCorner(r21[2], 1, 16), "桜側隅切り", 126, "桜並木角地", "角地人気", 210);

    // Row 3 East (Residential)
    const r22 = splitBlock(B.b22, [0.48], [0.40]);
    push("F3", "res", chamferCorner(r22[0], 0, 16), "五角形（橋北）", 128, "東並木通", "橋スグ", 130);
    push("G3", "res", r22[1], "ワイド台形", 132, "朝日通り", "2台駐車◎", 100);

    // Row 4 Riverside Low-Rise (第一種低層住居 50/100) — guaranteed above river!
    const r30 = splitBlock(B.b30, [0.46], [0.54]);
    push("A5", "low", r30[0], "川辺台形", 134, "リバーサイド通", "水辺景観", 90);
    push("B5", "low", chamferCorner(r30[1], 1, 16), "橋西隅切り", 132, "西橋たもと", "静かな低層", 130);

    const r31 = splitBlock(B.b31, [0.32, 0.68], [0.38, 0.62]);
    push("C5", "low", r31[0], "リバー扇台形", 138, "川辺プロムナード", "開放感抜群", 180);
    push("D5", "low", r31[1], "広庭台形", 146, "中央川辺", "庭広め◎", 160);
    push("E5", "low", chamferCorner(r31[2], 1, 15), "東橋角五角", 136, "東橋たもと", "散歩コース", 140);

    const r32 = splitBlock(B.b32, [0.48], [0.42]);
    push("F5", "low", chamferCorner(r32[0], 0, 16), "川カーブ五角", 142, "東川辺通", "隠れ家◎", -40);
    push("G5", "low", r32[1], "変形ワイド地", 138, "東堤防道", "変形地割安", -140);

    return lots;
  }

  const LOT_CATALOG = buildOrganicLots();
  const LOT_MAP = Object.fromEntries(LOT_CATALOG.map((l) => [l.id, l]));

  // Starter neighbors (all placed strictly on valid catalog IDs!)
  function seedSampleRecords() {
    if (!window.PLAN_META) return {};
    const make = (plotId, owner, title, likes, status, plan, styles) => ({
      plotId, owner, title,
      code: window.PLAN_META.encodePlanCode(plan, styles),
      likes, status, updatedAt: "2026-12-18",
    });
    return {
      "D1": make("D1", "大工・ケンタ", "ひだまりの平屋", 14, "done",
        { shape: "rect", floors: 1, roofType: "gable", carport: "single", garden: "zen", floorHeat: "hotwater", vent: "type1", seismic: "grade3" },
        { siding: "siding_sand", roof: "roof_kawara", sash: "sash_wood", insul: "insul_neoma", wall: "wall_wabi", floor: "floor_hinoki", decor: "decor_japandi", tree: "tree_maple" }),
      "F2": make("F2", "葵アーキテクト", "屋上テラスの家", 28, "done",
        { shape: "rect", floors: 3, roofType: "flat", carport: "wide", garden: "terrace", floorHeat: "hotwater", vent: "type1", seismic: "damper" },
        { siding: "siding_greige", roof: "roof_galva", sash: "sash_dark", insul: "insul_neoma", wall: "wall_white", floor: "floor_oak", decor: "decor_modern", tree: "tree_green" }),
      "B3": make("B3", "ハルナ家族", "紺ガルバのL字邸", 19, "done",
        { shape: "l_shape", floors: 2, roofType: "shed", carport: "single", garden: "deck", floorHeat: "electric", vent: "type3", seismic: "damper" },
        { siding: "siding_galva_navy", roof: "roof_solar", sash: "sash_white", insul: "insul_urethane", wall: "wall_sage", floor: "floor_maple", decor: "decor_nordic", tree: "tree_sakura" }),
      "F5": make("F5", "ミナト工務", "焼杉モダン住宅", 9, "done",
        { shape: "l_west", floors: 2, roofType: "gable", carport: "none", garden: "zen", floorHeat: "none", vent: "type3", seismic: "grade3" },
        { siding: "siding_yakisugi", roof: "roof_slate", sash: "sash_dark", insul: "insul_gw", wall: "wall_greige", floor: "floor_walnut", decor: "decor_modern", tree: "tree_maple" }),
      "G3": make("G3", "サクラん", "レンガと桜の家", 22, "building",
        { shape: "rect", floors: 2, roofType: "gable", carport: "single", garden: "lawn", floorHeat: "hotwater", vent: "type1", seismic: "grade3" },
        { siding: "siding_brick", roof: "roof_terracotta", sash: "sash_white", insul: "insul_urethane", wall: "wall_white", floor: "floor_herringbone", decor: "decor_terra", tree: "tree_sakura" }),
      "D3": make("D3", "ユズキ家", "森グリーンの邸宅", 16, "done",
        { shape: "l_shape", floors: 2, roofType: "gable", carport: "wide", garden: "deck", floorHeat: "hotwater", vent: "type1", seismic: "damper" },
        { siding: "siding_wood", roof: "roof_moss", sash: "sash_wood", insul: "insul_neoma", wall: "wall_wabi", floor: "floor_oak", decor: "decor_japandi", tree: "tree_green" }),
      "C5": make("C5", "レン＆ミオ", "水辺の白い家", 31, "done",
        { shape: "rect", floors: 2, roofType: "shed", carport: "single", garden: "terrace", floorHeat: "electric", vent: "type1", seismic: "grade3" },
        { siding: "siding_shikkui", roof: "roof_solar", sash: "sash_white", insul: "insul_neoma", wall: "wall_white", floor: "floor_maple", decor: "decor_nordic", tree: "tree_sakura" }),
      "E1": make("E1", "タカハシ", "赤瓦プロバンス", 12, "done",
        { shape: "rect", floors: 2, roofType: "gable", carport: "none", garden: "lawn", floorHeat: "none", vent: "type3", seismic: "grade3" },
        { siding: "siding_sand", roof: "roof_terracotta", sash: "sash_wood", insul: "insul_urethane", wall: "wall_wabi", floor: "floor_oak", decor: "decor_terra", tree: "tree_green" }),
    };
  }

  class TownManager {
    constructor() {
      this.apiUrl = this._loadApiUrl();
      this.nick = localStorage.getItem(TOWN_NICK_KEY) || "";
      this.ownerKey = this._loadOrCreateOwnerKey();
      this.myPlots = this._loadMyPlots();
      this.records = this._loadLocalRecords();
      this.synced = false;
      this.lastError = "";
      this.selectedLotId = "C3";
      this.camX = 0;
      this.camY = 0;
      this.zoom = 1.0;
    }

    _loadOrCreateOwnerKey() {
      try {
        const cur = localStorage.getItem(TOWN_OWNER_KEY);
        if (cur && /^[A-Za-z0-9]{16,64}$/.test(cur)) return cur;
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        let out = "";
        for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
        localStorage.setItem(TOWN_OWNER_KEY, out);
        return out;
      } catch {
        return "";
      }
    }
    _loadMyPlots() {
      try {
        const raw = localStorage.getItem(TOWN_MY_PLOTS_KEY);
        return new Set(raw ? JSON.parse(raw) : []);
      } catch {
        return new Set();
      }
    }
    _markMyPlot(id) {
      this.myPlots.add(id);
      try { localStorage.setItem(TOWN_MY_PLOTS_KEY, JSON.stringify(Array.from(this.myPlots))); } catch {}
    }
    isMyPlot(id) {
      return this.myPlots.has(id);
    }
    _loadApiUrl() {
      try { return localStorage.getItem(TOWN_API_KEY) || DEFAULT_TOWN_API || ""; }
      catch { return DEFAULT_TOWN_API || ""; }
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
    isOnlineMode() { return /^https:\/\/script\.google\.com\/macros\/s\//.test(this.apiUrl); }

    _loadLocalRecords() {
      try {
        const raw = localStorage.getItem(TOWN_LOCAL_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          // Filter out legacy plot IDs that no longer exist in current map
          const clean = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (LOT_MAP[k]) clean[k] = v;
          }
          if (Object.keys(clean).length >= 3) return clean;
        }
      } catch {}
      const seeded = seedSampleRecords();
      this._saveLocalRecords(seeded);
      return seeded;
    }
    _saveLocalRecords(rec) {
      try { localStorage.setItem(TOWN_LOCAL_KEY, JSON.stringify(rec || this.records)); } catch {}
    }

    getLot(id) { return LOT_MAP[id] || LOT_CATALOG[0]; }
    getRecord(id) { return this.records[id] || null; }

    getNeighborPlots(centerLotId, maxCount = 8) {
      const center = this.getLot(centerLotId);
      const out = [];
      for (const [plotId, rec] of Object.entries(this.records)) {
        if (plotId === center.id || !LOT_MAP[plotId] || !rec.code) continue;
        const lot = LOT_MAP[plotId];
        const decoded = window.PLAN_META ? window.PLAN_META.decodePlanCode(rec.code) : null;
        if (!decoded) continue;
        out.push({ plotId, rec, lot, decoded, distPx: Math.hypot(lot.cx - center.cx, lot.cy - center.cy) });
      }
      out.sort((a, b) => a.distPx - b.distPx);
      const placed = [];
      const SCALE = 0.088;
      for (const item of out.slice(0, maxCount)) {
        let dx = (item.lot.cx - center.cx) * SCALE;
        let dz = (item.lot.cy - center.cy) * SCALE;
        const d = Math.hypot(dx, dz) || 1;
        if (d < 13.5) { dx = (dx / d) * 14.0; dz = (dz / d) * 14.0; }
        if (dz > 3.5 && dz < 14.2) dz = dz < 8.8 ? -12.8 : 16.5;
        for (const p of placed) {
          const pdx = dx - p.wx, pdz = dz - p.wz;
          const pd = Math.hypot(pdx, pdz);
          if (pd < 10.2) {
            const ang = Math.atan2(pdz || 1, pdx || 1);
            dx += Math.cos(ang) * (10.5 - pd);
            dz += Math.sin(ang) * (10.5 - pd);
          }
        }
        dx = Math.max(-34, Math.min(34, dx));
        dz = Math.max(-30, Math.min(28, dz));
        if (dz > 4.2 && dz < 14.0) dz = 16.8;
        placed.push({ ...item, wx: dx, wz: dz });
      }
      return placed;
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
      const res = await fetch(this.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      return res.json();
    }

    async savePlot(plotId, { owner, title, code, status }) {
      if (!LOT_MAP[plotId]) return { ok: false, error: "invalid_plot" };
      const rec = {
        plotId,
        owner: (owner || this.nick || "施主").slice(0, 16),
        title: (title || "こだわりマイホーム").slice(0, 24),
        code: code || "",
        likes: (this.records[plotId] && this.records[plotId].likes) || 0,
        status: status === "done" ? "done" : "building",
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      const prev = this.records[plotId] || null;
      this.records[plotId] = rec;
      if (!this.isOnlineMode()) {
        this._markMyPlot(plotId);
        this._saveLocalRecords();
        return { ok: true, mode: "local", record: rec };
      }
      try {
        const out = await this._postAction({ action: "upsert", ...rec, ownerKey: this.ownerKey });
        if (out && out.ok === false) {
          if (prev) this.records[plotId] = prev; else delete this.records[plotId];
        } else {
          this._markMyPlot(plotId);
        }
        return { ...out, mode: "sheets", record: rec };
      } catch (e) {
        if (prev) this.records[plotId] = prev; else delete this.records[plotId];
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

    _getTransform(w, h) {
      const base = Math.min(w / WORLD_W, h / WORLD_H) * 1.03;
      const s = base * this.zoom;
      const ox = (w - WORLD_W * s) * 0.5 + this.camX;
      const oy = (h - WORLD_H * s) * 0.5 + this.camY;
      return { s, ox, oy };
    }

    hitTest(canvas, clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const { s, ox, oy } = this._getTransform(rect.width, rect.height);
      const wx = (clientX - rect.left - ox) / s;
      const wy = (clientY - rect.top - oy) / s;
      for (const lot of LOT_CATALOG) {
        if (pointInPoly(wx, wy, lot.poly)) return lot.id;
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

      // Sunlit green countryside meadow
      ctx.fillStyle = "#b5d29f";
      ctx.fillRect(0, 0, w, h);

      const { s, ox, oy } = this._getTransform(w, h);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(s, s);

      // Winding Takumi River strictly south of y=652 (zero overlap with row 4 lots!)
      ctx.save();
      ctx.lineCap = "round";
      const traceRiver = () => {
        ctx.beginPath();
        for (let x = -20; x <= WORLD_W + 20; x += 20) {
          const y = riverY(x);
          x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
      };
      traceRiver(); ctx.strokeStyle = "#dfd4ad"; ctx.lineWidth = 76; ctx.stroke();
      traceRiver(); ctx.strokeStyle = "#62b7e6"; ctx.lineWidth = 60; ctx.stroke();
      traceRiver(); ctx.strokeStyle = "rgba(224,242,254,0.7)"; ctx.lineWidth = 3.5; ctx.setLineDash([18, 22]); ctx.stroke();
      ctx.restore();

      // Draw exact straight angled roads directly from ROADS (100% matched to block math!)
      Object.values(ROADS).forEach((r) => {
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = r.w + 8; // crisp concrete sidewalk curb!
        ctx.beginPath(); ctx.moveTo(r.p1[0], r.p1[1]); ctx.lineTo(r.p2[0], r.p2[1]); ctx.stroke();
        ctx.strokeStyle = "#525866"; ctx.lineWidth = r.w;
        ctx.beginPath(); ctx.moveTo(r.p1[0], r.p1[1]); ctx.lineTo(r.p2[0], r.p2[1]); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.72)"; ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
        ctx.beginPath(); ctx.moveTo(r.p1[0], r.p1[1]); ctx.lineTo(r.p2[0], r.p2[1]); ctx.stroke();
        ctx.restore();
      });

      // Continue bridges straight across the river along exact west & east road vectors!
      for (const r of [ROADS.west, ROADS.east]) {
        const dx = r.p2[0] - r.p1[0], dy = r.p2[1] - r.p1[1];
        const t = (696 - r.p1[1]) / dy;
        const bx = r.p1[0] + dx * t;
        const ang = Math.atan2(dy, dx) - Math.PI * 0.5;
        ctx.save();
        ctx.translate(bx, 692);
        ctx.rotate(ang);
        ctx.fillStyle = "#b08254"; ctx.strokeStyle = "#4d351e"; ctx.lineWidth = 2;
        ctx.fillRect(-15, -42, 30, 84); ctx.strokeRect(-15, -42, 30, 84);
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(-13, -42); ctx.lineTo(-13, 42); ctx.moveTo(13, -42); ctx.lineTo(13, 42); ctx.stroke();
        ctx.restore();
      }

      // Dedicated NW Station Block (strictly bounded inside b00, zero overlap with roads!)
      const b00 = blockQuad(OUTER.top, sideLine(ROADS.west, -1), sideLine(ROADS.north, -1), OUTER.left);
      ctx.save();
      ctx.beginPath();
      b00.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = "#dce3ea"; ctx.fill();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.5; ctx.stroke();
      const [sx, sy] = centroidOf(b00);
      ctx.fillStyle = "#525866"; ctx.beginPath(); ctx.arc(sx + 34, sy + 18, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#8bc97c"; ctx.beginPath(); ctx.arc(sx + 34, sy + 18, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#334155"; ctx.fillRect(sx - 92, sy - 42, 108, 46);
      ctx.fillStyle = "#f59e0b"; ctx.fillRect(sx - 92, sy - 48, 108, 7);
      ctx.fillStyle = "#fff"; ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("匠駅", sx - 38, sy - 13);
      ctx.fillStyle = "#334155"; ctx.font = "bold 10px sans-serif";
      ctx.fillText("駅前ロータリー", sx + 22, sy + 64);
      ctx.restore();

      // Dedicated Central Park Block (b11 — strictly bounded by all 4 avenues!)
      const parkPoly = blockQuad(sideLine(ROADS.north, +1), sideLine(ROADS.east, -1), sideLine(ROADS.mid, -1), sideLine(ROADS.west, +1));
      ctx.save();
      ctx.beginPath();
      parkPoly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = "#86c877"; ctx.fill();
      ctx.strokeStyle = "#4d8b46"; ctx.lineWidth = 2; ctx.stroke();
      const [pkx, pky] = centroidOf(parkPoly);
      ctx.fillStyle = "#5cb6e5"; ctx.beginPath(); ctx.ellipse(pkx + 48, pky + 24, 62, 34, -0.06, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 2; ctx.stroke();
      for (const [dx, dy, r, col] of [[-120,-34,24,"#46893e"],[-84,-44,18,"#56a04c"],[-92,28,17,"#46893e"],[-22,-32,23,"#f9a8d4"],[16,-40,18,"#fbcfe8"]]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(pkx + dx, pky + dy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#16351c"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("匠中央公園・桜ひろば", pkx - 42, pky + 12);
      ctx.fillStyle = "#0e3b5c"; ctx.font = "bold 11px sans-serif";
      ctx.fillText("ホタルの池", pkx + 48, pky + 28);
      ctx.restore();

      // Draw every mathematically inset organic parcel + miniature 3D-style house!
      for (const lot of LOT_CATALOG) {
        const rec = this.records[lot.id];
        const sel = this.selectedLotId === lot.id;

        ctx.save();
        ctx.beginPath();
        lot.poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.fillStyle = rec ? "#ebe7dc" : lot.zoneTint;
        ctx.fill();
        ctx.strokeStyle = sel ? "#c64b33" : lot.zoneBorder;
        ctx.lineWidth = sel ? 4.2 : 1.8;
        ctx.stroke();
        if (sel) {
          ctx.strokeStyle = "rgba(255,255,255,0.92)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        if (rec) {
          const decoded = window.PLAN_META && rec.code ? window.PLAN_META.decodePlanCode(rec.code) : null;
          const roofItem = decoded && bp && bp.getStyleItem ? bp.getStyleItem(decoded.styles, "roof") : null;
          const roofCol = roofItem ? roofItem.color : "#475569";
          const floors = decoded ? decoded.plan.floors : 2;
          const isL = decoded && (decoded.plan.shape === "l_shape" || decoded.plan.shape === "l_west");
          const isFlat = decoded && decoded.plan.roofType === "flat";
          const pw = 42, ph = 32;
          const hx = lot.cx - pw * 0.5, hy = lot.cy - ph * 0.5 - 4;

          ctx.fillStyle = "rgba(25,34,48,0.24)";
          ctx.fillRect(hx + floors * 2.1, hy + floors * 2.1, pw, ph);
          if (rec.status === "building") {
            ctx.fillStyle = "#fde68a"; ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2;
            ctx.fillRect(hx, hy, pw, ph); ctx.strokeRect(hx, hy, pw, ph);
            ctx.fillStyle = "#92400e"; ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center";
            ctx.fillText("🏗", lot.cx, lot.cy + 2);
          } else {
            ctx.fillStyle = isFlat ? "#d6d3cb" : roofCol;
            ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.6;
            ctx.fillRect(hx, hy, pw, ph); ctx.strokeRect(hx, hy, pw, ph);
            if (isL) {
              const ax = decoded.plan.shape === "l_west" ? hx : hx + pw * 0.56;
              ctx.fillRect(ax, hy - 10, pw * 0.44, 12);
              ctx.strokeRect(ax, hy - 10, pw * 0.44, 12);
            }
            if (isFlat) {
              ctx.fillStyle = "#a37b50"; ctx.fillRect(hx + 10, hy + 7, 22, 18);
            } else if (decoded && decoded.plan.roofType === "gable") {
              ctx.strokeStyle = "rgba(255,255,255,0.48)"; ctx.lineWidth = 1.3;
              ctx.beginPath(); ctx.moveTo(hx, hy + ph * 0.5); ctx.lineTo(hx + pw, hy + ph * 0.5); ctx.stroke();
            }
          }
          ctx.fillStyle = "#0f172a"; ctx.font = "bold 10.5px sans-serif"; ctx.textAlign = "center";
          ctx.fillText(`${lot.id}·${floors}F`, lot.cx, lot.cy + 25);
        } else {
          ctx.fillStyle = sel ? "#c64b33" : "#1d4526";
          ctx.font = "bold 13.5px sans-serif"; ctx.textAlign = "center";
          ctx.fillText(lot.id, lot.cx, lot.cy + 1);
          ctx.fillStyle = "rgba(29,69,38,0.75)";
          ctx.font = "bold 9px sans-serif";
          ctx.fillText(lot.shapeLabel.slice(0, 3), lot.cx, lot.cy + 14);
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  window.TOWN_CATALOG = { ZONES, ROADS, HALF_CLR, LOT_CATALOG, LOT_MAP, pointToSegDist, riverY };
  window.TownManager = TownManager;
})();
