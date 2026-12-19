// Parametric architectural plan transforms for buildBlueprints(plan):
//   shape:    "rect" | "l_shape" (NE wing: x in [1M, 4M], z in [-5M, -3M])
//   floors:   1 (平屋) | 2 (2階建て) | 3 (3階建て)
//   roofType: "gable" (切妻) | "shed" (片流れ) | "flat" (陸屋根・屋上テラス)
//   carport:  "none" | "single" (1台片持ち) | "wide" (2台ワイド木調天井)
(function () {
  const DEFAULT_PLAN = {
    shape: "rect",
    floors: 2,
    roofType: "gable",
    carport: "none",
    garden: "lawn",
    floorHeat: "none",
    vent: "type3",
    seismic: "grade3",
    interior: "ldk_island",
    room2f: "family",
    voidStyle: "standard",
  };

  const INT_STYLES = ["ldk_island", "wamodern", "cafe_loft", "theater_luxe"];
  const ROOM2F_STYLES = ["family", "suite", "gym_hobby", "atelier"];
  const VOID_STYLES = ["standard", "atrium"];

  // Deterministic interior derivation for legacy 6-char TKM-XXXXXX codes so existing town houses ALL feel unique!
  function deriveInteriorDefaults(plan, styles) {
    const sh = plan.shape || "rect";
    const fl = plan.floors || 2;
    const rt = plan.roofType || "gable";
    const gd = plan.garden || "lawn";
    const dc = (styles && styles.decor) || "decor_nordic";
    const sd = (styles && styles.siding) || "siding_shikkui";
    if (fl === 1 && gd === "zen") return { interior: "wamodern", room2f: "family", voidStyle: "standard" };
    if (fl === 3 && rt === "flat") return { interior: "theater_luxe", room2f: "suite", voidStyle: "atrium" };
    if (sh === "l_shape" && rt === "shed") return { interior: "cafe_loft", room2f: "gym_hobby", voidStyle: "standard" };
    if (sh === "l_west" && gd === "zen") return { interior: "wamodern", room2f: "atelier", voidStyle: "standard" };
    if (sd === "siding_brick" || (dc === "decor_terra" && sd !== "siding_sand")) return { interior: "cafe_loft", room2f: "atelier", voidStyle: "standard" };
    if (sh === "l_shape" && dc === "decor_japandi") return { interior: "ldk_island", room2f: "suite", voidStyle: "atrium" };
    if (rt === "shed" && gd === "terrace") return { interior: "theater_luxe", room2f: "gym_hobby", voidStyle: "standard" };
    if (sd === "siding_sand" && rt === "gable" && fl === 2) return { interior: "ldk_island", room2f: "family", voidStyle: "standard" };
    // Hash fallback for any other legacy code
    const seed = (sh.length * 7 + fl * 13 + rt.length * 5 + gd.length * 11 + dc.length * 3 + sd.length);
    return {
      interior: INT_STYLES[seed % INT_STYLES.length],
      room2f: ROOM2F_STYLES[(seed >> 1) % ROOM2F_STYLES.length],
      voidStyle: (fl >= 2 && (seed % 5 === 0)) ? "atrium" : "standard",
    };
  }

  function applyPlanExtras(bp, rawPlan) {
    const plan = { ...DEFAULT_PLAN, ...(rawPlan || {}) };
    const floors = [1, 2, 3].includes(plan.floors) ? plan.floors : 2;
    const M = bp.M, HW = bp.HW, HD = bp.HD;
    const FLOOR_H = 2.70; // exact story-to-story height (Y_2F_BEAM_TOP 3.36 -> Y_EAVE_TOP 6.06 = 2.70m)
    const EAVE_X = 0.50, EAVE_Z = 0.62;
    const ROOF_SLOPE = 0.42;
    const ROOF_ANGLE = Math.atan(ROOF_SLOPE);

    // Helper: push part cleanly into an existing stage/substep
    let seq = 50000;
    function pushPart(sIdx, subIdx, p) {
      const id = `px_${seq++}`;
      const part = {
        id,
        stageIndex: sIdx,
        subIdx,
        shape: p.shape || "box",
        pos: p.pos,
        size: p.size,
        rot: p.rot || [0, 0, 0],
        tex: p.tex || "white",
        color: p.color || "#ffffff",
        uvTile: p.uvTile ?? 1.25,
        worldUV: p.worldUV !== false,
        alpha: p.alpha ?? 1.0,
        spec: p.spec ?? 0.08,
        layer: p.layer || "found",
        label: p.label || bp.stages[sIdx].substeps[subIdx].name,
        styleKey: p.styleKey || null,
        stylePart: p.stylePart || null,
        hiddenBySub: p.hiddenBySub || null,
        replaceBy: p.replaceBy || null,
        pad: p.pad ?? 0.08,
        groupId: p.groupId || null,
        emissiveDay: p.emissiveDay || null,
        emissiveNight: p.emissiveNight || null,
        isLight: !!p.isLight,
        digCell: p.digCell ?? null,
        noShadow: !!p.noShadow,
        dropFrom: p.dropFrom ?? 0.45,
        unlit: !!p.unlit,
      };
      bp.parts.push(part);
      bp.partMap[id] = part;
      bp.stages[sIdx].substeps[subIdx].partIds.push(id);
      return part;
    }

    function removePartIf(pred) {
      const removedIds = new Set();
      bp.parts = bp.parts.filter((p) => {
        if (pred(p)) {
          removedIds.add(p.id);
          delete bp.partMap[p.id];
          return false;
        }
        return true;
      });
      if (removedIds.size > 0) {
        for (const st of bp.stages) {
          for (const sub of st.substeps) {
            sub.partIds = sub.partIds.filter((id) => !removedIds.has(id));
          }
        }
      }
    }

    // Target roof eaves elevation based on floor count
    // 1F top = 3.36m, 2F top = 6.06m, 3F top = 8.76m
    const roofBaseY = 3.36 + (floors - 1) * FLOOR_H;
    const roofShift = roofBaseY - 6.06;

    // -----------------------------------------------------------------
    // 1. FLOOR COUNT: 1F (平屋) / 2F (標準) / 3F (3階建て)
    // -----------------------------------------------------------------
    if (floors === 1) {
      // Remove 2F framing, walls, interior, balcony, indoor stairs, and stairwell-only adjustments
      removePartIf((p) =>
        p.layer === "f2_frame" ||
        p.layer === "f2_wall" ||
        p.layer === "f2_int" ||
        (p.stageIndex === 12 && p.subIdx === 1) || // indoor staircase
        (p.stageIndex === 7 && p.subIdx === 2) || // 2F floor beams
        (p.stageIndex === 7 && p.subIdx === 3)    // 2F posts/eaves
      );
      // Add flat ceiling beams atop 1F posts so roof sits squarely on 1F top (Y=3.16..3.36)
      for (const bm of [
        { pos: [0, 3.26, -HD], size: [HW * 2 + 0.12, 0.20, 0.12] },
        { pos: [0, 3.26, HD], size: [HW * 2 + 0.12, 0.20, 0.12] },
        { pos: [-HW, 3.26, 0], size: [0.12, 0.20, HD * 2] },
        { pos: [HW, 3.26, 0], size: [0.12, 0.20, HD * 2] },
        { pos: [0, 3.26, 0], size: [HW * 2, 0.20, 0.12] },
      ]) {
        pushPart(7, 2, { pos: bm.pos, size: bm.size, tex: "wood_cedar", layer: "f1_frame", label: "平屋 軒桁・小屋梁", groupId: "hiraya_eaves" });
      }
      // Shift roof + gable walls down cleanly onto 1F eaves
      for (const p of bp.parts) {
        if (p.layer === "roof_frame" || p.layer === "roof") {
          p.pos = [p.pos[0], p.pos[1] + roofShift, p.pos[2]];
        } else if (p.groupId === "ext_downspouts" && p.shape === "cylinder" && p.size[1] > 4) {
          p.size = [p.size[0], 3.2, p.size[2]];
          p.pos = [p.pos[0], 1.6, p.pos[2]];
        } else if (p.layer === "f2_wall" && p.shape === "gable") {
          // already removed above
        }
      }
      // Re-add crisp 1F gable triangles for gable roof
      if (plan.roofType === "gable") {
        const gH = HD * ROOF_SLOPE;
        for (const side of [-1, 1]) {
          pushPart(9, 0, { shape: "gable", pos: [side * (HW + 0.055), roofBaseY + gH * 0.5, 0], size: [0.06, gH, HD * 2], tex: "wood_osb", layer: "f1_wall", worldUV: false, hiddenBySub: { stageIndex: 9, subIdx: 2 }, label: "妻壁 構造用合板", groupId: `gable_osb_${side}` });
          pushPart(10, 1, { shape: "gable", pos: [side * (HW + 0.092), roofBaseY + gH * 0.5, 0], size: [0.075, gH + 0.05, HD * 2 + 0.08], tex: "siding_shikkui", styleKey: "siding", layer: "f1_wall", worldUV: false, label: "妻壁 仕上げ材", groupId: `gable_sid_${side}` });
        }
      }
      // Ensure corner trim matches 1F height
      for (const p of bp.parts) {
        if (p.label === "コーナー見切り材") {
          p.pos = [p.pos[0], (0.51 + 3.36) * 0.5, p.pos[2]];
          p.size = [0.09, 3.36 - 0.51, 0.09];
          p.layer = "f1_wall";
        }
      }
    } else if (floors === 3) {
      // Shift roof + downspouts UP +2.70m to top of 3F!
      for (const p of bp.parts) {
        if (p.layer === "roof_frame" || p.layer === "roof") {
          p.pos = [p.pos[0], p.pos[1] + roofShift, p.pos[2]];
        } else if (p.shape === "gable") {
          p.pos = [p.pos[0], p.pos[1] + roofShift, p.pos[2]];
          p.layer = "f3_wall";
        } else if (p.groupId === "ext_downspouts" && p.shape === "cylinder" && p.size[1] > 4) {
          p.size = [p.size[0], 8.6, p.size[2]];
          p.pos = [p.pos[0], 4.3, p.pos[2]];
        } else if (p.label === "コーナー見切り材") {
          p.pos = [p.pos[0], (0.51 + roofBaseY) * 0.5, p.pos[2]];
          p.size = [0.09, roofBaseY - 0.51, 0.09];
        }
      }

      // Build complete 3rd Floor structure (Y: 6.06 -> 8.76m)
      const y3Sub = 6.084, y3Fin = 6.10, y3Top = 8.58, y3Ceil = 8.76;
      const p3H = y3Top - y3Sub, p3Y = (y3Top + y3Sub) * 0.5;
      // 3F Subfloor (with stairwell cutout at x: -2M..-1M, z: -2M..+1M)
      for (let r = -3; r < 3; r++) {
        for (let c = -4; c < 4; c += 2) {
          if (c === -2 && r >= -2 && r < 1) {
            pushPart(7, 2, { pos: [-0.5 * M, 6.072, (r + 0.5) * M], size: [M - 0.015, 0.024, M - 0.015], tex: "wood_osb", layer: "f3_frame", label: "3F 剛床合板", groupId: "f3_floor_deck" });
          } else {
            pushPart(7, 2, { pos: [(c + 1) * M, 6.072, (r + 0.5) * M], size: [2 * M - 0.015, 0.024, M - 0.015], tex: "wood_osb", layer: "f3_frame", label: "3F 剛床合板", groupId: "f3_floor_deck" });
          }
        }
      }
      // 3F Posts & top eaves beams
      for (const [cx, cz] of [[-4,-3],[-2,-3],[0,-3],[2,-3],[4,-3],[-4,3],[-2,3],[0,3],[4,3],[-4,-1],[-4,1],[4,-1],[4,1]]) {
        pushPart(7, 3, { pos: [cx * M, p3Y, cz * M], size: [0.11, p3H, 0.11], tex: "wood_hinoki", layer: "f3_frame", label: "3F 構造柱", groupId: "f3_frame_posts" });
      }
      for (const eb of [
        { pos: [0, 8.67, -HD], size: [HW * 2 + 0.12, 0.18, 0.12] },
        { pos: [0, 8.67, HD], size: [HW * 2 + 0.12, 0.18, 0.12] },
        { pos: [-HW, 8.67, 0], size: [0.12, 0.18, HD * 2] },
        { pos: [HW, 8.67, 0], size: [0.12, 0.18, HD * 2] },
      ]) {
        pushPart(7, 3, { pos: eb.pos, size: eb.size, tex: "wood_cedar", layer: "f3_frame", label: "3F 軒桁・小屋梁", groupId: "f3_frame_posts" });
      }
      // 3F Outer Walls (OSB + housewrap + siding + bright south panorama windows!)
      const f3Panels = [
        // South (left, middle pier, right, sill & header around wide 3F window)
        { pos: [-2.6 * M, (6.06 + y3Ceil) * 0.5, HD + 0.09], size: [2.8 * M, FLOOR_H, 0.042], g: "f3_s_l" },
        { pos: [3.25 * M, (6.06 + y3Ceil) * 0.5, HD + 0.09], size: [1.5 * M, FLOOR_H, 0.042], g: "f3_s_r" },
        { pos: [0.65 * M, 6.06 + 0.42, HD + 0.09], size: [3.7 * M, 0.84, 0.042], g: "f3_s_b" },
        { pos: [0.65 * M, y3Ceil - 0.30, HD + 0.09], size: [3.7 * M, 0.60, 0.042], g: "f3_s_t" },
        // North, West, East solid + accent windows
        { pos: [0, (6.06 + y3Ceil) * 0.5, -HD - 0.09], size: [HW * 2, FLOOR_H, 0.042], g: "f3_n" },
        { pos: [-HW - 0.09, (6.06 + y3Ceil) * 0.5, 0], size: [0.042, FLOOR_H, HD * 2], g: "f3_w" },
        { pos: [HW + 0.09, (6.06 + y3Ceil) * 0.5, 0], size: [0.042, FLOOR_H, HD * 2], g: "f3_e" },
      ];
      for (const wp of f3Panels) {
        pushPart(9, 0, { pos: wp.pos, size: wp.size, tex: "wood_osb", layer: "f3_wall", label: "3F 構造用合板", groupId: "osb_3f_all", hiddenBySub: { stageIndex: 9, subIdx: 2 } });
        pushPart(10, 1, { pos: wp.pos, size: wp.size, tex: "siding_shikkui", styleKey: "siding", layer: "f3_wall", label: "3F 外壁仕上げ", groupId: "sid_3f_all" });
      }
      // 3F South panorama glass window + sash frame
      pushPart(9, 1, { pos: [0.65 * M, 7.68, HD + 0.09], size: [3.7 * M, 1.26, 0.024], color: "#9dc8e2", alpha: 0.36, spec: 0.85, layer: "f3_wall", label: "3F スカイラウンジ窓", groupId: "op_3f_south", emissiveNight: [0.68, 0.50, 0.26], noShadow: true });
      for (const fy of [7.05, 8.31]) {
        pushPart(9, 1, { pos: [0.65 * M, fy, HD + 0.095], size: [3.74 * M, 0.06, 0.11], color: "#2d3035", styleKey: "sash", layer: "f3_wall", label: "3F サッシ枠", groupId: "op_3f_south" });
      }
      // 3F Flooring WITH stairwell cutout (x: -2M..-1M, z: -2M..+1M) so 2F->3F stairs open cleanly!
      pushPart(12, 0, { pos: [1.5 * M, y3Fin - 0.008, 0], size: [5 * M - 0.06, 0.02, HD * 2 - 0.1], tex: "floor_oak", styleKey: "floor", layer: "f3_int", label: "3F 無垢フローリング（東）", groupId: "f3_fin_floor" });
      pushPart(12, 0, { pos: [-3.0 * M, y3Fin - 0.008, 0], size: [2 * M - 0.06, 0.02, HD * 2 - 0.1], tex: "floor_oak", styleKey: "floor", layer: "f3_int", label: "3F 無垢フローリング（西）", groupId: "f3_fin_floor" });
      pushPart(12, 0, { pos: [-1.5 * M, y3Fin - 0.008, -2.5 * M], size: [M, 0.02, M - 0.05], tex: "floor_oak", styleKey: "floor", layer: "f3_int", label: "3F 階段ホール床（北）", groupId: "f3_fin_floor" });
      pushPart(12, 0, { pos: [-1.5 * M, y3Fin - 0.008, 2.0 * M], size: [M, 0.02, 2 * M - 0.05], tex: "floor_oak", styleKey: "floor", layer: "f3_int", label: "3F 階段ホール床（南）", groupId: "f3_fin_floor" });
      for (let i = 0; i < 12; i++) {
        const ty = 3.40 + ((i + 1) / 12) * FLOOR_H;
        const tz = 1.05 * M - (i / 11) * (2.85 * M);
        pushPart(12, 1, { pos: [-1.5 * M, ty, tz], size: [0.80, 0.045, 0.24], tex: "wood_hinoki", layer: "f3_int", label: `2F→3F階段 ${i + 1}段目`, groupId: "f3_stairs" });
      }
      pushPart(12, 3, { pos: [1.5 * M, y3Fin + 0.22, -1.2 * M], size: [2.1, 0.42, 0.85], color: "#6c807c", styleKey: "decor", stylePart: "sofa", layer: "f3_int", label: "3F スカイラウンジソファ", groupId: "f3_lounge" });
      pushPart(12, 3, { pos: [1.5 * M, y3Fin + 0.50, -1.55 * M], size: [2.1, 0.40, 0.18], color: "#5e726e", styleKey: "decor", stylePart: "sofaBack", layer: "f3_int", label: "3F ソファ背もたれ", groupId: "f3_lounge" });
      pushPart(12, 3, { shape: "cylinder", pos: [0.8 * M, y3Ceil - 0.20, 0.2 * M], size: [0.42, 0.10, 0.42], color: "#fff3cc", isLight: true, emissiveDay: [0.22, 0.18, 0.06], emissiveNight: [1.0, 0.80, 0.42], layer: "f3_int", label: "3F シーリング照明", groupId: "f3_lounge" });
    }

    // -----------------------------------------------------------------
    // 2. ROOF TYPE: gable (existing) | shed (片流れ) | flat (屋上テラス!)
    // -----------------------------------------------------------------
    if (plan.roofType === "shed" || plan.roofType === "flat") {
      // Remove existing gable roof framing, roof panels, & gable triangles
      removePartIf((p) =>
        p.layer === "roof_frame" ||
        p.layer === "roof" ||
        p.shape === "gable"
      );

      if (plan.roofType === "shed") {
        // Bold modern mono-pitch roof sloping North (-Z, low) -> South (+Z, high +1.65m)
        const rise = 1.65;
        const run = HD * 2 + EAVE_Z * 2;
        const len = Math.hypot(run, rise);
        const ang = -Math.atan2(rise, run); // +Z side higher!
        const cy = roofBaseY + rise * 0.5 + 0.10;
        const hwR = HW + EAVE_X;

        for (let i = 0; i < 8; i++) {
          const x = -hwR + 0.25 + (i / 7) * (hwR * 2 - 0.5);
          pushPart(8, 0, { pos: [x, cy, 0], size: [0.06, 0.09, len], rot: [ang, 0, 0], tex: "wood_hinoki", layer: "roof_frame", label: "片流れ垂木", pad: 0.14 });
        }
        pushPart(8, 1, { pos: [0, cy + 0.06, 0], size: [hwR * 2, 0.032, len], rot: [ang, 0, 0], tex: "wood_osb", layer: "roof", label: "片流れ 野地板", groupId: "shed_osb" });
        pushPart(8, 2, { pos: [0, cy + 0.09, 0], size: [hwR * 2, 0.018, len + 0.02], rot: [ang, 0, 0], tex: "roofing_felt", layer: "roof", label: "防水ルーフィング", groupId: "shed_felt" });
        const bayW = (hwR * 2) / 4;
        for (let i = 0; i < 4; i++) {
          const x = -hwR + (i + 0.5) * bayW;
          pushPart(10, 0, { pos: [x, cy + 0.14, 0], size: [bayW + 0.01, 0.07, len + 0.06], rot: [ang, 0, 0], tex: "roof_galva", styleKey: "roof", layer: "roof", label: "片流れ 屋根材", pad: 0.08 });
        }
        // Sharp fascia trim & north gutter
        pushPart(10, 0, { pos: [0, roofBaseY + 0.08, -HD - EAVE_Z - 0.04], size: [hwR * 2 + 0.08, 0.09, 0.09], color: "#2d3035", styleKey: "sash", layer: "roof", label: "北側 雨樋", groupId: "shed_trim" });
        pushPart(10, 0, { pos: [0, roofBaseY + rise + 0.14, HD + EAVE_Z + 0.02], size: [hwR * 2 + 0.08, 0.18, 0.07], color: "#2d3035", styleKey: "sash", layer: "roof", label: "南側 軒先鼻隠し", groupId: "shed_trim" });
        // Watertight South clerestory infill wall reaching cleanly up into shed roof rafters
        const hAtSouth = ((HD + HD + EAVE_Z) / run) * rise + 0.12;
        pushPart(10, 1, { pos: [0, roofBaseY + hAtSouth * 0.5 - 0.02, HD + 0.09], size: [HW * 2 + 0.22, hAtSouth + 0.04, 0.055], tex: "siding_shikkui", styleKey: "siding", layer: floors === 3 ? "f3_wall" : (floors === 1 ? "f1_wall" : "f2_wall"), label: "片流れ 南立ち上がり壁", groupId: "shed_fill" });
        // Watertight East & West tapered side walls (8 tight steps matching exact roof pitch!)
        for (const sx of [-HW - 0.09, HW + 0.09]) {
          for (let k = 0; k < 8; k++) {
            const z0 = -HD + (k / 8) * (HD * 2);
            const z1 = -HD + ((k + 1) / 8) * (HD * 2);
            const zm = (z0 + z1) * 0.5;
            const h = Math.max(0.16, ((zm + HD + EAVE_Z) / run) * rise + 0.10);
            pushPart(10, 1, { pos: [sx, roofBaseY + h * 0.5 - 0.02, zm], size: [0.065, h + 0.04, (HD * 2) / 8 + 0.04], tex: "siding_shikkui", styleKey: "siding", layer: floors === 3 ? "f3_wall" : (floors === 1 ? "f1_wall" : "f2_wall"), label: "側面 勾配壁", groupId: `shed_side_${sx > 0 ? "e" : "w"}` });
          }
        }
      } else {
        // FLAT ROOFTOP TERRACE (陸屋根・屋上バルコニー！)
        for (let i = -3; i <= 3; i++) {
          pushPart(8, 0, { pos: [i * M, roofBaseY + 0.05, 0], size: [0.09, 0.12, HD * 2], tex: "wood_cedar", layer: "roof_frame", label: "陸屋根 垂木・梁" });
        }
        pushPart(8, 1, { pos: [0, roofBaseY + 0.12, 0], size: [HW * 2 + 0.04, 0.04, HD * 2 + 0.04], tex: "wood_osb", layer: "roof", label: "屋上 下地合板", groupId: "flat_osb" });
        pushPart(8, 2, { pos: [0, roofBaseY + 0.16, 0], size: [HW * 2 + 0.06, 0.045, HD * 2 + 0.06], tex: "concrete_dry", color: "#8e949a", layer: "roof", label: "FRP/ウレタン防水層", groupId: "flat_wp" });
        // Rooftop wood deck terrace tiles seated inside parapet walls!
        pushPart(10, 0, { pos: [0.45 * M, roofBaseY + 0.21, 0.15 * M], size: [HW * 2 - 0.90, 0.055, HD * 2 - 0.55], tex: "deck_wood", uvTile: 1.0, layer: "roof", label: "屋上 ウッドデッキ床", groupId: "flat_deck" });
        // 4 Seamless parapet walls overlapping wall top cleanly (zero slab seam protrusion!)
        const pBot = roofBaseY - 0.04;
        const pTop = roofBaseY + 1.24;
        const pH = pTop - pBot;
        const pY = (pBot + pTop) * 0.5;
        for (const pw of [
          { pos: [0, pY, -HD - 0.03], size: [HW * 2 + 0.28, pH, 0.26] },
          { pos: [0, pY, HD + 0.03], size: [HW * 2 + 0.28, pH, 0.26] },
          { pos: [-HW - 0.03, pY, 0], size: [0.26, pH, HD * 2 + 0.08] },
          { pos: [HW + 0.03, pY, 0], size: [0.26, pH, HD * 2 + 0.08] },
        ]) {
          pushPart(10, 0, { pos: pw.pos, size: pw.size, tex: "siding_shikkui", styleKey: "siding", layer: "roof", label: "屋上パラペット壁", groupId: "flat_parapet" });
          pushPart(10, 0, { pos: [pw.pos[0], pTop + 0.04, pw.pos[2]], size: [pw.size[0] + 0.06, 0.08, pw.size[2] + 0.06], color: "#2d3035", styleKey: "sash", layer: "roof", label: "パラペットアルミ笠木", groupId: "flat_parapet" });
        }
        // Penthouse stair access box (塔屋ペントハウス) rising above stairwell!
        pushPart(10, 0, { pos: [-2.1 * M, roofBaseY + 1.25, -1.3 * M], size: [2.1 * M, 2.25, 2.3 * M], tex: "siding_shikkui", styleKey: "siding", layer: "roof", label: "屋上 塔屋（ペントハウス）", groupId: "flat_penthouse" });
        pushPart(10, 0, { pos: [-2.1 * M, roofBaseY + 2.40, -1.3 * M], size: [2.3 * M, 0.12, 2.5 * M], color: "#2d3035", styleKey: "sash", layer: "roof", label: "塔屋 庇・笠木", groupId: "flat_penthouse" });
        pushPart(10, 0, { pos: [-1.03 * M, roofBaseY + 1.15, -1.2 * M], size: [0.06, 1.85, 0.85], tex: "wood_cedar", layer: "roof", label: "屋上出入口ドア", groupId: "flat_penthouse" });
        // Rooftop pergola beams + lounge sofa + table + planter + warm bollard lamps!
        for (const px of [0.2 * M, 3.0 * M]) {
          pushPart(10, 0, { pos: [px, roofBaseY + 1.35, -2.0 * M], size: [0.10, 2.25, 0.10], tex: "wood_dark", layer: "roof", label: "屋上パーゴラ柱", groupId: "flat_lounge" });
          pushPart(10, 0, { pos: [px, roofBaseY + 1.35, 0.4 * M], size: [0.10, 2.25, 0.10], tex: "wood_dark", layer: "roof", label: "屋上パーゴラ柱", groupId: "flat_lounge" });
        }
        for (let bz = -1.9 * M; bz <= 0.4 * M; bz += 0.55 * M) {
          pushPart(10, 0, { pos: [1.6 * M, roofBaseY + 2.46, bz], size: [3.2 * M, 0.10, 0.08], tex: "wood_cedar", layer: "roof", label: "パーゴラ格子梁", groupId: "flat_lounge" });
        }
        pushPart(10, 0, { pos: [1.6 * M, roofBaseY + 0.46, -0.75 * M], size: [1.85, 0.36, 0.78], color: "#6c807c", styleKey: "decor", stylePart: "sofa", layer: "roof", label: "屋上アウトドアソファ", groupId: "flat_lounge" });
        pushPart(10, 0, { pos: [1.6 * M, roofBaseY + 0.70, -1.08 * M], size: [1.85, 0.34, 0.18], color: "#5e726e", styleKey: "decor", stylePart: "sofaBack", layer: "roof", label: "屋上ソファ背", groupId: "flat_lounge" });
        pushPart(10, 0, { pos: [1.6 * M, roofBaseY + 0.44, 0.25 * M], size: [1.05, 0.06, 0.58], tex: "wood_cedar", layer: "roof", label: "屋上ローテーブル", groupId: "flat_lounge" });
        for (const lx of [0.2 * M, 3.0 * M]) {
          pushPart(10, 0, { shape: "sphere", pos: [lx, roofBaseY + 1.38, 2.0 * M], size: [0.22, 0.22, 0.22], color: "#ffe7a8", isLight: true, emissiveDay: [0.18, 0.14, 0.04], emissiveNight: [1.0, 0.80, 0.40], layer: "roof", label: "屋上ガーデンライト", groupId: "flat_lounge" });
        }
      }
    }

    // -----------------------------------------------------------------
    // 3. L-SHAPE / REVERSE L-SHAPE WING (NE or NW Annex)
    // -----------------------------------------------------------------
    let annexBox = null;
    if (plan.shape === "l_shape" || plan.shape === "l_west") {
      const mirror = plan.shape === "l_west";
      const ax0 = mirror ? -4.0 * M : 1.0 * M;
      const ax1 = mirror ? -1.0 * M : 4.0 * M; // 2.73m wide
      const az0 = -5.0 * M, az1 = -3.0 * M; // 1.82m deep
      const acx = (ax0 + ax1) * 0.5, acz = (az0 + az1) * 0.5;
      const aw = ax1 - ax0, ad = az1 - az0;
      annexBox = { x0: ax0 - 0.32, x1: ax1 + 0.32, z0: az0 - 0.32, z1: az1 + 0.05 };

      // Stage 2: 6 excavation cells
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          pushPart(1, 0, {
            pos: [annexBox.x0 + (c + 0.5) * ((annexBox.x1 - annexBox.x0) / 3), -0.29, annexBox.z0 + (r + 0.5) * ((annexBox.z1 - annexBox.z0) / 2)],
            size: [(annexBox.x1 - annexBox.x0) / 3 + 0.005, 0.58, (annexBox.z1 - annexBox.z0) / 2 + 0.005],
            tex: "soil_top", layer: "dig", digCell: 100 + r * 3 + c, label: "L字袖部 掘削区画", pad: 0.02, dropFrom: 0,
          });
        }
      }
      // Stage 3: gravel, compact, vapor, leveling
      pushPart(2, 0, { pos: [acx, -0.505, acz], size: [aw + 0.4, 0.15, ad + 0.4], tex: "gravel", layer: "found", label: "L字袖 砕石", hiddenBySub: { stageIndex: 2, subIdx: 1 } });
      pushPart(2, 1, { pos: [acx, -0.515, acz], size: [aw + 0.4, 0.13, ad + 0.4], tex: "gravel", color: "#9d9e9b", layer: "found", label: "L字袖 転圧砕石" });
      pushPart(2, 2, { pos: [acx, -0.422, acz], size: [aw + 0.25, 0.016, ad + 0.25], tex: "vapor", layer: "found", label: "L字袖 防湿シート" });
      pushPart(2, 3, { pos: [acx, -0.405, az0], size: [aw + 0.35, 0.032, 0.38], tex: "concrete_dry", layer: "found", label: "L字袖 捨てコン" });

      // Stage 4: Formwork & spacers
      pushPart(3, 0, { pos: [acx, -0.02, az0 - 0.1], size: [aw + 0.24, 0.80, 0.05], tex: "plywood_form", layer: "form", label: "L字北 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 } });
      pushPart(3, 0, { pos: [ax0 - 0.1, -0.02, acz], size: [0.05, 0.80, ad + 0.2], tex: "plywood_form", layer: "form", label: "L字西 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 } });
      pushPart(3, 0, { pos: [ax1 + 0.1, -0.02, acz], size: [0.05, 0.80, ad + 0.2], tex: "plywood_form", layer: "form", label: "L字東 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 } });
      pushPart(3, 1, { pos: [acx, -0.358, acz], size: [0.12, 0.064, 0.12], tex: "concrete_dry", layer: "rebar", label: "L字 スペーサー" });

      // Stage 5: Rebar bars & tie
      pushPart(4, 0, { pos: [acx, -0.31, az0], size: [aw, 0.032, 0.032], tex: "rebar", layer: "rebar", label: "L字主筋 D13" });
      pushPart(4, 1, { pos: [acx, -0.305, acz], size: [aw, 0.022, 0.022], tex: "rebar", layer: "rebar", label: "L字ベース筋 D10" });
      pushPart(4, 2, { pos: [ax0, 0.04, az0], size: [0.022, 0.65, 0.022], tex: "rebar", layer: "rebar", label: "L字立ち上がり筋" });
      pushPart(4, 3, { pos: [acx, -0.27, acz], size: [0.07, 0.04, 0.07], color: "#dce4ec", spec: 0.55, layer: "rebar", label: "L字 結束線" });

      // Stage 6: Base slab, bolts, stem walls
      pushPart(5, 1, { pos: [acx, -0.29, acz], size: [aw + 0.16, 0.20, ad + 0.16], tex: "concrete_wet", layer: "found", label: "L字ベース生コン", replaceBy: { stageIndex: 5, subIdx: 3, tex: "concrete_dry" } });
      pushPart(5, 2, { shape: "cylinder", pos: [ax0, 0.48, az0], size: [0.034, 0.28, 0.034], color: "#f0b429", layer: "rebar", label: "L字隅 アンカーボルト" });
      pushPart(5, 3, { pos: [acx, 0.095, az0], size: [aw + 0.16, 0.57, 0.16], tex: "concrete_dry", layer: "found", label: "L字北 基礎立ち上がり", groupId: "l_stem" });
      pushPart(5, 3, { pos: [ax0, 0.095, acz], size: [0.16, 0.57, ad], tex: "concrete_dry", layer: "found", label: "L字西 基礎立ち上がり", groupId: "l_stem" });
      pushPart(5, 3, { pos: [ax1, 0.095, acz], size: [0.16, 0.57, ad], tex: "concrete_dry", layer: "found", label: "L字東 基礎立ち上がり", groupId: "l_stem" });

      // Stage 7: gaskets, sills, foam, subfloor
      pushPart(6, 0, { pos: [acx, 0.392, az0], size: [aw, 0.025, 0.14], color: "#2b2f33", layer: "found", label: "L字 基礎パッキン" });
      pushPart(6, 1, { pos: [acx, 0.457, acz], size: [aw, 0.105, ad], tex: "wood_hinoki", layer: "f1_frame", label: "L字 土台・大引" });
      pushPart(6, 3, { pos: [acx, 0.45, acz], size: [aw - 0.14, 0.08, ad - 0.14], tex: "insulation_floor", layer: "f1_frame", label: "L字 床下断熱材" });
      pushPart(6, 4, { pos: [acx, 0.522, acz], size: [aw, 0.024, ad], tex: "wood_osb", layer: "f1_frame", label: "L字 1F剛床合板" });

      // Stage 8–13: Stack annex stories matching plan.floors, AND carve real doorway openings into mother-house north wall!
      const openX0 = ax0 + 0.34, openX1 = ax1 - 0.34; // ~2.05m wide open portal between main house & wing!
      const openCX = (openX0 + openX1) * 0.5, openW = openX1 - openX0;

      // Helper: split any solid north-wall panel (OSB / wrap / siding / drywall / insul) cleanly around [openX0, openX1]
      const carveNorthWallForAnnex = () => {
        const toAdd = [];
        const removeIds = new Set();
        for (const p of bp.parts) {
          if (p.shape !== "box" || p.size[2] > 0.25) continue;
          const isNorthPlane = Math.abs(p.pos[2] - (-HD)) < 0.18;
          if (!isNorthPlane) continue;
          const px0 = p.pos[0] - p.size[0] * 0.5;
          const px1 = p.pos[0] + p.size[0] * 0.5;
          const py0 = p.pos[1] - p.size[1] * 0.5;
          const py1 = p.pos[1] + p.size[1] * 0.5;
          // Remove north windows that would float inside the interior doorway opening!
          if (px1 <= openX0 + 0.02 || px0 >= openX1 - 0.02) continue;
          const floorBase = py1 <= 3.55 ? 0.55 : (py1 <= 6.25 ? 3.40 : 6.10);
          const headY = floorBase + 2.15;
          if (py0 >= headY) continue; // already above lintel
          if (p.alpha < 0.99 || p.styleKey === "sash" || p.label.includes("窓")) {
            removeIds.add(p.id);
            continue;
          }
          // Carve left piece, right piece, and header lintel piece above doorway!
          removeIds.add(p.id);
          const makePiece = (x0, x1, y0, y1) => {
            if (x1 - x0 < 0.04 || y1 - y0 < 0.04) return;
            toAdd.push({
              ...p,
              pos: [(x0 + x1) * 0.5, (y0 + y1) * 0.5, p.pos[2]],
              size: [x1 - x0, y1 - y0, p.size[2]],
            });
          };
          makePiece(px0, Math.min(px1, openX0), py0, py1); // left of doorway
          makePiece(Math.max(px0, openX1), px1, py0, py1); // right of doorway
          makePiece(Math.max(px0, openX0), Math.min(px1, openX1), headY, py1); // header lintel above doorway
        }
        if (removeIds.size > 0) {
          removePartIf((p) => removeIds.has(p.id));
          for (const np of toAdd) {
            pushPart(np.stageIndex, np.subIdx, np);
          }
        }
      };
      carveNorthWallForAnnex();

      // Relocate kitchen back cupboard, fridge & AC off the L-shape annex doorway so the room opens wide to the LDK!
      if (plan.shape === "l_shape") {
        removePartIf((p) => p.groupId === "f1_cupboard" || (p.groupId === "f1_ac_curtain" && p.pos[2] < -1.0));
        // Compact back counter + appliances + fridge neatly west of openX0 (x: -0.95..1.10m)
        pushPart(12, 2, { pos: [-0.30 * M, 0.98, -2.62 * M], size: [1.08, 0.84, 0.48], tex: "wood_dark", color: "#5c5752", layer: "f1_int", label: "背面カップボード", groupId: "f1_cupboard" });
        pushPart(12, 2, { pos: [-0.30 * M, 1.42, -2.62 * M], size: [1.10, 0.04, 0.52], color: "#eeece6", spec: 0.42, layer: "f1_int", label: "カップボード天板", groupId: "f1_cupboard" });
        pushPart(12, 2, { pos: [-0.52 * M, 1.62, -2.62 * M], size: [0.42, 0.34, 0.34], color: "#2d3035", spec: 0.4, layer: "f1_int", label: "オーブンレンジ", groupId: "f1_cupboard" });
        pushPart(12, 2, { pos: [0.02 * M, 1.56, -2.62 * M], size: [0.22, 0.24, 0.22], color: "#c44d35", spec: 0.4, layer: "f1_int", label: "エスプレッソマシン", groupId: "f1_cupboard" });
        pushPart(12, 2, { pos: [0.68 * M, 1.48, -2.52 * M], size: [0.74, 1.84, 0.64], color: "#d8dee4", spec: 0.55, layer: "f1_int", label: "フレンチドア冷蔵庫", groupId: "f1_cupboard" });
        pushPart(12, 2, { pos: [0.68 * M, 1.72, -2.19 * M], size: [0.015, 0.95, 0.02], color: "#78808a", layer: "f1_int", label: "冷蔵庫目地", groupId: "f1_cupboard" });
        pushPart(12, 2, { pos: [-0.15 * M, 2.75, -HD + 0.20], size: [0.84, 0.26, 0.22], color: "#f6f7f8", spec: 0.35, layer: "f1_int", label: "エアコン室内機", groupId: "f1_ac_curtain" });
      }

      for (let f = 1; f <= floors; f++) {
        const y0 = f === 1 ? 0.51 : (f === 2 ? 3.36 : 6.06);
        const yFin = y0 + 0.04;
        const y1 = f === 1 ? 3.36 : (f === 2 ? 6.06 : 8.76);
        const h = y1 - y0;
        const ym = (y0 + y1) * 0.5;
        const lFrame = f === 1 ? "f1_frame" : (f === 2 ? "f2_frame" : "f3_frame");
        const lWall = f === 1 ? "f1_wall" : (f === 2 ? "f2_wall" : "f3_wall");
        const lInt = f === 1 ? "f1_int" : (f === 2 ? "f2_int" : "f3_int");
        const stPostSub = f === 1 ? 0 : 3;

        pushPart(7, stPostSub, { pos: [ax0, ym, az0], size: [0.11, h, 0.11], tex: "wood_hinoki", layer: lFrame, label: `L字 ${f}F柱`, groupId: `l_p_${f}` });
        pushPart(7, stPostSub, { pos: [ax1, ym, az0], size: [0.11, h, 0.11], tex: "wood_hinoki", layer: lFrame, label: `L字 ${f}F柱`, groupId: `l_p_${f}` });
        // Crisp wooden doorway casing frame connecting main house <-> annex wing!
        pushPart(12, 0, { pos: [openX0, yFin + 1.07, -HD], size: [0.07, 2.15, 0.24], tex: "wood_cedar", layer: lInt, label: `L字 ${f}F開口枠（左）`, groupId: `l_door_${f}` });
        pushPart(12, 0, { pos: [openX1, yFin + 1.07, -HD], size: [0.07, 2.15, 0.24], tex: "wood_cedar", layer: lInt, label: `L字 ${f}F開口枠（右）`, groupId: `l_door_${f}` });
        pushPart(12, 0, { pos: [openCX, yFin + 2.15, -HD], size: [openW + 0.12, 0.08, 0.26], tex: "wood_cedar", layer: lInt, label: `L字 ${f}F鴨居`, groupId: `l_door_${f}` });

        // Annex north window bounds (real cut-through opening in OSB, siding AND drywall!)
        const winW = 1.35, winH = 1.05;
        const winX0 = acx - winW * 0.5, winX1 = acx + winW * 0.5;
        const winY0 = y0 + 0.925, winY1 = winY0 + winH;
        const sideW = (aw - winW) * 0.5;
        const nWallPieces = [
          { x0: ax0 - 0.08, x1: ax1 + 0.08, y0, y1: winY0 },
          { x0: ax0 - 0.08, x1: ax1 + 0.08, y0: winY1, y1 },
          { x0: ax0 - 0.08, x1: winX0, y0: winY0, y1: winY1 },
          { x0: winX1, x1: ax1 + 0.08, y0: winY0, y1: winY1 },
        ];
        for (const np of nWallPieces) {
          const pw = np.x1 - np.x0, ph = np.y1 - np.y0;
          const px = (np.x0 + np.x1) * 0.5, py = (np.y0 + np.y1) * 0.5;
          pushPart(9, 0, { pos: [px, py, az0 - 0.08], size: [pw, ph, 0.045], tex: "wood_osb", layer: lWall, label: `L字 ${f}F合板`, groupId: `l_w_osb_${f}`, hiddenBySub: { stageIndex: 9, subIdx: 2 } });
          pushPart(10, 1, { pos: [px, py, az0 - 0.09], size: [pw, ph, 0.045], tex: "siding_shikkui", styleKey: "siding", layer: lWall, label: `L字 ${f}F外壁`, groupId: `l_w_sid_${f}` });
        }
        // West/East full-height exterior walls (zero sky gap!)
        pushPart(10, 1, { pos: [ax0 - 0.09, ym, acz], size: [0.045, h, ad + 0.08], tex: "siding_shikkui", styleKey: "siding", layer: lWall, label: `L字 ${f}F外壁`, groupId: `l_w_sid_${f}` });
        pushPart(10, 1, { pos: [ax1 + 0.09, ym, acz], size: [0.045, h, ad + 0.08], tex: "siding_shikkui", styleKey: "siding", layer: lWall, label: `L字 ${f}F外壁`, groupId: `l_w_sid_${f}` });
        // Interior gypsum drywall panels sealed floor-to-ceiling on West, East, and around North window!
        pushPart(11, 2, { pos: [ax0 + 0.03, ym, acz], size: [0.03, h - 0.04, ad - 0.06], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F内壁（西）` });
        pushPart(11, 2, { pos: [ax1 - 0.03, ym, acz], size: [0.03, h - 0.04, ad - 0.06], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F内壁（東）` });
        pushPart(11, 2, { pos: [acx, (y0 + winY0) * 0.5, az0 + 0.03], size: [aw - 0.06, winY0 - y0, 0.03], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F北内壁（下）` });
        pushPart(11, 2, { pos: [acx, (winY1 + y1) * 0.5, az0 + 0.03], size: [aw - 0.06, y1 - winY1, 0.03], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F北内壁（上）` });
        pushPart(11, 2, { pos: [ax0 + sideW * 0.5, (winY0 + winY1) * 0.5, az0 + 0.03], size: [sideW - 0.02, winH, 0.03], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F北内壁（左）` });
        pushPart(11, 2, { pos: [ax1 - sideW * 0.5, (winY0 + winY1) * 0.5, az0 + 0.03], size: [sideW - 0.02, winH, 0.03], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F北内壁（右）` });
        // Transparent glass window + 4 crisp sash bars
        pushPart(9, 1, { pos: [acx, (winY0 + winY1) * 0.5, az0 - 0.04], size: [winW, winH, 0.024], color: "#9dc8e2", alpha: 0.36, spec: 0.85, layer: lWall, label: `L字 ${f}F北窓`, emissiveNight: [0.6, 0.45, 0.22], noShadow: true });
        pushPart(9, 1, { pos: [acx, winY0, az0 - 0.04], size: [winW + 0.08, 0.055, 0.14], color: "#2d3035", styleKey: "sash", layer: lWall, label: `L字 ${f}Fサッシ枠` });
        pushPart(9, 1, { pos: [acx, winY1, az0 - 0.04], size: [winW + 0.08, 0.055, 0.14], color: "#2d3035", styleKey: "sash", layer: lWall, label: `L字 ${f}Fサッシ枠` });
        pushPart(9, 1, { pos: [winX0, (winY0 + winY1) * 0.5, az0 - 0.04], size: [0.055, winH, 0.14], color: "#2d3035", styleKey: "sash", layer: lWall, label: `L字 ${f}Fサッシ枠` });
        pushPart(9, 1, { pos: [winX1, (winY0 + winY1) * 0.5, az0 - 0.04], size: [0.055, winH, 0.14], color: "#2d3035", styleKey: "sash", layer: lWall, label: `L字 ${f}Fサッシ枠` });
        // Floor + finished ceiling liner + interior room ceiling light + cozy furniture per floor!
        pushPart(12, 0, { pos: [acx, yFin, acz], size: [aw - 0.06, 0.025, ad - 0.06], tex: f === 1 ? "tatami" : "floor_oak", styleKey: f === 1 ? null : "floor", layer: lInt, label: `L字 ${f}F床仕上げ` });
        pushPart(11, 2, { pos: [acx, y1 - 0.03, acz], size: [aw - 0.06, 0.03, ad - 0.04], tex: "drywall", styleKey: "wall", layer: lInt, label: `L字 ${f}F天井ボード` });
        pushPart(12, 3, { shape: "cylinder", pos: [acx, y1 - 0.10, acz], size: [0.36, 0.08, 0.36], color: "#fff3cc", isLight: true, emissiveDay: [0.22, 0.18, 0.06], emissiveNight: [1.0, 0.80, 0.42], layer: lInt, label: `L字 ${f}F照明`, groupId: `l_room_${f}` });
        if (f === 1) {
          pushPart(12, 3, { pos: [acx, yFin + 0.30, acz], size: [0.95, 0.06, 0.72], tex: "wood_dark", layer: lInt, label: "和室 ロー座卓", groupId: `l_room_${f}` });
          for (const zx of [-0.78, 0.78]) {
            pushPart(12, 3, { pos: [acx + zx, yFin + 0.06, acz], size: [0.42, 0.08, 0.42], color: "#6c807c", styleKey: "decor", stylePart: "sofa", layer: lInt, label: "和モダン座布団", groupId: `l_room_${f}` });
          }
        } else {
          pushPart(12, 3, { pos: [acx, yFin + 0.72, az0 + 0.38], size: [1.25, 0.06, 0.55], tex: "wood_cedar", layer: lInt, label: `袖 ${f}Fカウンターデスク`, groupId: `l_room_${f}` });
          pushPart(12, 3, { pos: [acx, yFin + 0.42, az0 + 0.92], size: [0.42, 0.42, 0.42], color: "#5e726e", styleKey: "decor", stylePart: "sofa", layer: lInt, label: `袖 ${f}Fチェア`, groupId: `l_room_${f}` });
        }
      }
      // Flat waterproof annex roof with dark coping!
      pushPart(10, 0, { pos: [acx, roofBaseY + 0.12, acz], size: [aw + 0.35, 0.16, ad + 0.35], color: "#32363c", styleKey: "roof", stylePart: "cap", layer: "roof", label: "L字袖 陸屋根防水・笠木", groupId: "l_roof_cap" });
      // Shift North privacy fence cleanly back to clear annex & extend side fences to meet it!
      for (const p of bp.parts) {
        if (p.label === "北側 木製フェンス") {
          p.pos = [p.pos[0], 0.72, -5.85];
        } else if (p.label === "東側 木製フェンス") {
          p.pos = [p.pos[0], 0.72, -0.72];
          p.size = [0.09, 1.44, 10.26];
        } else if (p.label === "西側 木製フェンス") {
          p.pos = [p.pos[0], 0.72, -2.12];
          p.size = [0.09, 1.44, 7.46];
        }
      }
    }

    // -----------------------------------------------------------------
    // 4. CARPORT: none | single (片持ち1台) | wide (2台ワイドSC木調天井!)
    //    Strictly seated INSIDE yard fence & behind street curb (z < 6.22)!
    // -----------------------------------------------------------------
    if (plan.carport === "single" || plan.carport === "wide") {
      const isWide = plan.carport === "wide";
      const cpX = isWide ? 4.95 : 4.55;
      const cpZ = 4.10;
      const cpW = isWide ? 4.25 : 2.60;
      const cpD = 3.85;
      const cpH = 2.48;

      if (isWide) {
        // Move symbol maple tree cleanly to West-Front garden AND widen east/north fences so carport sits 100% INSIDE the lot fence!
        for (const p of bp.parts) {
          if (p.label && p.label.startsWith("シンボルツリー")) {
            const dx = (-HW - 1.45) - (HW + 1.35);
            const dz = 1.4 - 1.85;
            p.pos = [p.pos[0] + dx, p.pos[1], p.pos[2] + dz];
          } else if (p.label === "東側 木製フェンス") {
            p.pos = [7.55, p.pos[1], p.pos[2]];
          } else if (p.label === "北側 木製フェンス") {
            p.pos = [0.68, p.pos[1], p.pos[2]];
            p.size = [13.76, p.size[1], p.size[2]];
          }
        }
      }

      // Columns + concrete footing bases
      const colXs = isWide ? [cpX - cpW * 0.46, cpX + cpW * 0.46] : [cpX + cpW * 0.46];
      const colZs = [cpZ - cpD * 0.38, cpZ + cpD * 0.38];
      for (const cx of colXs) {
        for (const cz of colZs) {
          pushPart(13, 1, { pos: [cx, cpH * 0.5, cz], size: [0.14, cpH, 0.14], color: "#2c3138", spec: 0.45, layer: "ext", label: "カーポート柱（アルミ）", groupId: "ext_carport" });
          pushPart(13, 1, { pos: [cx, 0.08, cz], size: [0.34, 0.16, 0.34], tex: "concrete_dry", layer: "ext", label: "カーポート独立基礎", groupId: "ext_carport" });
        }
      }
      // Roof frame + beams
      pushPart(13, 1, { pos: [cpX, cpH + 0.09, cpZ], size: [cpW, 0.12, cpD], color: "#2c3138", spec: 0.45, layer: "ext", label: isWide ? "2台用カーポート屋根（SC風）" : "カーポート屋根枠", groupId: "ext_carport" });
      if (isWide) {
        // Warm cedar wood-soffit ceiling underside + 2 glowing LED downlights!
        pushPart(13, 1, { pos: [cpX, cpH + 0.02, cpZ], size: [cpW - 0.14, 0.03, cpD - 0.14], tex: "wood_cedar", layer: "ext", label: "カーポート木調軒天", groupId: "ext_carport" });
        for (const lx of [cpX - 1.0, cpX + 1.0]) {
          pushPart(13, 1, { shape: "cylinder", pos: [lx, cpH - 0.01, cpZ], size: [0.16, 0.03, 0.16], color: "#fff3cc", isLight: true, emissiveDay: [0.12, 0.10, 0.03], emissiveNight: [1.0, 0.84, 0.50], layer: "ext", label: "カーポートLED灯", groupId: "ext_carport" });
        }
      } else {
        // Translucent smoked polycarbonate roof panels!
        pushPart(13, 1, { pos: [cpX, cpH + 0.16, cpZ], size: [cpW - 0.12, 0.035, cpD - 0.12], color: "#607d94", alpha: 0.54, spec: 0.78, layer: "ext", label: "ポリカ屋根パネル", groupId: "ext_carport", noShadow: true });
      }
    }

    // -----------------------------------------------------------------
    // 5. FLOOR HEATING (温水/電気式床暖房) + TYPE-1 VENTILATION + SEISMIC DAMPER
    // -----------------------------------------------------------------
    if (plan.floorHeat === "hotwater" || plan.floorHeat === "electric") {
      const col = plan.floorHeat === "hotwater" ? "#e85d35" : "#d97706";
      const lbl = plan.floorHeat === "hotwater" ? "温水式床暖房パイプループ" : "電気式PTC床暖パネル";
      for (let i = 0; i < 6; i++) {
        pushPart(12, 0, {
          pos: [1.35 * M, 0.538, -0.7 * M + i * 0.52 * M],
          size: [4.0 * M, 0.016, 0.09],
          color: col, layer: "f1_frame", label: lbl, groupId: "f1_floor_heat", pad: 0.04,
        });
      }
      // Header manifold on north wall
      pushPart(12, 0, { pos: [-0.82 * M, 0.68, -0.9 * M], size: [0.22, 0.34, 0.14], color: "#cfd8e3", layer: "f1_frame", label: "床暖房ヘッダー制御盤", groupId: "f1_floor_heat", pad: 0.05 });
    }
    if (plan.vent === "type1") {
      // Type-1 heat-exchange ventilation unit + ceiling insulated ducts!
      pushPart(11, 0, { pos: [-2.8 * M, 2.75, -0.3 * M], size: [0.68, 0.32, 0.58], color: "#d8e0e8", spec: 0.4, layer: "f1_frame", label: "第1種全熱交換換気ユニット", groupId: "vent_type1" });
      for (const [vx, vz, sx, sz] of [
        [0.4 * M, -0.3 * M, 5.8 * M, 0.14],
        [1.5 * M, 1.0 * M, 0.14, 2.5 * M],
        [-2.8 * M, -1.6 * M, 0.14, 2.2 * M],
      ]) {
        pushPart(11, 0, { pos: [vx, 2.98, vz], size: [sx, 0.14, sz], color: "#b6c2cc", spec: 0.35, layer: "f1_frame", label: "換気断熱ダクト(Φ100)", groupId: "vent_type1" });
      }
    }
    if (plan.seismic === "damper") {
      // X-brace steel oil/rubber seismic dampers placed cleanly inside solid 1F shear bays (never across annex doorways!)
      const len = Math.hypot(1.3, 2.55);
      const ang = Math.atan2(2.55, 1.3);
      const dampers = plan.shape === "l_shape"
        ? [[HW - 0.08, -2.0 * M, ang, true], [HW - 0.08, -2.0 * M, -ang, true], [-HW + 0.08, 1.85 * M, ang, true]]
        : [[3.3 * M, -HD + 0.08, ang, false], [3.3 * M, -HD + 0.08, -ang, false], [-HW + 0.08, 1.85 * M, ang, true]];
      for (const [dx, dz, rot, isYZ] of dampers) {
        pushPart(7, 1, {
          pos: [dx, 1.84, dz],
          size: isYZ ? [0.07, 0.09, len] : [len, 0.09, 0.07],
          rot: isYZ ? [rot, 0, 0] : [0, 0, rot],
          color: "#b91c1c", spec: 0.6, layer: "f1_frame", label: "制震オイルダンパー", groupId: "seismic_dampers",
        });
      }
    }

    // -----------------------------------------------------------------
    // 4.5. GARDEN & OUTDOOR STYLE: lawn | deck | zen | terrace
    // -----------------------------------------------------------------
    const gd = plan.garden || "lawn";
    if (gd === "deck") {
      pushPart(13, 1, { pos: [0.8 * M, 0.24, HD + 1.15], size: [4.6 * M, 0.14, 1.85], tex: "deck_wood", uvTile: 1.0, layer: "ext", label: "拡張ウッドデッキ", groupId: "ext_garden" });
      for (const lx of [-1.45 * M, 3.05 * M]) {
        pushPart(13, 1, { pos: [lx, 0.68, HD + 2.02], size: [0.08, 0.90, 0.08], tex: "wood_dark", layer: "ext", label: "デッキ目隠し柱", groupId: "ext_garden" });
      }
      for (const ry of [0.58, 0.80, 1.02]) {
        pushPart(13, 1, { pos: [0.8 * M, ry, HD + 2.05], size: [4.6 * M, 0.12, 0.04], tex: "wood_cedar", layer: "ext", label: "デッキ目隠し格子", groupId: "ext_garden" });
      }
    } else if (gd === "zen") {
      pushPart(13, 1, { pos: [-0.8 * M, 0.04, HD + 1.35], size: [5.4 * M, 0.06, 2.0], color: "#ddd9d0", layer: "ext", label: "白川砂・枯山水庭", groupId: "ext_garden" });
      for (let i = 0; i < 4; i++) {
        pushPart(13, 1, { shape: "cylinder", pos: [-2.4 * M + i * 1.1 * M, 0.08, HD + 1.35 + (i % 2 ? 0.22 : -0.18)], size: [0.56, 0.07, 0.44], color: "#6e7275", layer: "ext", label: "飛び石（御影石）", groupId: "ext_garden" });
      }
      pushPart(13, 1, { shape: "sphere", pos: [-2.8 * M, 0.28, HD + 1.05], size: [0.68, 0.46, 0.54], color: "#5e6469", layer: "ext", label: "和モダン景石", groupId: "ext_garden" });
    } else if (gd === "terrace") {
      pushPart(13, 1, { pos: [1.0 * M, 0.14, HD + 1.25], size: [4.2 * M, 0.18, 2.1], tex: "tile_porch", uvTile: 0.85, color: "#cfc9be", layer: "ext", label: "タイルテラス床", groupId: "ext_garden" });
      pushPart(13, 1, { pos: [1.0 * M, 0.45, HD + 1.85], size: [1.45, 0.12, 0.45], tex: "wood_cedar", layer: "ext", label: "テラス木調ベンチ", groupId: "ext_garden" });
      for (const bx of [0.35 * M, 1.65 * M]) {
        pushPart(13, 1, { pos: [bx, 0.30, HD + 1.85], size: [0.10, 0.22, 0.38], color: "#2c3138", layer: "ext", label: "ベンチ脚", groupId: "ext_garden" });
      }
    }

    // -----------------------------------------------------------------
    // 4.6. INTERIOR LAYOUTS (1F wamodern / cafe_loft / theater_luxe,
    //      2F suite / gym_hobby / atelier, & 2F Atrium Void!)
    // -----------------------------------------------------------------
    const interior = INT_STYLES.includes(plan.interior) ? plan.interior : "ldk_island";
    const room2f = ROOM2F_STYLES.includes(plan.room2f) ? plan.room2f : "family";
    const isAtrium = floors >= 2 && plan.voidStyle === "atrium";

    // Helper: split box cleanly leaving a rectangular cutout hole!
    const pushFloorWithHole = (p, hx0, hx1, hz0, hz1, labelBase) => {
      const px0 = p.pos[0] - p.size[0] * 0.5, px1 = p.pos[0] + p.size[0] * 0.5;
      const pz0 = p.pos[2] - p.size[2] * 0.5, pz1 = p.pos[2] + p.size[2] * 0.5;
      const ox0 = Math.max(px0, hx0), ox1 = Math.min(px1, hx1);
      const oz0 = Math.max(pz0, hz0), oz1 = Math.min(pz1, hz1);
      if (ox1 <= ox0 + 0.02 || oz1 <= oz0 + 0.02) { pushPart(p.stageIndex, p.subIdx, p); return; }
      const addRect = (x0, x1, z0, z1, suffix) => {
        if (x1 - x0 < 0.04 || z1 - z0 < 0.04) return;
        pushPart(p.stageIndex, p.subIdx, {
          ...p, pos: [(x0 + x1) * 0.5, p.pos[1], (z0 + z1) * 0.5], size: [x1 - x0, p.size[1], z1 - z0],
          label: `${labelBase}${suffix}`,
        });
      };
      addRect(px0, ox0, pz0, pz1, "（西）");
      addRect(ox1, px1, pz0, pz1, "（東）");
      addRect(ox0, ox1, pz0, oz0, "（北）");
      addRect(ox0, ox1, oz1, pz1, "（南）");
    };

    // --- A. 1F Interior Themes ---
    if (interior === "wamodern") {
      // Remove default Western living/dining/tatami/kitchen island & pendants
      removePartIf((p) =>
        p.groupId === "f1_kitchen_island" || p.groupId === "f1_cupboard" ||
        p.groupId === "f1_dining_table" || (p.groupId && p.groupId.startsWith("f1_chair_")) ||
        p.groupId === "f1_living_sofa" || p.groupId === "f1_tv_unit" ||
        (p.groupId && p.groupId.startsWith("f1_pendant_")) ||
        p.label === "琉球畳コーナー（2帖）"
      );
      // Raised 6-tatami koagari deck (17cm step-up with dark wood trim!)
      pushPart(12, 0, { pos: [2.05 * M, 0.635, 1.25 * M], size: [3.6 * M, 0.17, 2.95 * M], tex: "wood_dark", layer: "f1_int", label: "小上がり畳 木枠台", groupId: "wm_koagari" });
      pushPart(12, 0, { pos: [2.05 * M, 0.728, 1.25 * M], size: [3.48 * M, 0.032, 2.83 * M], tex: "tatami", uvTile: 0.9, layer: "f1_int", label: "小上がり琉球畳（6帖）", groupId: "wm_koagari" });
      // Irori-style low table + charcoal hearth + iron kettle + 4 zabuton
      pushPart(12, 2, { pos: [2.05 * M, 1.04, 1.25 * M], size: [1.32, 0.06, 0.96], tex: "wood_dark", layer: "f1_int", label: "囲炉裏風ロー座卓", groupId: "wm_table" });
      pushPart(12, 2, { pos: [2.05 * M, 1.075, 1.25 * M], size: [0.44, 0.02, 0.36], color: "#26282a", spec: 0.3, layer: "f1_int", label: "炭炉プレート", groupId: "wm_table" });
      pushPart(12, 2, { shape: "sphere", pos: [2.05 * M, 1.15, 1.25 * M], size: [0.18, 0.14, 0.18], color: "#1d1f21", spec: 0.55, layer: "f1_int", label: "南部鉄瓶", groupId: "wm_table" });
      for (const [lx, lz] of [[1.52, 0.88], [2.58, 0.88], [1.52, 1.62], [2.58, 1.62]]) {
        pushPart(12, 2, { pos: [lx * M, 0.88, lz * M], size: [0.06, 0.28, 0.06], tex: "wood_dark", layer: "f1_int", label: "座卓脚", groupId: "wm_table" });
      }
      for (const [zx, zz] of [[2.05, 0.38], [2.05, 2.12], [1.05, 1.25], [3.05, 1.25]]) {
        pushPart(12, 2, { pos: [zx * M, 0.78, zz * M], size: [0.48, 0.075, 0.48], color: "#5e6f5e", styleKey: "decor", stylePart: "sofa", layer: "f1_int", label: "和モダン座布団", groupId: "wm_table" });
      }
      // Shoji vertical wooden slat partition screen
      for (let i = 0; i < 6; i++) {
        pushPart(12, 2, { pos: [-0.22 * M, 1.85, 0.25 * M + i * 0.36 * M], size: [0.055, 2.52, 0.065], tex: "wood_hinoki", layer: "f1_int", label: "和格子ルーバー", groupId: "wm_screen" });
      }
      // Tokonoma alcove shelf, bonsai & hanging scroll on East wall
      pushPart(12, 2, { pos: [3.62 * M, 0.82, 1.25 * M], size: [0.56, 0.10, 1.85], tex: "wood_dark", layer: "f1_int", label: "床の間板", groupId: "wm_tokonoma" });
      pushPart(12, 2, { pos: [3.86 * M, 1.92, 1.25 * M], size: [0.03, 1.32, 0.68], color: "#f3ead6", layer: "f1_int", label: "掛け軸", groupId: "wm_tokonoma" });
      pushPart(12, 2, { pos: [3.85 * M, 1.95, 1.25 * M], size: [0.035, 0.68, 0.42], color: "#3b4640", layer: "f1_int", label: "水墨画アート", groupId: "wm_tokonoma" });
      pushPart(12, 2, { shape: "cylinder", pos: [3.60 * M, 0.94, 0.72 * M], size: [0.24, 0.12, 0.24], color: "#35393d", layer: "f1_int", label: "盆栽鉢", groupId: "wm_tokonoma" });
      pushPart(12, 2, { shape: "sphere", pos: [3.60 * M, 1.20, 0.72 * M], size: [0.42, 0.32, 0.42], color: "#4e7c44", layer: "f1_int", label: "盆栽松", groupId: "wm_tokonoma" });
      // Compact wall-mounted Japanese timber kitchen (west of L-shape doorway!) + tea counter
      pushPart(12, 2, { pos: [-0.08 * M, 0.98, -2.55 * M], size: [1.55, 0.84, 0.56], tex: "wood_hinoki", layer: "f1_int", label: "和モダン木製キッチン", groupId: "wm_kitchen" });
      pushPart(12, 2, { pos: [-0.08 * M, 1.42, -2.55 * M], size: [1.58, 0.045, 0.58], color: "#dcd8cf", spec: 0.42, layer: "f1_int", label: "キッチン人造大理石天板", groupId: "wm_kitchen" });
      pushPart(12, 2, { pos: [-0.42 * M, 1.45, -2.55 * M], size: [0.48, 0.015, 0.38], color: "#8e969e", spec: 0.72, layer: "f1_int", label: "シンク", groupId: "wm_kitchen" });
      pushPart(12, 2, { pos: [0.28 * M, 1.45, -2.55 * M], size: [0.42, 0.016, 0.36], color: "#1d2024", spec: 0.78, layer: "f1_int", label: "IHクッキング", groupId: "wm_kitchen" });
      // Low tea counter & 2 hinoki stools
      pushPart(12, 2, { pos: [0.30 * M, 1.18, -1.15 * M], size: [1.28, 0.06, 0.52], tex: "wood_cedar", layer: "f1_int", label: "茶の間カウンター", groupId: "wm_kitchen" });
      pushPart(12, 2, { pos: [-0.22 * M, 0.86, -1.15 * M], size: [0.06, 0.62, 0.46], tex: "wood_dark", layer: "f1_int", label: "カウンター脚", groupId: "wm_kitchen" });
      pushPart(12, 2, { pos: [0.82 * M, 0.86, -1.15 * M], size: [0.06, 0.62, 0.46], tex: "wood_dark", layer: "f1_int", label: "カウンター脚", groupId: "wm_kitchen" });
      for (const sx of [0.02, 0.58]) {
        pushPart(12, 2, { shape: "cylinder", pos: [sx * M, 0.96, -0.68 * M], size: [0.32, 0.05, 0.32], tex: "wood_hinoki", layer: "f1_int", label: "丸スツール", groupId: "wm_kitchen" });
        pushPart(12, 2, { shape: "cylinder", pos: [sx * M, 0.74, -0.68 * M], size: [0.05, 0.40, 0.05], tex: "wood_dark", layer: "f1_int", label: "スツール脚", groupId: "wm_kitchen" });
      }
      // Washi paper lantern pendants
      for (const [lx, ly, lz] of [[2.05 * M, 2.38, 1.25 * M], [0.30 * M, 2.40, -1.15 * M]]) {
        pushPart(12, 2, { shape: "cylinder", pos: [lx, ly + 0.36, lz], size: [0.02, 0.52, 0.02], color: "#2d2824", layer: "f1_int", label: "提灯コード", groupId: "wm_light" });
        pushPart(12, 2, { shape: "sphere", pos: [lx, ly, lz], size: [0.44, 0.34, 0.44], color: "#fff5dc", isLight: true, emissiveDay: [0.28, 0.22, 0.08], emissiveNight: [1.0, 0.84, 0.48], layer: "f1_int", label: "和紙提灯照明", groupId: "wm_light" });
      }
    } else if (interior === "cafe_loft") {
      // Brooklyn / Cafe Loft: brick accent wall, bar counter w/ 3 iron stools, leather sofa, round coffee table, Edison rail, record shelf & monsteras!
      removePartIf((p) =>
        p.groupId === "f1_dining_table" || (p.groupId && p.groupId.startsWith("f1_chair_")) ||
        p.groupId === "f1_living_sofa" || p.groupId === "f1_tv_unit" ||
        (p.groupId && p.groupId.startsWith("f1_pendant_")) ||
        p.label === "琉球畳コーナー（2帖）"
      );
      // Exposed brick accent wall panel on East wall + menu chalkboard
      pushPart(12, 2, { pos: [3.90 * M, 1.85, 0.25 * M], size: [0.06, 2.52, 4.4 * M], tex: "siding_brick", layer: "f1_int", label: "ブルックリン煉瓦アクセント壁", groupId: "cf_wall" });
      pushPart(12, 2, { pos: [3.84 * M, 1.92, -0.35 * M], size: [0.04, 0.92, 1.35], color: "#1f2622", layer: "f1_int", label: "カフェ黒板メニュー", groupId: "cf_wall" });
      // Bar counter directly south of kitchen island + 3 iron high stools!
      pushPart(12, 2, { pos: [1.45 * M, 1.24, -0.82 * M], size: [2.25, 0.065, 0.46], tex: "wood_cedar", layer: "f1_int", label: "カフェバーカウンター", groupId: "cf_bar" });
      pushPart(12, 2, { pos: [1.45 * M, 0.89, -0.96 * M], size: [2.15, 0.66, 0.06], color: "#2a2d32", layer: "f1_int", label: "カウンター黒板腰壁", groupId: "cf_bar" });
      for (const sx of [0.68, 1.45, 2.22]) {
        pushPart(12, 2, { shape: "cylinder", pos: [sx * M, 1.00, -0.42 * M], size: [0.34, 0.055, 0.34], tex: "wood_dark", layer: "f1_int", label: "ハイスツール座面", groupId: "cf_bar" });
        pushPart(12, 2, { shape: "cylinder", pos: [sx * M, 0.77, -0.42 * M], size: [0.045, 0.44, 0.045], color: "#1e2228", layer: "f1_int", label: "アイアン脚", groupId: "cf_bar" });
        pushPart(12, 2, { shape: "cylinder", pos: [sx * M, 0.58, -0.42 * M], size: [0.30, 0.02, 0.30], color: "#1e2228", layer: "f1_int", label: "スツールベース", groupId: "cf_bar" });
      }
      // Vintage camel leather sofa + round oak coffee table + woven rug
      pushPart(12, 2, { pos: [0.95 * M, 0.57, 1.45 * M], size: [2.6, 0.02, 1.85], tex: "rug_woven", uvTile: 1.0, color: "#cbbba3", layer: "f1_int", label: "ヴィンテージラグ", groupId: "cf_lounge" });
      pushPart(12, 2, { pos: [0.55 * M, 0.78, 1.98 * M], size: [1.96, 0.34, 0.80], color: "#9c5e34", layer: "f1_int", label: "キャメル革ソファ", groupId: "cf_lounge" });
      pushPart(12, 2, { pos: [0.55 * M, 1.12, 2.30 * M], size: [1.96, 0.42, 0.18], color: "#804925", layer: "f1_int", label: "革ソファ背もたれ", groupId: "cf_lounge" });
      pushPart(12, 2, { shape: "cylinder", pos: [0.65 * M, 0.94, 1.12 * M], size: [0.84, 0.05, 0.84], tex: "wood_cedar", layer: "f1_int", label: "カフェ丸テーブル", groupId: "cf_lounge" });
      pushPart(12, 2, { shape: "cylinder", pos: [0.65 * M, 0.74, 1.12 * M], size: [0.06, 0.36, 0.06], color: "#1e2228", layer: "f1_int", label: "丸テーブル脚", groupId: "cf_lounge" });
      // Vinyl record console & vintage speakers + twin monsteras
      pushPart(12, 2, { pos: [3.48 * M, 0.96, 1.65 * M], size: [0.46, 0.80, 1.45], tex: "wood_dark", layer: "f1_int", label: "レコードラック", groupId: "cf_audio" });
      pushPart(12, 2, { pos: [3.48 * M, 1.42, 1.65 * M], size: [0.38, 0.10, 0.42], color: "#1f2226", spec: 0.6, layer: "f1_int", label: "レコードプレーヤー", groupId: "cf_audio" });
      for (const sz of [1.05, 2.25]) {
        pushPart(12, 2, { pos: [3.48 * M, 1.60, sz * M], size: [0.24, 0.36, 0.24], color: "#2b2a29", layer: "f1_int", label: "ブックシェルフスピーカー", groupId: "cf_audio" });
      }
      for (const [px, pz] of [[-0.42, 2.38], [3.35, 0.65]]) {
        pushPart(12, 2, { shape: "cylinder", pos: [px * M, 0.78, pz * M], size: [0.30, 0.44, 0.30], color: "#a85c42", layer: "f1_int", label: "テラコッタ鉢", groupId: "cf_audio" });
        pushPart(12, 2, { shape: "sphere", pos: [px * M, 1.38, pz * M], size: [0.64, 0.56, 0.64], color: "#3d7a46", layer: "f1_int", label: "大型モンステラ", groupId: "cf_audio" });
      }
      // Black duct rail + 3 glowing Edison bulbs!
      pushPart(12, 2, { pos: [1.45 * M, 2.74, -0.82 * M], size: [2.4, 0.05, 0.08], color: "#1e2228", layer: "f1_int", label: "ダクトレール", groupId: "cf_lights" });
      for (const lx of [0.65, 1.45, 2.25]) {
        pushPart(12, 2, { shape: "cylinder", pos: [lx * M, 2.52, -0.82 * M], size: [0.02, 0.40, 0.02], color: "#1e2228", layer: "f1_int", label: "ペンダントコード", groupId: "cf_lights" });
        pushPart(12, 2, { shape: "sphere", pos: [lx * M, 2.28, -0.82 * M], size: [0.16, 0.22, 0.16], color: "#ffdfa0", isLight: true, emissiveDay: [0.35, 0.26, 0.10], emissiveNight: [1.0, 0.78, 0.36], layer: "f1_int", label: "エジソン電球", groupId: "cf_lights" });
      }
    } else if (interior === "theater_luxe") {
      // Hotel-Luxe Home Theater: 100" projector screen, tower speakers, ceiling projector, plush lounge sofa, marble table & LED cove!
      removePartIf((p) =>
        p.groupId === "f1_dining_table" || (p.groupId && p.groupId.startsWith("f1_chair_")) ||
        p.groupId === "f1_living_sofa" || p.groupId === "f1_tv_unit" ||
        (p.groupId && p.groupId.startsWith("f1_pendant_")) ||
        p.label === "琉球畳コーナー（2帖）"
      );
      // Matte dark acoustic feature wall + 100" projection screen on East wall!
      pushPart(12, 2, { pos: [3.89 * M, 1.85, 1.05 * M], size: [0.06, 2.52, 3.3 * M], color: "#1c2026", layer: "f1_int", label: "シアター音響ウォール", groupId: "th_screen" });
      pushPart(12, 2, { pos: [3.83 * M, 1.78, 1.05 * M], size: [0.04, 1.48, 2.48], color: "#0b0d10", layer: "f1_int", label: "100型スクリーン枠", groupId: "th_screen" });
      pushPart(12, 2, { pos: [3.80 * M, 1.78, 1.05 * M], size: [0.02, 1.36, 2.34], tex: "tv_screen", uvTile: 1.0, worldUV: false, spec: 0.45, layer: "f1_int", label: "100インチ映像面", groupId: "th_screen" });
      // Twin tallboy speakers + subwoofer + low media console
      for (const sz of [-0.35, 2.45]) {
        pushPart(12, 2, { pos: [3.62 * M, 1.15, sz * M], size: [0.28, 1.20, 0.26], color: "#1d2024", spec: 0.5, layer: "f1_int", label: "トールボーイスピーカー", groupId: "th_screen" });
      }
      pushPart(12, 2, { pos: [3.55 * M, 0.78, 1.05 * M], size: [0.44, 0.42, 1.95], color: "#252930", spec: 0.4, layer: "f1_int", label: "AVローボード", groupId: "th_screen" });
      // Ceiling-mounted 4K laser projector
      pushPart(12, 2, { shape: "cylinder", pos: [0.65 * M, 2.98, 1.05 * M], size: [0.05, 0.24, 0.05], color: "#2d3035", layer: "f1_int", label: "天吊り金具", groupId: "th_proj" });
      pushPart(12, 2, { pos: [0.65 * M, 2.82, 1.05 * M], size: [0.38, 0.14, 0.34], color: "#20242b", spec: 0.65, layer: "f1_int", label: "4Kプロジェクター", groupId: "th_proj" });
      // Wide luxury lounge sofa facing East screen + marble coffee table + shaggy rug
      pushPart(12, 2, { pos: [1.55 * M, 0.57, 1.05 * M], size: [2.75, 0.025, 2.6], color: "#2f3540", layer: "f1_int", label: "ホテルラグ", groupId: "th_sofa" });
      pushPart(12, 2, { pos: [0.68 * M, 0.80, 1.05 * M], size: [0.95, 0.38, 2.45], color: "#344152", styleKey: "decor", stylePart: "sofa", layer: "f1_int", label: "シアターワイドソファ", groupId: "th_sofa" });
      pushPart(12, 2, { pos: [0.24 * M, 1.12, 1.05 * M], size: [0.20, 0.42, 2.45], color: "#283342", styleKey: "decor", stylePart: "sofaBack", layer: "f1_int", label: "ラウンジ背もたれ", groupId: "th_sofa" });
      pushPart(12, 2, { pos: [1.75 * M, 0.86, 1.05 * M], size: [0.78, 0.06, 1.26], color: "#eceef0", spec: 0.72, layer: "f1_int", label: "大理石ローテーブル", groupId: "th_sofa" });
      pushPart(12, 2, { pos: [1.75 * M, 0.70, 1.05 * M], size: [0.58, 0.28, 1.06], color: "#1e2228", layer: "f1_int", label: "テーブル黒基台", groupId: "th_sofa" });
      // Warm hotel indirect LED cove light bars!
      for (const lz of [-0.45, 2.55]) {
        pushPart(12, 2, { pos: [2.1 * M, 2.94, lz * M], size: [3.2 * M, 0.06, 0.08], color: "#ffe7aa", isLight: true, emissiveDay: [0.26, 0.20, 0.07], emissiveNight: [1.0, 0.78, 0.38], layer: "f1_int", label: "間接LEDコーブ灯", groupId: "th_lights" });
      }
    }

    // --- B. 2F Atrium Void (吹き抜け) — cut slab & subfloor + add safety balustrade & chandelier! ---
    if (isAtrium) {
      const vx0 = 0.35 * M, vx1 = 3.92 * M, vz0 = 0.05 * M, vz1 = 2.92 * M;
      const toSplit = bp.parts.filter((p) =>
        p.label === "2F 主寝室・書斎フローリング" ||
        (p.label && p.label.startsWith("2F 構造用合板（剛床）") && p.pos[0] + p.size[0] * 0.5 > vx0 && p.pos[2] + p.size[2] * 0.5 > vz0)
      );
      if (toSplit.length > 0) {
        const splitIds = new Set(toSplit.map((p) => p.id));
        removePartIf((p) => splitIds.has(p.id) || (p.label === "2F 床梁・胴差" && Math.abs(p.pos[2] - M) < 0.1 && p.size[0] > 4));
        for (const p of toSplit) pushFloorWithHole(p, vx0, vx1, vz0, vz1, p.label);
      }
      // Remove default ceiling light directly inside void & trim ceiling wires/circuits/cables/ducts crossing the open atrium
      removePartIf((p) =>
        p.groupId === "f2_ceil_light_0" ||
        ((p.stageIndex === 11 && p.subIdx === 0) &&
          p.pos[1] > 2.6 && p.pos[1] < 3.4 &&
          p.pos[0] + p.size[0] * 0.5 > vx0 && p.pos[2] + p.size[2] * 0.5 > vz0)
      );
      // Sleek wood & black iron balustrade framing the open atrium!
      pushPart(12, 0, { pos: [vx0, 3.40 + 1.02, (vz0 + vz1) * 0.5], size: [0.07, 0.06, vz1 - vz0], tex: "wood_cedar", layer: "f2_int", label: "吹抜手すり（西・笠木）", groupId: "atrium_rail" });
      pushPart(12, 0, { pos: [(vx0 + vx1) * 0.5, 3.40 + 1.02, vz0], size: [vx1 - vx0, 0.06, 0.07], tex: "wood_cedar", layer: "f2_int", label: "吹抜手すり（北・笠木）", groupId: "atrium_rail" });
      for (let z = vz0 + 0.18; z <= vz1 - 0.12; z += 0.38) {
        pushPart(12, 0, { pos: [vx0, 3.40 + 0.51, z], size: [0.03, 1.00, 0.03], color: "#23272c", layer: "f2_int", label: "吹抜アイアン手すり子", groupId: "atrium_rail" });
      }
      for (let x = vx0 + 0.18; x <= vx1 - 0.12; x += 0.38) {
        pushPart(12, 0, { pos: [x, 3.40 + 0.51, vz0], size: [0.03, 1.00, 0.03], color: "#23272c", layer: "f2_int", label: "吹抜アイアン手すり子", groupId: "atrium_rail" });
      }
      // Dramatic hanging chandelier + 4-blade ceiling fan suspended inside the tall atrium!
      const fx = 2.05 * M, fz = 1.45 * M, fy = 5.15;
      pushPart(12, 3, { shape: "cylinder", pos: [fx, fy + 0.45, fz], size: [0.03, 0.85, 0.03], color: "#1d2024", layer: "f2_int", label: "吹抜ロングロッド", groupId: "atrium_fan" });
      pushPart(12, 3, { shape: "sphere", pos: [fx, fy, fz], size: [0.34, 0.24, 0.34], color: "#fff3cc", isLight: true, emissiveDay: [0.28, 0.22, 0.08], emissiveNight: [1.0, 0.84, 0.48], layer: "f2_int", label: "吹抜シャンデリア灯", groupId: "atrium_fan" });
      for (const a of [0, Math.PI * 0.5]) {
        pushPart(12, 3, { pos: [fx, fy + 0.14, fz], size: [1.45, 0.03, 0.16], rot: [0, a, 0], tex: "wood_dark", layer: "f2_int", label: "シーリングファン羽根", groupId: "atrium_fan" });
      }
      bp.hasAtrium = true;
    }

    // --- C. 2F Interior Room Themes (respects isAtrium so ZERO furniture ever floats over the void!) ---
    if (floors >= 2 && (room2f !== "family" || isAtrium)) {
      // Remove default master bed & study desk (and kids room if we need to reassign west room under atrium!)
      removePartIf((p) =>
        p.groupId === "f2_master_bed" || p.groupId === "f2_study_desk" ||
        (isAtrium && p.groupId === "f2_kids_room")
      );
      if (room2f === "family" && isAtrium) {
        // Relocate master bed cleanly into the full West room when SE is an atrium void!
        pushPart(12, 3, { pos: [-3.0 * M, 3.60, 0.8 * M], size: [1.56, 0.26, 2.02], tex: "wood_dark", layer: "f2_int", label: "主寝室 ベッド枠", groupId: "f2_atrium_bed" });
        pushPart(12, 3, { pos: [-3.0 * M, 3.84, 0.82 * M], size: [1.46, 0.20, 1.90], color: "#f3efe6", layer: "f2_int", label: "マットレス", groupId: "f2_atrium_bed" });
        pushPart(12, 3, { pos: [-3.0 * M, 3.96, 1.15 * M], size: [1.48, 0.12, 1.18], color: "#68889a", styleKey: "decor", stylePart: "quilt", layer: "f2_int", label: "掛け布団", groupId: "f2_atrium_bed" });
        pushPart(12, 3, { pos: [1.85 * M, 4.14, -2.2 * M], size: [1.55, 0.055, 0.68], tex: "wood_cedar", layer: "f2_int", label: "書斎カウンターデスク", groupId: "f2_atrium_bed" });
        pushPart(12, 3, { pos: [1.85 * M, 3.80, -1.58 * M], size: [0.46, 0.08, 0.46], color: "#4d5966", layer: "f2_int", label: "書斎チェア", groupId: "f2_atrium_bed" });
      } else if (room2f === "suite") {
        // Hotel Suite: Canopy King Bed + Ottoman + Dresser + Wine/Bar Lounge in NE study!
        const bx = isAtrium ? -3.0 * M : 1.85 * M;
        const bz = isAtrium ? 0.85 * M : 1.35 * M;
        const bw = isAtrium ? 1.56 : 2.04;
        pushPart(12, 3, { pos: [bx, 3.60, bz], size: [bw, 0.28, 2.12], tex: "wood_dark", layer: "f2_int", label: "キングベッドフレーム", groupId: "f2_suite" });
        pushPart(12, 3, { pos: [bx, 3.86, bz], size: [bw - 0.10, 0.22, 2.00], color: "#f6f3ed", layer: "f2_int", label: "高級マットレス", groupId: "f2_suite" });
        pushPart(12, 3, { pos: [bx, 3.99, bz + 0.32], size: [bw - 0.06, 0.14, 1.24], color: "#4a5360", styleKey: "decor", stylePart: "quilt", layer: "f2_int", label: "ホテル羽毛布団", groupId: "f2_suite" });
        // 4 Canopy posts + top rails!
        for (const ox of [-bw * 0.48, bw * 0.48]) {
          for (const oz of [-1.02, 1.02]) {
            pushPart(12, 3, { pos: [bx + ox, 4.54, bz + oz], size: [0.065, 2.05, 0.065], tex: "wood_dark", layer: "f2_int", label: "天蓋ベッド柱", groupId: "f2_suite" });
          }
          pushPart(12, 3, { pos: [bx + ox, 5.56, bz], size: [0.065, 0.065, 2.12], tex: "wood_dark", layer: "f2_int", label: "天蓋横枠", groupId: "f2_suite" });
        }
        // Foot ottoman & wine lounge in NE study zone
        pushPart(12, 3, { pos: [bx, 3.62, bz + 1.24], size: [bw * 0.72, 0.36, 0.36], color: "#78695a", layer: "f2_int", label: "フットオットマン", groupId: "f2_suite" });
        pushPart(12, 3, { shape: "cylinder", pos: [1.65 * M, 4.08, -2.0 * M], size: [0.76, 0.05, 0.76], color: "#eceef0", spec: 0.65, layer: "f2_int", label: "ラウンジ大理石丸テーブル", groupId: "f2_suite_bar" });
        pushPart(12, 3, { shape: "cylinder", pos: [1.65 * M, 3.74, -2.0 * M], size: [0.06, 0.66, 0.06], color: "#c29c5e", spec: 0.75, layer: "f2_int", label: "真鍮テーブル脚", groupId: "f2_suite_bar" });
        pushPart(12, 3, { pos: [3.22 * M, 4.30, -2.0 * M], size: [0.36, 1.78, 1.15], tex: "wood_dark", layer: "f2_int", label: "ワインキャビネット", groupId: "f2_suite_bar" });
      } else if (room2f === "gym_hobby") {
        // Home Gym + Soundproof Music Studio!
        const gx = isAtrium ? -3.0 * M : 1.95 * M;
        const gz = isAtrium ? 0.55 * M : 1.15 * M;
        // Black rubber gym flooring mat + treadmill + bench press + mirror + dumbbells
        pushPart(12, 3, { pos: [gx, 3.415, gz], size: [isAtrium ? 1.55 : 2.95, 0.025, 2.35], color: "#22262a", layer: "f2_int", label: "ジム防振ラバーマット", groupId: "f2_gym" });
        // Treadmill
        pushPart(12, 3, { pos: [gx - 0.15, 3.50, gz - 0.35], size: [0.76, 0.14, 1.52], color: "#2c3138", layer: "f2_int", label: "トレッドミル走行台", groupId: "f2_gym" });
        pushPart(12, 3, { pos: [gx - 0.15, 4.10, gz - 0.98], size: [0.68, 1.15, 0.14], color: "#1d2024", layer: "f2_int", label: "トレッドミル操作盤", groupId: "f2_gym" });
        // Weight bench (with twin steel support legs!) & barbell rack + plates!
        const bnx = gx + (isAtrium ? 0.0 : 0.92);
        pushPart(12, 3, { pos: [bnx, 3.74, gz + 0.52], size: [0.38, 0.10, 1.08], color: "#3d444c", layer: "f2_int", label: "トレーニングベンチ", groupId: "f2_gym" });
        pushPart(12, 3, { pos: [bnx, 3.56, gz + 0.12], size: [0.28, 0.28, 0.08], color: "#1d2024", layer: "f2_int", label: "ベンチ脚（前）", groupId: "f2_gym" });
        pushPart(12, 3, { pos: [bnx, 3.56, gz + 0.92], size: [0.28, 0.28, 0.08], color: "#1d2024", layer: "f2_int", label: "ベンチ脚（後）", groupId: "f2_gym" });
        for (const ox of [-0.28, 0.28]) {
          pushPart(12, 3, { pos: [bnx + ox, 3.88, gz + 0.92], size: [0.05, 0.92, 0.06], color: "#23272c", layer: "f2_int", label: "バーベルラック柱", groupId: "f2_gym" });
        }
        pushPart(12, 3, { shape: "cylinder", pos: [bnx, 4.10, gz + 0.92], rot: [0, 0, Math.PI * 0.5], size: [0.04, 1.08, 0.04], color: "#adb5bd", spec: 0.8, layer: "f2_int", label: "バーベルシャフト", groupId: "f2_gym" });
        for (const ox of [-0.46, 0.46]) {
          pushPart(12, 3, { shape: "cylinder", pos: [bnx + ox, 4.10, gz + 0.92], rot: [0, 0, Math.PI * 0.5], size: [0.28, 0.055, 0.28], color: "#1c1f24", layer: "f2_int", label: "バーベルプレート", groupId: "f2_gym" });
        }
        pushPart(12, 3, { shape: "sphere", pos: [gx + (isAtrium ? 0.42 : -0.92), 3.72, gz + 0.65], size: [0.56, 0.56, 0.56], color: "#4e8da8", layer: "f2_int", label: "バランスボール", groupId: "f2_gym" });
        // NE Music Studio: Acoustic foam panel + Upright Piano + white keys + bench + guitar amp!
        pushPart(12, 3, { pos: [1.65 * M, 4.62, -2.92 * M], size: [2.6, 1.65, 0.06], color: "#32373e", layer: "f2_int", label: "防音吸音パネル", groupId: "f2_music" });
        pushPart(12, 3, { pos: [1.65 * M, 4.02, -2.35 * M], size: [1.46, 1.22, 0.54], color: "#1c1e22", spec: 0.72, layer: "f2_int", label: "アップライトピアノ", groupId: "f2_music" });
        pushPart(12, 3, { pos: [1.65 * M, 4.10, -2.02 * M], size: [1.34, 0.08, 0.24], color: "#f6f7f8", spec: 0.5, layer: "f2_int", label: "ピアノ鍵盤", groupId: "f2_music" });
        pushPart(12, 3, { pos: [1.65 * M, 3.82, -1.62 * M], size: [0.76, 0.08, 0.36], color: "#1c1e22", layer: "f2_int", label: "ピアノ椅子", groupId: "f2_music" });
        pushPart(12, 3, { pos: [3.10 * M, 3.78, -2.15 * M], size: [0.46, 0.58, 0.32], color: "#2b2926", layer: "f2_int", label: "ギターアンプ", groupId: "f2_music" });
      } else if (room2f === "atelier") {
        // Atelier & Home Library Lounge: 3-bay tall bookshelf wall, wooden easel w/ canvas & round reading table!
        for (const bz of [-2.45, -1.55]) {
          pushPart(12, 3, { pos: [3.55 * M, 4.46, bz * M], size: [0.36, 2.12, 0.85], tex: "wood_dark", layer: "f2_int", label: "壁面トール本棚", groupId: "f2_lib" });
          pushPart(12, 3, { pos: [3.35 * M, 4.46, bz * M], size: [0.03, 1.98, 0.76], tex: "bookshelf_spines", uvTile: 1.15, worldUV: false, layer: "f2_int", label: "蔵書コレクション", groupId: "f2_lib" });
        }
        pushPart(12, 3, { pos: [1.35 * M, 4.46, -2.65 * M], size: [2.15, 2.12, 0.34], tex: "wood_dark", layer: "f2_int", label: "図書館書架", groupId: "f2_lib" });
        pushPart(12, 3, { pos: [1.35 * M, 4.46, -2.47 * M], size: [2.02, 1.98, 0.03], tex: "bookshelf_spines", uvTile: 1.25, worldUV: false, layer: "f2_int", label: "蔵書背表紙", groupId: "f2_lib" });
        // Easel + colorful painting canvas + reading round table
        const ax = isAtrium ? -3.0 * M : 1.75 * M;
        const az = isAtrium ? 0.65 * M : 1.25 * M;
        pushPart(12, 3, { pos: [ax, 4.18, az - 0.35], size: [0.08, 1.56, 0.08], rot: [0.16, 0, 0], tex: "wood_cedar", layer: "f2_int", label: "木製イーゼル支柱", groupId: "f2_art" });
        pushPart(12, 3, { pos: [ax, 4.42, az - 0.25], size: [0.88, 0.68, 0.05], tex: "tv_screen", uvTile: 0.9, worldUV: false, layer: "f2_int", label: "アトリエ制作キャンバス", groupId: "f2_art" });
        pushPart(12, 3, { shape: "cylinder", pos: [ax, 4.02, az + 0.72], size: [0.84, 0.05, 0.84], tex: "wood_oak", layer: "f2_int", label: "読書ラウンドテーブル", groupId: "f2_art" });
        pushPart(12, 3, { shape: "cylinder", pos: [ax, 3.71, az + 0.72], size: [0.06, 0.60, 0.06], tex: "wood_dark", layer: "f2_int", label: "ラウンドテーブル脚", groupId: "f2_art" });
      }
    }

    // --- D. Differentiate 3F Sky Lounge if 3-story ---
    if (floors === 3) {
      const y3Fin = 6.10;
      if (room2f === "gym_hobby") {
        pushPart(12, 3, { pos: [1.5 * M, y3Fin + 0.02, 0.6 * M], size: [1.85, 0.025, 0.85], color: "#5e9e8e", layer: "f3_int", label: "3F スカイヨガマット", groupId: "f3_extra" });
        pushPart(12, 3, { shape: "sphere", pos: [2.6 * M, y3Fin + 0.30, 0.6 * M], size: [0.58, 0.58, 0.58], color: "#8ba6d6", layer: "f3_int", label: "3F フィットネスボール", groupId: "f3_extra" });
      } else if (room2f === "suite") {
        pushPart(12, 3, { pos: [1.5 * M, y3Fin + 0.45, 0.8 * M], size: [1.45, 0.06, 0.62], color: "#eceef0", spec: 0.72, layer: "f3_int", label: "3F スカイバーカウンター", groupId: "f3_extra" });
      } else if (room2f === "atelier") {
        pushPart(12, 3, { pos: [3.2 * M, y3Fin + 1.0, -0.2 * M], size: [0.36, 1.9, 1.6], tex: "wood_dark", layer: "f3_int", label: "3F 展望ミニ書庫", groupId: "f3_extra" });
        pushPart(12, 3, { pos: [3.0 * M, y3Fin + 1.0, -0.2 * M], size: [0.03, 1.76, 1.48], tex: "bookshelf_spines", worldUV: false, layer: "f3_int", label: "3F 文庫本棚", groupId: "f3_extra" });
      }
    }

    // Recompute exact floor area (m²), footprint area, building coverage & FAR against 120m² lot!
    const baseModules = 8 * 6 + ((plan.shape === "l_shape" || plan.shape === "l_west") ? 3 * 2 : 0);
    const footprintM2 = Math.round(baseModules * M * M * 10) / 10;
    const lotM2 = 120.0;
    bp.plan = plan;
    bp.roofBaseY = roofBaseY;
    bp.annexBox = annexBox;
    bp.footprintM2 = footprintM2;
    bp.lotM2 = lotM2;
    bp.coveragePct = Math.round((footprintM2 / lotM2) * 1000) / 10;
    bp.farPct = Math.round(((footprintM2 * floors) / lotM2) * 1000) / 10;
    bp.floorAreaM2 = Math.round(baseModules * floors * M * M * 10) / 10;
    bp.tsubo = Math.round((bp.floorAreaM2 / 3.30578) * 10) / 10;
    bp.partMap = Object.fromEntries(bp.parts.map((p) => [p.id, p]));
    return bp;
  }

  // Base 16-field SNS code (564,350,976) stays 100% BACKWARD-COMPATIBLE with existing TKM-XXXXXX town plots!
  // New interior suffix (-XX, 0..31 in base36) multiplies unique homes to 18,059,231,232 (180億通り超)!
  const CODE_FIELDS = [
    { src: "plan", key: "shape", vals: ["rect", "l_shape", "l_west"] },
    { src: "plan", key: "floors", vals: [1, 2, 3] },
    { src: "plan", key: "roofType", vals: ["gable", "shed", "flat"] },
    { src: "plan", key: "carport", vals: ["none", "single", "wide"] },
    { src: "plan", key: "garden", vals: ["lawn", "deck", "zen", "terrace"] },
    { src: "plan", key: "floorHeat", vals: ["none", "electric", "hotwater"] },
    { src: "plan", key: "vent", vals: ["type3", "type1"] },
    { src: "plan", key: "seismic", vals: ["grade3", "damper"] },
    { src: "style", key: "siding", vals: ["siding_shikkui", "siding_yakisugi", "siding_wood", "siding_greige", "siding_galva_navy", "siding_brick", "siding_sand"] },
    { src: "style", key: "roof", vals: ["roof_kawara", "roof_galva", "roof_solar", "roof_terracotta", "roof_slate", "roof_moss"] },
    { src: "style", key: "sash", vals: ["sash_dark", "sash_wood", "sash_white", "sash_gray"] },
    { src: "style", key: "insul", vals: ["insul_gw", "insul_urethane", "insul_neoma"] },
    { src: "style", key: "wall", vals: ["wall_white", "wall_greige", "wall_sage", "wall_wabi"] },
    { src: "style", key: "floor", vals: ["floor_oak", "floor_walnut", "floor_maple", "floor_hinoki", "floor_herringbone", "floor_mortar"] },
    { src: "style", key: "decor", vals: ["decor_nordic", "decor_japandi", "decor_modern", "decor_terra"] },
    { src: "style", key: "tree", vals: ["tree_maple", "tree_green", "tree_sakura"] },
  ];
  const TOTAL_PLAN_COMBOS = CODE_FIELDS.reduce((acc, f) => acc * f.vals.length, 1) * INT_STYLES.length * ROOM2F_STYLES.length * VOID_STYLES.length;

  function encodePlanCode(plan, styles) {
    let n = 0;
    for (const f of CODE_FIELDS) {
      const obj = f.src === "plan" ? (plan || {}) : (styles || {});
      const idx = Math.max(0, f.vals.indexOf(obj[f.key]));
      n = n * f.vals.length + idx;
    }
    const base = "TKM-" + n.toString(36).toUpperCase().padStart(6, "0");
    const iIdx = Math.max(0, INT_STYLES.indexOf((plan && plan.interior) || "ldk_island"));
    const rIdx = Math.max(0, ROOM2F_STYLES.indexOf((plan && plan.room2f) || "family"));
    const vIdx = Math.max(0, VOID_STYLES.indexOf((plan && plan.voidStyle) || "standard"));
    const ext = iIdx * (ROOM2F_STYLES.length * VOID_STYLES.length) + rIdx * VOID_STYLES.length + vIdx;
    return base + "-" + ext.toString(36).toUpperCase().padStart(2, "0");
  }

  function decodePlanCode(raw) {
    if (!raw || typeof raw !== "string") return null;
    const norm = raw.trim().toUpperCase().replace(/^#?TKM-?/, "");
    const parts = norm.split("-");
    const cleaned = parts[0];
    if (!/^[0-9A-Z]{1,8}$/.test(cleaned)) return null;
    let n = parseInt(cleaned, 36);
    const baseTotal = CODE_FIELDS.reduce((acc, f) => acc * f.vals.length, 1);
    if (!Number.isFinite(n) || n < 0 || n >= baseTotal) return null;
    const plan = { ...DEFAULT_PLAN };
    const styles = {};
    for (let i = CODE_FIELDS.length - 1; i >= 0; i--) {
      const f = CODE_FIELDS[i];
      const base = f.vals.length;
      const idx = n % base;
      n = Math.floor(n / base);
      if (f.src === "plan") plan[f.key] = f.vals[idx];
      else styles[f.key] = f.vals[idx];
    }
    if (parts[1] && /^[0-9A-Z]{1,2}$/.test(parts[1])) {
      const ext = parseInt(parts[1], 36);
      const maxExt = INT_STYLES.length * ROOM2F_STYLES.length * VOID_STYLES.length;
      if (Number.isFinite(ext) && ext >= 0 && ext < maxExt) {
        plan.voidStyle = VOID_STYLES[ext % VOID_STYLES.length];
        plan.room2f = ROOM2F_STYLES[Math.floor(ext / VOID_STYLES.length) % ROOM2F_STYLES.length];
        plan.interior = INT_STYLES[Math.floor(ext / (ROOM2F_STYLES.length * VOID_STYLES.length)) % INT_STYLES.length];
      }
    } else {
      // Legacy 6-char code -> auto-assign distinct interior theme & atrium deterministically!
      Object.assign(plan, deriveInteriorDefaults(plan, styles));
    }
    return { plan, styles };
  }

  function randomPlanAndStyles() {
    const plan = { ...DEFAULT_PLAN };
    const styles = {};
    for (const f of CODE_FIELDS) {
      const pick = f.vals[Math.floor(Math.random() * f.vals.length)];
      if (f.src === "plan") plan[f.key] = pick;
      else styles[f.key] = pick;
    }
    plan.interior = INT_STYLES[Math.floor(Math.random() * INT_STYLES.length)];
    plan.room2f = ROOM2F_STYLES[Math.floor(Math.random() * ROOM2F_STYLES.length)];
    plan.voidStyle = plan.floors >= 2 ? VOID_STYLES[Math.floor(Math.random() * VOID_STYLES.length)] : "standard";
    return { plan, styles };
  }

  window.applyPlanExtras = applyPlanExtras;
  window.PLAN_META = {
    CODE_FIELDS, INT_STYLES, ROOM2F_STYLES, VOID_STYLES,
    TOTAL_PLAN_COMBOS, encodePlanCode, decodePlanCode, randomPlanAndStyles, deriveInteriorDefaults,
  };
})();
