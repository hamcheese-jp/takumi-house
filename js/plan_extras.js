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
  };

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

  // Full reversible SNS Plan Code covering 564,350,976 real house combinations!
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
  const TOTAL_PLAN_COMBOS = CODE_FIELDS.reduce((acc, f) => acc * f.vals.length, 1);

  function encodePlanCode(plan, styles) {
    let n = 0;
    for (const f of CODE_FIELDS) {
      const obj = f.src === "plan" ? (plan || {}) : (styles || {});
      const idx = Math.max(0, f.vals.indexOf(obj[f.key]));
      n = n * f.vals.length + idx;
    }
    return "TKM-" + n.toString(36).toUpperCase().padStart(6, "0");
  }

  function decodePlanCode(raw) {
    if (!raw || typeof raw !== "string") return null;
    const cleaned = raw.trim().toUpperCase().replace(/^#?TKM-?/, "");
    if (!/^[0-9A-Z]{1,8}$/.test(cleaned)) return null;
    let n = parseInt(cleaned, 36);
    if (!Number.isFinite(n) || n < 0 || n >= TOTAL_PLAN_COMBOS) return null;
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
    return { plan, styles };
  }

  window.applyPlanExtras = applyPlanExtras;
  window.PLAN_META = { CODE_FIELDS, TOTAL_PLAN_COMBOS, encodePlanCode, decodePlanCode, randomPlanAndStyles };
})();
