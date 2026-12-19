// Complete architectural blueprint data & 14-stage construction generator
// Japanese standard module M = 0.91m (910mm 半間), House grid 8M x 6M = 7.28m x 5.46m
(function () {
  const M = 0.91;
  const HW = 4 * M; // 3.64m
  const HD = 3 * M; // 2.73m
  const STEM_W = 0.16;
  const SLAB_HW = HW + STEM_W * 0.5;
  const SLAB_HD = HD + STEM_W * 0.5;

  // Vertical reference elevations (GL = 0.0)
  const Y_DIG = -0.58;
  const Y_GRAVEL_TOP = -0.43;
  const Y_VAPOR = -0.422;
  const Y_SUTE_TOP = -0.39;
  const Y_SLAB_TOP = -0.19;
  const Y_STEM_TOP = 0.38;
  const Y_GASKET_TOP = 0.405;
  const Y_SILL_TOP = 0.51;
  const Y_1F_SUB = 0.534;
  const Y_1F_FIN = 0.55;
  const Y_1F_TOP = 3.16;
  const Y_2F_BEAM_TOP = 3.36;
  const Y_2F_SUB = 3.384;
  const Y_2F_FIN = 3.40;
  const Y_2F_TOP = 5.88;
  const Y_EAVE_TOP = 6.06;

  // Roof slope 4.2寸勾配 (rise/run = 0.42)
  const ROOF_SLOPE = 0.42;
  const ROOF_ANGLE = Math.atan(ROOF_SLOPE);
  const EAVE_X = 0.50;
  const EAVE_Z = 0.62;
  const RIDGE_Y = Y_EAVE_TOP + HD * ROOF_SLOPE; // ~7.207m

  // Real-world architectural material options with live physical performance values
  const STYLE_OPTIONS = {
    roof: {
      label: "屋根材",
      stageMin: 10,
      default: "roof_kawara",
      items: [
        { id: "roof_kawara", name: "和瓦", color: "#505760", tex: "roof_kawara", tint: "#ffffff", spec: 0.14, weight: 1.0, solarKw: 0, specDesc: "三州いぶし銀粘土瓦・耐久50年以上" },
        { id: "roof_galva", name: "ガルバ黒", color: "#343940", tex: "roof_galva", tint: "#ffffff", spec: 0.28, weight: 0.22, solarKw: 0, specDesc: "SGLガルバリウム鋼板・超軽量耐震" },
        { id: "roof_solar", name: "太陽光付", color: "#1d3257", tex: "roof_galva", tint: "#ffffff", spec: 0.34, weight: 0.35, solarKw: 5.4, hasSolar: true, specDesc: "ガルバ＋単結晶PV 5.4kW (ZEH)" },
        { id: "roof_terracotta", name: "洋瓦赤", color: "#c26c48", tex: "roof_terracotta", tint: "#ffffff", spec: 0.12, weight: 0.92, solarKw: 0, specDesc: "素焼きS形洋瓦・断熱遮音性◎" },
        { id: "roof_slate", name: "スレート", color: "#4e535a", tex: "roof_slate", tint: "#ffffff", spec: 0.12, weight: 0.45, solarKw: 0, specDesc: "コロニアルクァッド・軽量標準" },
        { id: "roof_moss", name: "モス緑", color: "#425c4d", tex: "roof_moss", tint: "#ffffff", spec: 0.24, weight: 0.22, solarKw: 0, specDesc: "フッ素塗装ガルバ鋼板・緑景調和" },
      ],
    },
    siding: {
      label: "外壁仕上げ",
      stageMin: 10,
      default: "siding_shikkui",
      items: [
        { id: "siding_shikkui", name: "白漆喰", color: "#f0ece3", tex: "siding_shikkui", tint: "#ffffff", spec: 0.04, specDesc: "自然素材しっくい・調湿防カビ" },
        { id: "siding_yakisugi", name: "焼杉黒", color: "#323131", tex: "siding_yakisugi", tint: "#ffffff", spec: 0.08, specDesc: "国産炭化杉縦張り・高耐候" },
        { id: "siding_wood", name: "木板張", color: "#bc824e", tex: "siding_wood", tint: "#ffffff", spec: 0.06, specDesc: "ウェスタンレッドシダー羽目板" },
        { id: "siding_greige", name: "グレージュ", color: "#bab3a7", tex: "siding_greige", tint: "#ffffff", spec: 0.06, specDesc: "窯業系サイディング 16mm" },
        { id: "siding_galva_navy", name: "ガルバ紺", color: "#283a50", tex: "siding_galva_navy", tint: "#ffffff", spec: 0.26, specDesc: "角波ガルバリウム鋼板・防水性◎" },
        { id: "siding_brick", name: "レンガ調", color: "#aa5e46", tex: "siding_brick", tint: "#ffffff", spec: 0.05, specDesc: "磁器質タイル・ノーメンテ高耐久" },
        { id: "siding_sand", name: "砂壁調", color: "#dfd2bc", tex: "siding_sand", tint: "#ffffff", spec: 0.04, specDesc: "そとん壁/ジョリパット左官仕上げ" },
      ],
    },
    sash: {
      label: "サッシ枠",
      stageMin: 9,
      default: "sash_dark",
      items: [
        { id: "sash_dark", name: "ブラック", color: "#2d3035", uw: 1.35, specDesc: "アルミ樹脂複合 Low-Eペア (Uw 1.35)" },
        { id: "sash_wood", name: "木目調", color: "#9e6d42", uw: 1.25, specDesc: "高断熱木調樹脂枠 (Uw 1.25)" },
        { id: "sash_white", name: "樹脂白", color: "#e8e8e5", uw: 0.92, specDesc: "トリプルガラス樹脂窓 (Uw 0.92)" },
        { id: "sash_gray", name: "シルバー", color: "#9aa2ab", uw: 1.48, specDesc: "シャイングレー複合サッシ (Uw 1.48)" },
      ],
    },
    insul: {
      label: "断熱仕様",
      stageMin: 11,
      default: "insul_gw",
      items: [
        { id: "insul_gw", name: "グラスウール", color: "#e8a2aa", tex: "insulation_wall", lambda: 0.038, uaBase: 0.54, specDesc: "高性能GW 16K 厚105mm (λ=0.038)" },
        { id: "insul_urethane", name: "吹付ウレタン", color: "#f2e2b6", tex: "insulation_urethane", lambda: 0.034, uaBase: 0.45, specDesc: "現場発泡硬質ウレタン (λ=0.034・高気密)" },
        { id: "insul_neoma", name: "ネオマ樹脂", color: "#a3dcd4", tex: "insulation_neoma", lambda: 0.020, uaBase: 0.34, specDesc: "フェノールフォーム最高級 (λ=0.020・等級7)" },
      ],
    },
    wall: {
      label: "内装クロス",
      stageMin: 11,
      default: "wall_white",
      items: [
        { id: "wall_white", name: "漆喰白", color: "#ece3cf", tex: "drywall", specDesc: "調湿エコカラット/漆喰調クロス" },
        { id: "wall_greige", name: "グレージュ", color: "#dcd5c9", tex: "wall_greige", specDesc: "マット左官調サンゲツ系クロス" },
        { id: "wall_sage", name: "セージ緑", color: "#cdd8cf", tex: "wall_sage", specDesc: "珪藻土調・安らぎ淡グリーン" },
        { id: "wall_wabi", name: "和ベージュ", color: "#dfd3be", tex: "wall_wabi", specDesc: "聚楽（じゅらく）調モダン和紙" },
      ],
    },
    floor: {
      label: "内装床材",
      stageMin: 12,
      default: "floor_oak",
      items: [
        { id: "floor_oak", name: "オーク", color: "#d4af81", tex: "floor_oak", specDesc: "無垢ナラ材 t=15mm 自然オイル塗装" },
        { id: "floor_walnut", name: "ウォールナット", color: "#6f4d35", tex: "floor_walnut", specDesc: "北米産ブラックウォールナット挽板" },
        { id: "floor_maple", name: "メープル", color: "#e6d3b5", tex: "floor_maple", specDesc: "ハードメープル・北欧明るい木目" },
        { id: "floor_hinoki", name: "国産ヒノキ", color: "#edd09f", tex: "floor_hinoki", specDesc: "吉野ヒノキ無垢・芳香と温もり" },
        { id: "floor_herringbone", name: "ヘリンボーン", color: "#be9460", tex: "floor_herringbone", specDesc: "フレンチオーク矢筈張り寄木" },
        { id: "floor_mortar", name: "モルタル調", color: "#a8a9a5", tex: "floor_mortar", specDesc: "大判磁器質モルタル調タイル" },
      ],
    },
    decor: {
      label: "家具テイスト",
      stageMin: 12,
      default: "decor_nordic",
      items: [
        { id: "decor_nordic", name: "北欧セージ", color: "#6c807c", sofa: "#6c807c", sofaBack: "#596c68", pillow: "#e8cf9b", quilt: "#6e8fa3", rug: "#e6dcc9" },
        { id: "decor_japandi", name: "ジャパンディ", color: "#b6aa96", sofa: "#c7bca8", sofaBack: "#b3a792", pillow: "#788573", quilt: "#9ea693", rug: "#ece6da" },
        { id: "decor_modern", name: "モダンダーク", color: "#3d4248", sofa: "#434952", sofaBack: "#32373e", pillow: "#c88d55", quilt: "#4a5360", rug: "#b8b4ac" },
        { id: "decor_terra", name: "テラコッタ", color: "#b86b4e", sofa: "#c27656", sofaBack: "#a55e42", pillow: "#f2e5cd", quilt: "#c98562", rug: "#e6d2bc" },
      ],
    },
    tree: {
      label: "シンボルツリー",
      stageMin: 13,
      default: "tree_maple",
      items: [
        { id: "tree_maple", name: "紅葉モミジ", color: "#c94c2e", alt: "#d96d32" },
        { id: "tree_green", name: "シマトネリコ", color: "#4e8a42", alt: "#6ca552" },
        { id: "tree_sakura", name: "桜（春）", color: "#f3b4c5", alt: "#fad4df" },
      ],
    },
  };

  // Extra optional decor / furniture catalog for interactive placement tool!
  const DECOR_CATALOG = [
    { id: "plant", name: "観葉植物", icon: "🌿", price: 18000, desc: "ウンベラータ（セラミック鉢）" },
    { id: "floor_lamp", name: "フロア灯", icon: "💡", price: 32000, desc: "真鍮スタンド間接照明（夜点灯）" },
    { id: "parasol", name: "パラソル", icon: "⛱", price: 45000, desc: "ガーデンパラソル（デッキ用）" },
    { id: "bbq", name: "BBQグリル", icon: "🔥", price: 58000, desc: "ガス式アウトドアグリル" },
    { id: "planter", name: "花プランター", icon: "🌼", price: 14000, desc: "天然木レイズドベッド花壇" },
    { id: "bicycle", name: "ミニ自転車", icon: "🚲", price: 42000, desc: "クラシックシティサイクル" },
    { id: "stool_set", name: "丸スツール", icon: "🪑", price: 16000, desc: "ヒノキ無垢ロースツール" },
    { id: "cushion", name: "クッション", icon: "🛋", price: 9000, desc: "手織りプフ＆フロア座布団" },
  ];

  // Lookup real-world engineering spec metadata for Inspector Loupe tool
  function getPartSpec(part, styles) {
    const dim = `${Math.round(part.size[0] * 1000)} × ${Math.round(part.size[1] * 1000)} × ${Math.round(part.size[2] * 1000)} mm`;
    const layerNames = {
      dig: "土工事", found: "基礎コンクリート", rebar: "鉄筋・アンカー", pipe: "給排水設備",
      form: "仮設・型枠", f1_frame: "1F 木造軸組", f2_frame: "2F 木造軸組", roof_frame: "小屋組",
      f1_wall: "1F 外壁・サッシ", f2_wall: "2F 外壁・サッシ", roof: "屋根仕上げ",
      f1_int: "1F 内装・設備", f2_int: "2F 内装・家具", ext: "外構・設備",
    };
    let material = "建築標準部材";
    let perf = "JIS/建築基準法適合";
    if (part.styleKey) {
      const si = getStyleItem(styles, part.styleKey);
      material = si.name;
      perf = si.specDesc || perf;
    } else if (part.tex === "concrete_dry" || part.tex === "concrete_wet") {
      material = "普通コンクリート 24N/mm² (W/C≤55%)";
      perf = "設計基準強度 Fc24・耐久設計";
    } else if (part.tex === "rebar") {
      material = "異形棒鋼 SD295A (D10 / D13)";
      perf = "かぶり厚60mm確保・配筋検査合格";
    } else if (part.tex === "wood_hinoki") {
      material = "国産ヒノキ乾燥材（含水率15%以下）";
      perf = "JAS構造用製材・防蟻処理済";
    } else if (part.tex === "wood_cedar") {
      material = "国産スギ / 米松 構造材";
      perf = "日本建築学会基準適合";
    } else if (part.tex === "wood_osb") {
      material = "構造用合板 特類 F☆☆☆☆";
      perf = "耐力壁倍率 2.5〜3.0倍相当";
    } else if (part.tex === "insulation_floor") {
      material = "押出法ポリスチレンフォーム XPS 3種";
      perf = "熱伝導率 λ=0.028 W/mK・防湿性◎";
    } else if (part.tex === "housewrap") {
      material = "高透湿・防水シート（タイベック相当）";
      perf = "JIS A 6111 適合・結露低減";
    } else if (part.tex === "roofing_felt") {
      material = "改質アスファルトルーフィング";
      perf = "二次防水層・耐久30年クラス";
    } else if (part.layer === "pipe") {
      material = "硬質塩ビ管 VP / 架橋ポリさや管";
      perf = "耐圧・耐熱・勾配1/50確認済";
    } else if (part.tex === "tatami") {
      material = "熊本産い草 琉球縁なし畳";
      perf = "調湿・消臭効果・クッション性◎";
    }
    return {
      category: layerNames[part.layer] || "建築部位",
      dim,
      material,
      perf,
    };
  }

  function getStyleItem(styles, key) {
    const def = STYLE_OPTIONS[key];
    const id = (styles && styles[key]) || def.default;
    return def.items.find((i) => i.id === id) || def.items[0];
  }

  // Helper to split a wall span into clean rectangular segments around openings
  // openings: [{ a0, a1, y0, y1 }] along the horizontal wall axis [span0, span1]
  function splitWallRects(span0, span1, y0, y1, openings = []) {
    const rects = [];
    const sorted = [...openings].sort((a, b) => a.a0 - b.a0);
    let cursor = span0;
    for (const op of sorted) {
      const a0 = Math.max(span0, op.a0);
      const a1 = Math.min(span1, op.a1);
      if (a0 > cursor + 0.01) {
        rects.push({ a0: cursor, a1: a0, y0, y1 });
      }
      if (op.y0 > y0 + 0.01) {
        rects.push({ a0, a1, y0, y1: op.y0 });
      }
      if (op.y1 < y1 - 0.01) {
        rects.push({ a0, a1, y0: op.y1, y1 });
      }
      cursor = Math.max(cursor, a1);
    }
    if (cursor < span1 - 0.01) {
      rects.push({ a0: cursor, a1: span1, y0, y1 });
    }
    return rects;
  }

  // Define all wall openings in authentic architectural positions
  const OPENINGS = {
    south1F: [
      { kind: "door", a0: -3.5 * M, a1: -2.45 * M, y0: Y_1F_FIN, y1: 2.65, label: "玄関ドア" },
      { kind: "window", a0: -0.9 * M, a1: -0.1 * M, y0: 1.55, y1: 2.55, label: "リビング小窓" },
      { kind: "slider", a0: 0.25 * M, a1: 3.35 * M, y0: Y_1F_FIN, y1: 2.62, label: "テラス掃き出し窓" },
    ],
    east1F: [
      { kind: "window", a0: -0.5 * M, a1: 1.5 * M, y0: 1.25, y1: 2.52, label: "ダイニング窓" },
    ],
    north1F: [
      { kind: "frosted", a0: -3.45 * M, a1: -2.55 * M, y0: 1.75, y1: 2.48, label: "浴室換気窓" },
      { kind: "window", a0: 0.6 * M, a1: 2.6 * M, y0: 1.65, y1: 2.48, label: "キッチン横長窓" },
    ],
    west1F: [
      { kind: "frosted", a0: -0.75 * M, a1: -0.15 * M, y0: 1.78, y1: 2.45, label: "トイレ窓" },
      { kind: "frosted", a0: 0.2 * M, a1: 0.85 * M, y0: 1.78, y1: 2.45, label: "洗面室窓" },
    ],
    south2F: [
      { kind: "window", a0: -3.4 * M, a1: -2.35 * M, y0: 4.30, y1: 5.45, label: "2F洋室南窓" },
      { kind: "slider", a0: 0.35 * M, a1: 3.15 * M, y0: Y_2F_FIN, y1: 5.48, label: "バルコニー掃き出し窓" },
    ],
    east2F: [
      { kind: "window", a0: -2.25 * M, a1: -1.25 * M, y0: 4.32, y1: 5.40, label: "書斎東窓" },
      { kind: "window", a0: 0.1 * M, a1: 1.7 * M, y0: 4.25, y1: 5.45, label: "主寝室東窓" },
    ],
    north2F: [
      { kind: "window", a0: 0.5 * M, a1: 2.6 * M, y0: 4.35, y1: 5.42, label: "書斎北窓" },
    ],
    west2F: [
      { kind: "window", a0: 0.25 * M, a1: 1.75 * M, y0: 4.32, y1: 5.42, label: "2F洋室西窓" },
    ],
  };

  function buildBlueprints(plan) {
    const stages = [];
    const parts = [];
    let partSeq = 0;

    function addStage(def) {
      const sIdx = stages.length;
      stages.push({
        index: sIdx,
        phase: def.phase,
        title: def.title,
        desc: def.desc,
        completeNote: def.completeNote || "施工基準クリア",
        days: def.days || 3,
        preferredView: def.preferredView || "full",
        substeps: def.substeps.map((sub, i) => ({
          index: i,
          stageIndex: sIdx,
          name: sub.name,
          tool: sub.tool || sub.name,
          spec: sub.spec || "",
          sound: sub.sound || "wood",
          color: sub.color || "#b67238",
          costPer: sub.costPer || 25000,
          fxColor: sub.fxColor || "#e5cfa8",
          popLabel: sub.popLabel || "✓",
          autoView: sub.autoView || null,
          isCure: !!sub.isCure,
          partIds: [],
        })),
      });
      return sIdx;
    }

    function addPart(sIdx, subIdx, p) {
      const id = `p_${partSeq++}`;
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
        uvTile: p.uvTile ?? 1.2,
        worldUV: p.worldUV !== false,
        alpha: p.alpha ?? 1.0,
        spec: p.spec ?? 0.08,
        layer: p.layer || "found", // found, rebar, pipe, form, f1_frame, f1_wall, f1_int, f2_frame, f2_wall, f2_int, roof_frame, roof, ext
        label: p.label || stages[sIdx].substeps[subIdx].name,
        styleKey: p.styleKey || null, // dynamic recoloring / texture
        stylePart: p.stylePart || null,
        hiddenBySub: p.hiddenBySub || null, // { stageIndex, subIdx } when stripped/replaced
        replaceBy: p.replaceBy || null, // swapped appearance after later substep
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
      parts.push(part);
      stages[sIdx].substeps[subIdx].partIds.push(id);
      return id;
    }

    // =========================================================================
    // STAGE 1: 遣り方・縄張り (Site Survey & String Lines)
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "遣り方・縄張り",
        desc: "敷地に木杭を打ち込み、建物の正確な位置と高さ（ベンチマーク）を水糸で張ります。",
        completeNote: "配置・直角（矩出し）確認完了",
        days: 2,
        preferredView: "full",
        substeps: [
          { name: "木杭打ち", tool: "かけや（木槌）", spec: "遣り方杭 12本", sound: "stake", color: "#c28f52", costPer: 18000, fxColor: "#9c7040", popLabel: "杭!" },
          { name: "貫板・水糸", tool: "水糸・水平器", spec: "基準高 GL+380mm（基礎天端基準）", sound: "pop", color: "#f0b429", costPer: 12000, fxColor: "#ffe07d", popLabel: "ピン!" },
        ],
      });

      const sx = HW + 0.85;
      const sz = HD + 0.85;
      const stakePts = [
        [-sx, -sz], [-sx + 0.7, -sz], [-sx, -sz + 0.7],
        [sx, -sz], [sx - 0.7, -sz], [sx, -sz + 0.7],
        [-sx, sz], [-sx + 0.7, sz], [-sx, sz - 0.7],
        [sx, sz], [sx - 0.7, sz], [sx, sz - 0.7],
      ];
      for (const [x, z] of stakePts) {
        addPart(s, 0, {
          pos: [x, 0.36, z],
          size: [0.09, 0.78, 0.09],
          tex: "wood_cedar",
          layer: "form",
          label: "遣り方木杭",
          pad: 0.22,
          hiddenBySub: { stageIndex: 13, subIdx: 0 },
          dropFrom: 0.65,
        });
      }
      // Horizontal batter boards (貫板) & fluorescent water strings (水糸)
      const boards = [
        { pos: [-sx + 0.35, 0.56, -sz], size: [0.85, 0.11, 0.03] },
        { pos: [sx - 0.35, 0.56, -sz], size: [0.85, 0.11, 0.03] },
        { pos: [-sx + 0.35, 0.56, sz], size: [0.85, 0.11, 0.03] },
        { pos: [sx - 0.35, 0.56, sz], size: [0.85, 0.11, 0.03] },
        { pos: [-sx, 0.56, -sz + 0.35], size: [0.03, 0.11, 0.85] },
        { pos: [sx, 0.56, -sz + 0.35], size: [0.03, 0.11, 0.85] },
        { pos: [-sx, 0.56, sz - 0.35], size: [0.03, 0.11, 0.85] },
        { pos: [sx, 0.56, sz - 0.35], size: [0.03, 0.11, 0.85] },
      ];
      for (const b of boards) {
        addPart(s, 1, {
          pos: b.pos, size: b.size, tex: "wood_hinoki", layer: "form",
          label: "水貫板", pad: 0.18, hiddenBySub: { stageIndex: 13, subIdx: 0 },
        });
      }
      const strings = [
        { pos: [0, 0.56, -HD], size: [sx * 2, 0.025, 0.025] },
        { pos: [0, 0.56, HD], size: [sx * 2, 0.025, 0.025] },
        { pos: [-HW, 0.56, 0], size: [0.025, 0.025, sz * 2] },
        { pos: [HW, 0.56, 0], size: [0.025, 0.025, sz * 2] },
      ];
      for (const st of strings) {
        addPart(s, 1, {
          pos: st.pos, size: st.size, tex: "white", color: "#ffda2b",
          emissiveDay: [0.22, 0.16, 0], layer: "form", label: "水糸（基準線）",
          pad: 0.18, noShadow: true, hiddenBySub: { stageIndex: 6, subIdx: 0 },
        });
      }
    }

    // =========================================================================
    // STAGE 2: 根切り・掘削 (Excavation — 8x6 dynamic earth cells!)
    // =========================================================================
    const DIG_COLS = 8, DIG_ROWS = 6;
    const PIT_HW = HW + 0.32;
    const PIT_HD = HD + 0.32;
    const CELL_W = (PIT_HW * 2) / DIG_COLS;
    const CELL_D = (PIT_HD * 2) / DIG_ROWS;
    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "根切り・掘削",
        desc: "水糸の内側をドラッグして、ユンボでGL-580mmの支持層まで掘り下げます。",
        completeNote: "根切り底レベル確認・床付け完了",
        days: 3,
        preferredView: "full",
        substeps: [
          { name: "床掘り（GL-580mm）", tool: "バックホウ（ユンボ）", spec: "掘削深さ 580mm / 48区画", sound: "dig", color: "#8c5c34", costPer: 14000, fxColor: "#754b2b", popLabel: "ザクッ!" },
        ],
      });
      for (let r = 0; r < DIG_ROWS; r++) {
        for (let c = 0; c < DIG_COLS; c++) {
          const x = -PIT_HW + (c + 0.5) * CELL_W;
          const z = -PIT_HD + (r + 0.5) * CELL_D;
          addPart(s, 0, {
            pos: [x, -0.29, z],
            size: [CELL_W + 0.005, 0.58, CELL_D + 0.005],
            tex: "soil_top",
            color: "#d6cab4",
            layer: "dig",
            digCell: r * DIG_COLS + c,
            label: "根切り掘削区画",
            pad: 0.02,
            dropFrom: 0,
          });
        }
      }
    }

    // =========================================================================
    // STAGE 3: 砕石・転圧・防湿シート・捨てコン
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "砕石・転圧・防湿シート",
        desc: "砕石を敷き詰めてランマーで固め、防湿シートと外周の捨てコンクリートを打設します。",
        completeNote: "地盤転圧・墨出し準備完了",
        days: 3,
        preferredView: "foundation",
        substeps: [
          { name: "砕石敷き", tool: "クラッシャラン C-40", spec: "敷厚 150mm", sound: "gravel", color: "#888a87", costPer: 16000, fxColor: "#a0a29e", popLabel: "ザラッ" },
          { name: "転圧（ランマー）", tool: "プレートコンパクター", spec: "締固め確認", sound: "compact", color: "#5e6369", costPer: 8000, fxColor: "#b8b4aa", popLabel: "ダダッ!" },
          { name: "防湿シート", tool: "ポリエチレンシート 0.15mm", spec: "地中湿気の遮断", sound: "sheet", color: "#6ea4cc", costPer: 15000, fxColor: "#dceef8", popLabel: "シャッ" },
          { name: "捨てコンクリート", tool: "均しコン（墨出し用）", spec: "厚 60mm / 外周部", sound: "pour", color: "#b6b8b5", costPer: 22000, fxColor: "#a6a8a5", popLabel: "トロッ" },
        ],
      });

      // 4x3 gravel bays
      const gx = 4, gz = 3;
      const gw = (PIT_HW * 2) / gx, gd = (PIT_HD * 2) / gz;
      for (let r = 0; r < gz; r++) {
        for (let c = 0; c < gx; c++) {
          const x = -PIT_HW + (c + 0.5) * gw;
          const z = -PIT_HD + (r + 0.5) * gd;
          addPart(s, 0, {
            pos: [x, (Y_DIG + Y_GRAVEL_TOP) * 0.5, z],
            size: [gw - 0.01, Y_GRAVEL_TOP - Y_DIG, gd - 0.01],
            tex: "gravel",
            color: "#d4d2cc",
            uvTile: 0.9,
            layer: "found",
            label: "砕石（クラッシャラン）",
            pad: 0.04,
            hiddenBySub: { stageIndex: 2, subIdx: 1 },
          });
          addPart(s, 1, {
            pos: [x, (Y_DIG + Y_GRAVEL_TOP - 0.02) * 0.5, z],
            size: [gw - 0.01, Y_GRAVEL_TOP - Y_DIG - 0.02, gd - 0.01],
            tex: "gravel",
            color: "#9d9e9b",
            uvTile: 0.72,
            layer: "found",
            label: "転圧済み砕石",
            pad: 0.04,
            dropFrom: 0.06,
          });
        }
      }

      // 6 vapor barrier sheet strips
      const vw = (SLAB_HW * 2 + 0.16) / 3;
      const vd = SLAB_HD + 0.08;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const x = -(SLAB_HW + 0.08) + (c + 0.5) * vw;
          const z = (r - 0.5) * vd;
          addPart(s, 2, {
            pos: [x, Y_VAPOR, z],
            size: [vw - 0.02, 0.016, vd - 0.02],
            tex: "vapor",
            uvTile: 1.4,
            layer: "found",
            label: "防湿シート（0.15mm）",
            pad: 0.08,
            dropFrom: 0.25,
            spec: 0.22,
          });
        }
      }

      // Perimeter leveling concrete (捨てコン)
      const suteBands = [
        { pos: [0, (Y_VAPOR + Y_SUTE_TOP) * 0.5, -HD], size: [SLAB_HW * 2 + 0.34, Y_SUTE_TOP - Y_VAPOR, 0.42] },
        { pos: [0, (Y_VAPOR + Y_SUTE_TOP) * 0.5, HD], size: [SLAB_HW * 2 + 0.34, Y_SUTE_TOP - Y_VAPOR, 0.42] },
        { pos: [-HW, (Y_VAPOR + Y_SUTE_TOP) * 0.5, 0], size: [0.42, Y_SUTE_TOP - Y_VAPOR, HD * 2 - 0.22] },
        { pos: [HW, (Y_VAPOR + Y_SUTE_TOP) * 0.5, 0], size: [0.42, Y_SUTE_TOP - Y_VAPOR, HD * 2 - 0.22] },
      ];
      for (const b of suteBands) {
        addPart(s, 3, {
          pos: b.pos, size: b.size, tex: "concrete_dry", color: "#d5d6d0",
          uvTile: 1.3, layer: "found", label: "捨てコンクリート（墨出し済）", pad: 0.08,
        });
      }
    }

    // =========================================================================
    // STAGE 4: 外周型枠 & スペーサーブロック
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "外周型枠・スペーサー",
        desc: "コンクリートを受ける頑丈な外周型枠を組み、鉄筋のかぶり厚さを守るサイコロ（スペーサー）を配置します。",
        completeNote: "外周型枠・サポート固定完了",
        days: 2,
        preferredView: "foundation",
        substeps: [
          { name: "外周型枠パネル", tool: "型枠パネル（せき板）", spec: "外周 25.5m / サポート付", sound: "formwork", color: "#d4a448", costPer: 28000, fxColor: "#d9b060", popLabel: "ガチッ" },
          { name: "スペーサー配置", tool: "コンクリートサイコロ", spec: "底面かぶり厚60mm（側面40mm）", sound: "tile", color: "#a8a9a6", costPer: 6000, fxColor: "#cbccc8", popLabel: "コツン" },
        ],
      });

      const fwH = Y_STEM_TOP - Y_SUTE_TOP + 0.06; // slightly taller than stem
      const fwY = (Y_SUTE_TOP + Y_STEM_TOP + 0.06) * 0.5;
      const t = 0.05;
      // Outer formwork split along 910mm modular spans
      for (let i = -4; i < 4; i++) {
        const cx = (i + 0.5) * M;
        addPart(s, 0, { pos: [cx, fwY, -SLAB_HD - t * 0.5], size: [M - 0.015, fwH, t], tex: "plywood_form", layer: "form", label: "北側 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 }, pad: 0.09 });
        addPart(s, 0, { pos: [cx, fwY, SLAB_HD + t * 0.5], size: [M - 0.015, fwH, t], tex: "plywood_form", layer: "form", label: "南側 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 }, pad: 0.09 });
        // Diagonal brace struts on alternating panels
        if (i % 2 === 0) {
          addPart(s, 0, { pos: [cx, 0.02, -SLAB_HD - 0.25], size: [0.04, 0.65, 0.04], rot: [-0.62, 0, 0], tex: "wood_cedar", layer: "form", label: "型枠サポート", hiddenBySub: { stageIndex: 6, subIdx: 0 }, pad: 0.05 });
          addPart(s, 0, { pos: [cx, 0.02, SLAB_HD + 0.25], size: [0.04, 0.65, 0.04], rot: [0.62, 0, 0], tex: "wood_cedar", layer: "form", label: "型枠サポート", hiddenBySub: { stageIndex: 6, subIdx: 0 }, pad: 0.05 });
        }
      }
      for (let j = -3; j < 3; j++) {
        const cz = (j + 0.5) * M;
        addPart(s, 0, { pos: [-SLAB_HW - t * 0.5, fwY, cz], size: [t, fwH, M - 0.015], tex: "plywood_form", layer: "form", label: "西側 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 }, pad: 0.09 });
        addPart(s, 0, { pos: [SLAB_HW + t * 0.5, fwY, cz], size: [t, fwH, M - 0.015], tex: "plywood_form", layer: "form", label: "東側 外周型枠", hiddenBySub: { stageIndex: 6, subIdx: 0 }, pad: 0.09 });
      }

      // Concrete spacer blocks (サイコロ) beneath rebar mat
      for (let r = -2; r <= 2; r += 2) {
        for (let c = -3; c <= 3; c += 2) {
          addPart(s, 1, {
            pos: [c * M, Y_SUTE_TOP + 0.032, r * M],
            size: [0.11, 0.064, 0.11],
            tex: "concrete_dry",
            color: "#c5c7c2",
            layer: "rebar",
            label: "スペーサーブロック（60mm）",
            pad: 0.18,
          });
        }
      }
    }

    // =========================================================================
    // STAGE 5: 鉄筋組み・配筋（ベタ基礎の要！）
    // =========================================================================
    const REBAR_Y = Y_SUTE_TOP + 0.085;
    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "鉄筋組み・配筋",
        desc: "外周の主筋・ベーススラブのD10格子筋・立ち上がり縦筋を組み、結束線でしっかり縛ります。",
        completeNote: "配筋検査合格！耐震基準クリア",
        days: 4,
        preferredView: "foundation",
        substeps: [
          { name: "外周 主筋（D13）", tool: "異形鉄筋 D13", spec: "地中梁 上下主筋", sound: "rebar", color: "#584a45", costPer: 32000, fxColor: "#8a6d60", popLabel: "キンッ" },
          { name: "ベース格子筋（D10）", tool: "異形鉄筋 D10", spec: "スラブ配筋グリッド", sound: "rebar", color: "#4e4d50", costPer: 18000, fxColor: "#888a90", popLabel: "カキン" },
          { name: "立ち上がり筋", tool: "L型縦筋・フープ", spec: "壁芯配筋", sound: "rebar", color: "#5a4d49", costPer: 20000, fxColor: "#9c8075", popLabel: "ガシャン" },
          { name: "結束線締め", tool: "ハッカー・結束線", spec: "交差部の本結束", sound: "tie", color: "#cfd6dc", costPer: 5000, fxColor: "#f8fafc", popLabel: "クルッ" },
        ],
      });

      // Perimeter beam main bars (top & bottom double bars along outer edges)
      for (const z of [-HD, HD]) {
        addPart(s, 0, { pos: [0, Y_SUTE_TOP + 0.08, z], size: [HW * 2, 0.032, 0.032], tex: "rebar", layer: "rebar", label: "主筋 D13（下端）", pad: 0.16, spec: 0.3 });
        addPart(s, 0, { pos: [0, Y_STEM_TOP - 0.06, z], size: [HW * 2, 0.032, 0.032], tex: "rebar", layer: "rebar", label: "主筋 D13（上端）", pad: 0.16, spec: 0.3 });
      }
      for (const x of [-HW, HW]) {
        addPart(s, 0, { pos: [x, Y_SUTE_TOP + 0.08, 0], size: [0.032, 0.032, HD * 2], tex: "rebar", layer: "rebar", label: "主筋 D13（下端）", pad: 0.16, spec: 0.3 });
        addPart(s, 0, { pos: [x, Y_STEM_TOP - 0.06, 0], size: [0.032, 0.032, HD * 2], tex: "rebar", layer: "rebar", label: "主筋 D13（上端）", pad: 0.16, spec: 0.3 });
      }

      // Base mat rebar grid (D10 bars across entire slab)
      for (let z = -2.5 * M; z <= 2.51 * M; z += 0.65 * M) {
        addPart(s, 1, { pos: [0, REBAR_Y, z], size: [HW * 2 - 0.06, 0.022, 0.022], tex: "rebar", color: "#807a78", layer: "rebar", label: "ベース配筋 D10（X方向）", pad: 0.12, spec: 0.25 });
      }
      for (let x = -3.5 * M; x <= 3.51 * M; x += 0.7 * M) {
        addPart(s, 1, { pos: [x, REBAR_Y + 0.022, 0], size: [0.022, 0.022, HD * 2 - 0.06], tex: "rebar", color: "#787371", layer: "rebar", label: "ベース配筋 D10（Z方向）", pad: 0.12, spec: 0.25 });
      }

      // Vertical stirrup / stem bars along perimeter
      for (let i = -4; i <= 4; i++) {
        const x = i * M;
        addPart(s, 2, { pos: [x, (REBAR_Y + Y_STEM_TOP - 0.05) * 0.5, -HD], size: [0.022, Y_STEM_TOP - REBAR_Y - 0.05, 0.022], tex: "rebar", layer: "rebar", label: "立ち上がり縦筋", pad: 0.14 });
        addPart(s, 2, { pos: [x, (REBAR_Y + Y_STEM_TOP - 0.05) * 0.5, HD], size: [0.022, Y_STEM_TOP - REBAR_Y - 0.05, 0.022], tex: "rebar", layer: "rebar", label: "立ち上がり縦筋", pad: 0.14 });
      }
      for (let j = -2; j <= 2; j++) {
        const z = j * M;
        addPart(s, 2, { pos: [-HW, (REBAR_Y + Y_STEM_TOP - 0.05) * 0.5, z], size: [0.022, Y_STEM_TOP - REBAR_Y - 0.05, 0.022], tex: "rebar", layer: "rebar", label: "立ち上がり縦筋", pad: 0.14 });
        addPart(s, 2, { pos: [HW, (REBAR_Y + Y_STEM_TOP - 0.05) * 0.5, z], size: [0.022, Y_STEM_TOP - REBAR_Y - 0.05, 0.022], tex: "rebar", layer: "rebar", label: "立ち上がり縦筋", pad: 0.14 });
      }

      // Shiny silver tie wire nodes at major grid intersections
      for (const z of [-2 * M, 0, 2 * M]) {
        for (const x of [-3 * M, -1 * M, 1 * M, 3 * M]) {
          addPart(s, 3, {
            pos: [x, REBAR_Y + 0.036, z],
            size: [0.068, 0.042, 0.068],
            rot: [0, Math.PI * 0.25, 0],
            tex: "white",
            color: "#dce4ec",
            spec: 0.55,
            layer: "rebar",
            label: "結束線（交差部結束）",
            pad: 0.18,
          });
        }
      }
    }

    // =========================================================================
    // STAGE 6: 先行配管・ベース生コン・立ち上がり打設 & アンカーボルト
    // =========================================================================
    // Exact interior foundation stem wall segments (leaving 人通口 inspection gaps!)
    const stemWallDefs = [
      // Outer perimeter
      { pos: [0, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, -HD], size: [SLAB_HW * 2, Y_STEM_TOP - Y_SLAB_TOP, STEM_W], label: "北外周 基礎立ち上がり" },
      { pos: [0, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, HD], size: [SLAB_HW * 2, Y_STEM_TOP - Y_SLAB_TOP, STEM_W], label: "南外周 基礎立ち上がり" },
      { pos: [-HW, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, 0], size: [STEM_W, Y_STEM_TOP - Y_SLAB_TOP, HD * 2 - STEM_W], label: "西外周 基礎立ち上がり" },
      { pos: [HW, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, 0], size: [STEM_W, Y_STEM_TOP - Y_SLAB_TOP, HD * 2 - STEM_W], label: "東外周 基礎立ち上がり" },
      // Interior bearing walls with crisp 人通口 crawlspace openings
      { pos: [-2 * M, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, -2 * M], size: [STEM_W, Y_STEM_TOP - Y_SLAB_TOP, 2 * M - 0.1], label: "内部 基礎立ち上がり" },
      { pos: [-2 * M, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, 1.5 * M], size: [STEM_W, Y_STEM_TOP - Y_SLAB_TOP, 3 * M - 0.2], label: "玄関境界 基礎立ち上がり" },
      { pos: [-1 * M, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, -1.6 * M], size: [STEM_W, Y_STEM_TOP - Y_SLAB_TOP, 2.2 * M], label: "内部 基礎立ち上がり" },
      { pos: [1.5 * M, (Y_SLAB_TOP + Y_STEM_TOP) * 0.5, -1 * M], size: [3 * M, Y_STEM_TOP - Y_SLAB_TOP, STEM_W], label: "内部 基礎立ち上がり" },
    ];

    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "先行配管・生コン打設",
        desc: "水回りの排水・給水配管を先に通し、ベース生コン打設→アンカーボルト設置→立ち上がり打設・養生を行います。",
        completeNote: "養生期間 7日完了・強固なベタ基礎が完成！",
        days: 10,
        preferredView: "foundation",
        substeps: [
          { name: "給排水 先行配管", tool: "VP排水管・さや管ヘッダー", spec: "基礎貫通スリーブ・勾配1/50", sound: "pipe", color: "#2d7ec9", costPer: 38000, fxColor: "#63b3ed", popLabel: "スポッ" },
          { name: "ベース生コン打設", tool: "生コン 24N・バイブ＆トンボ", spec: "スラブ厚 200mm（Fc24）", sound: "pour", color: "#7f8488", costPer: 68000, fxColor: "#9ca1a6", popLabel: "ドボッ" },
          { name: "アンカーボルト設置", tool: "先付け治具・M12アンカー/HD", spec: "土台緊結ボルト芯出し", sound: "bolt", color: "#b7c0c9", costPer: 14000, fxColor: "#e2e8f0", popLabel: "セット!" },
          { name: "立ち上がり打設・養生", tool: "立ち上がりコン・レベラー", spec: "基礎天端 GL+380mm（+7日養生）", sound: "pour", color: "#8c9094", costPer: 52000, fxColor: "#c5c6c0", popLabel: "打設!", isCure: true },
        ],
      });

      // Under-slab plumbing (排水 gray VP, 給水 blue, 給湯 orange) — routed west to street sewer
      const pipes = [
        // Main west sewer trunk + north-south collector joining kitchen/bath/toilet/vanity
        { pos: [-3.5 * M, Y_SLAB_TOP + 0.08, -1.2 * M], size: [0.11, 2.2 * M, 0.11], rot: [0, 0, Math.PI * 0.5], color: "#686e75", label: "本排水管（汚水・雑排水）" },
        { pos: [-3.0 * M, Y_SLAB_TOP + 0.08, -0.75 * M], size: [0.10, 2.85 * M, 0.10], rot: [Math.PI * 0.5, 0, 0], color: "#636a72", label: "排水集合管（水回り縦幹）" },
        // Branch to kitchen (+1.5M, -2.1M)
        { pos: [-0.8 * M, Y_SLAB_TOP + 0.08, -2.1 * M], size: [0.09, 4.6 * M, 0.09], rot: [0, 0, Math.PI * 0.5], color: "#6c7279", label: "キッチン排水管 VP" },
        { pos: [1.5 * M, Y_SLAB_TOP + 0.38, -2.1 * M], shape: "cylinder", size: [0.09, 0.72, 0.09], color: "#6c7279", label: "キッチン排水立上り" },
        // Bath (-3M, -2M)
        { pos: [-3 * M, Y_SLAB_TOP + 0.36, -2 * M], shape: "cylinder", size: [0.09, 0.68, 0.09], color: "#6c7279", label: "浴室排水立上り" },
        // Toilet (-3M, -0.5M)
        { pos: [-3 * M, Y_SLAB_TOP + 0.36, -0.5 * M], shape: "cylinder", size: [0.11, 0.68, 0.11], color: "#585f66", label: "トイレ汚水立上り" },
        // Washroom / Vanity (-3M, +0.5M)
        { pos: [-3 * M, Y_SLAB_TOP + 0.36, 0.5 * M], shape: "cylinder", size: [0.075, 0.68, 0.075], color: "#6c7279", label: "洗面排水立上り" },
        // Cold water blue supply header + risers
        { pos: [-0.9 * M, Y_SLAB_TOP + 0.14, -1.88 * M], shape: "cylinder", size: [0.042, 4.8 * M, 0.042], rot: [0, 0, Math.PI * 0.5], color: "#2b82d9", label: "給水本管（水・青さや管）" },
        { pos: [1.35 * M, Y_SLAB_TOP + 0.42, -1.88 * M], shape: "cylinder", size: [0.042, 0.65, 0.042], color: "#2b82d9", label: "キッチン給水立上り" },
        { pos: [-3.18 * M, Y_SLAB_TOP + 0.42, 0.5 * M], shape: "cylinder", size: [0.042, 0.65, 0.042], color: "#2b82d9", label: "洗面給水立上り" },
        // Hot water orange supply header + risers
        { pos: [-0.9 * M, Y_SLAB_TOP + 0.14, -1.72 * M], shape: "cylinder", size: [0.042, 4.8 * M, 0.042], rot: [0, 0, Math.PI * 0.5], color: "#e67e22", label: "給湯本管（湯・赤さや管）" },
        { pos: [1.22 * M, Y_SLAB_TOP + 0.42, -1.72 * M], shape: "cylinder", size: [0.042, 0.65, 0.042], color: "#e67e22", label: "キッチン給湯立上り" },
        { pos: [-3.18 * M, Y_SLAB_TOP + 0.42, -1.85 * M], shape: "cylinder", size: [0.042, 0.65, 0.042], color: "#e67e22", label: "浴室給湯立上り" },
      ];
      for (const pp of pipes) {
        addPart(s, 0, {
          shape: pp.shape || "cylinder",
          pos: pp.pos, size: pp.size, rot: pp.rot || [0, 0, 0],
          tex: "white", color: pp.color, spec: 0.35, layer: "pipe",
          label: pp.label, pad: 0.14,
        });
      }

      // Base concrete slab (4x3 wet pours that turn dry concrete in stage 6 sub 3!)
      const sx = 4, sz = 3;
      const sw = (SLAB_HW * 2) / sx, sd = (SLAB_HD * 2) / sz;
      for (let r = 0; r < sz; r++) {
        for (let c = 0; c < sx; c++) {
          addPart(s, 1, {
            pos: [-SLAB_HW + (c + 0.5) * sw, (Y_SUTE_TOP + Y_SLAB_TOP) * 0.5, -SLAB_HD + (r + 0.5) * sd],
            size: [sw, Y_SLAB_TOP - Y_SUTE_TOP, sd],
            tex: "concrete_wet",
            uvTile: 1.5,
            spec: 0.25,
            layer: "found",
            label: "ベース生コンクリート",
            pad: 0.05,
            replaceBy: { stageIndex: 5, subIdx: 3, tex: "concrete_dry", spec: 0.05 },
          });
        }
      }

      // Anchor bolts (M12) + taller Hold-down anchor bolts at corners
      const anchorPts = [
        [-HW, -HD, true], [HW, -HD, true], [-HW, HD, true], [HW, HD, true],
        [-2 * M, -HD, false], [0, -HD, false], [2 * M, -HD, false],
        [-2 * M, HD, false], [0, HD, false], [2 * M, HD, false],
        [-HW, -M, false], [-HW, M, false], [HW, -M, false], [HW, M, false],
      ];
      for (const [x, z, hd] of anchorPts) {
        addPart(s, 2, {
          shape: "cylinder",
          pos: [x, Y_STEM_TOP + (hd ? 0.12 : 0.08), z],
          size: [hd ? 0.036 : 0.028, hd ? 0.34 : 0.24, hd ? 0.036 : 0.028],
          tex: "white",
          color: hd ? "#f0b429" : "#c8d0d8",
          spec: 0.65,
          layer: "rebar",
          label: hd ? "ホールダウン用ボルト" : "アンカーボルト M12",
          pad: 0.22,
        });
      }

      // Stem walls poured
      for (const swd of stemWallDefs) {
        addPart(s, 3, {
          pos: swd.pos, size: swd.size, tex: "concrete_dry", color: "#dcdcd6",
          uvTile: 1.5, layer: "found", label: swd.label, pad: 0.08,
        });
      }
      // Genkan sunken concrete floor (玄関土間)
      addPart(s, 3, {
        pos: [-3 * M, (Y_SLAB_TOP + 0.36) * 0.5, 2 * M],
        size: [2 * M - 0.14, 0.36 - Y_SLAB_TOP, 2 * M - 0.14],
        tex: "concrete_dry", color: "#c9c7c0", layer: "found", label: "玄関土間コンクリート", pad: 0.08,
      });
    }

    // =========================================================================
    // STAGE 7: 脱型・土台敷き・床下断熱・剛床合板
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 1・地盤・基礎工事",
        title: "脱型・土台・床下断熱",
        desc: "外周型枠をバラし、基礎パッキン・ヒノキ土台・鋼製束・座金ナット・床下断熱材・24mm剛床合板を組みます。",
        completeNote: "基礎〜床プラットフォーム完成！上棟準備よし",
        days: 5,
        preferredView: "foundation",
        substeps: [
          { name: "基礎パッキン", tool: "気密・換気パッキン", spec: "床下全周換気 20mm", sound: "tile", color: "#2d3238", costPer: 12000, fxColor: "#4a5159", popLabel: "ピタッ" },
          { name: "土台・大引・鋼製束", tool: "ヒノキ土台 105角", spec: "防蟻処理・鋼製束支持", sound: "wood", color: "#deb77a", costPer: 42000, fxColor: "#ebd0a0", popLabel: "ゴトン" },
          { name: "座金・ナット締め", tool: "インパクトレンチ", spec: "アンカー全数緊結", sound: "bolt", color: "#cfd8e3", costPer: 6000, fxColor: "#f0f4f8", popLabel: "キュッ!" },
          { name: "床下断熱材", tool: "押出法ポリスチレン 75mm", spec: "高気密断熱パネル", sound: "insulation", color: "#62b5db", costPer: 24000, fxColor: "#9dd5f0", popLabel: "スコッ" },
          { name: "1F 剛床合板", tool: "構造用合板 24mm", spec: "ネダレス剛床工法", sound: "nail", color: "#c9a46d", costPer: 36000, fxColor: "#e2c89c", popLabel: "タタン!" },
        ],
      });

      // Foundation gaskets (基礎パッキン)
      const gY = (Y_STEM_TOP + Y_GASKET_TOP) * 0.5;
      const gH = Y_GASKET_TOP - Y_STEM_TOP;
      const gasketLines = [
        { pos: [0, gY, -HD], size: [HW * 2, gH, 0.14] },
        { pos: [0, gY, HD], size: [HW * 2, gH, 0.14] },
        { pos: [-HW, gY, 0], size: [0.14, gH, HD * 2 - 0.14] },
        { pos: [HW, gY, 0], size: [0.14, gH, HD * 2 - 0.14] },
      ];
      for (const gl of gasketLines) {
        addPart(s, 0, { pos: gl.pos, size: gl.size, tex: "white", color: "#2b2f33", layer: "found", label: "基礎パッキン（換気ゴム）", pad: 0.1 });
      }

      // Hinoki sill plates (土台) & sleepers (大引)
      const sillY = (Y_GASKET_TOP + Y_SILL_TOP) * 0.5;
      const sillH = Y_SILL_TOP - Y_GASKET_TOP;
      const sillW = 0.105;
      const sillDefs = [
        { pos: [0, sillY, -HD], size: [HW * 2 + sillW, sillH, sillW], label: "北土台（ヒノキ105角）" },
        { pos: [0, sillY, HD], size: [HW * 2 + sillW, sillH, sillW], label: "南土台（ヒノキ105角）" },
        { pos: [-HW, sillY, 0], size: [sillW, sillH, HD * 2], label: "西土台（ヒノキ105角）" },
        { pos: [HW, sillY, 0], size: [sillW, sillH, HD * 2], label: "東土台（ヒノキ105角）" },
        { pos: [-2 * M, sillY, -1 * M], size: [sillW, sillH, 4 * M], label: "大引（ヒノキ）" },
        { pos: [-1 * M, sillY, 0], size: [sillW, sillH, 6 * M], label: "大引（ヒノキ）" },
        { pos: [1 * M, sillY, 0], size: [sillW, sillH, 6 * M], label: "大引（ヒノキ）" },
        { pos: [2.5 * M, sillY, 0], size: [sillW, sillH, 6 * M], label: "大引（ヒノキ）" },
        { pos: [0, sillY, -1 * M], size: [8 * M, sillH, sillW], label: "大引（横架）" },
        { pos: [0, sillY, 1 * M], size: [8 * M, sillH, sillW], label: "大引（横架）" },
      ];
      for (const sd of sillDefs) {
        addPart(s, 1, { pos: sd.pos, size: sd.size, tex: "wood_hinoki", layer: "f1_frame", label: sd.label, pad: 0.08 });
      }
      // Adjustable steel floor jacks (鋼製束)
      for (const [jx, jz] of [[-1*M,0],[1*M,0],[2.5*M,0],[1*M,-2*M],[1*M,2*M],[2.5*M,-2*M],[2.5*M,2*M],[-1*M,2*M]]) {
        addPart(s, 1, {
          shape: "cylinder",
          pos: [jx, (Y_SLAB_TOP + Y_GASKET_TOP) * 0.5, jz],
          size: [0.065, Y_GASKET_TOP - Y_SLAB_TOP, 0.065],
          tex: "white", color: "#9aa5b1", spec: 0.55, layer: "f1_frame", label: "鋼製束（床下支持）", pad: 0.14,
        });
      }

      // Nuts & washers on top of sill plates
      const nutPts = [
        [-HW, -HD], [HW, -HD], [-HW, HD], [HW, HD],
        [-2 * M, -HD], [0, -HD], [2 * M, -HD], [0, HD], [2 * M, HD],
      ];
      for (const [x, z] of nutPts) {
        addPart(s, 2, {
          pos: [x, Y_SILL_TOP + 0.015, z], size: [0.08, 0.025, 0.08],
          tex: "white", color: "#dfe6ed", spec: 0.72, layer: "f1_frame", label: "座金・ナット緊結", pad: 0.2,
        });
      }

      // Underfloor cyan XPS rigid insulation (skipping genkan!)
      for (let r = -3; r < 3; r++) {
        for (let c = -4; c < 4; c++) {
          if (c < -2 && r >= 1) continue; // sunken genkan opening
          // Group pairs along X to keep click count super snappy (18 panels!)
          if (c % 2 !== 0) continue;
          const widthM = (c === -4 && r >= 1) ? 1 : 2;
          if (c === -4 && r >= 1) continue;
          addPart(s, 3, {
            pos: [(c + widthM * 0.5) * M, Y_GASKET_TOP + 0.045, (r + 0.5) * M],
            size: [widthM * M - 0.11, 0.08, M - 0.11],
            tex: "insulation_floor",
            uvTile: 0.9,
            layer: "f1_frame",
            label: "床下断熱材（75mm EPS）",
            pad: 0.05,
          });
        }
      }

      // 1F structural subfloor plywood (24mm, skipping sunken genkan!)
      for (let r = -3; r < 3; r++) {
        for (let c = -4; c < 4; c += 2) {
          if (c < -2 && r >= 1) continue;
          addPart(s, 4, {
            pos: [(c + 1) * M, (Y_SILL_TOP + Y_1F_SUB) * 0.5, (r + 0.5) * M],
            size: [2 * M - 0.015, Y_1F_SUB - Y_SILL_TOP, M - 0.015],
            tex: "wood_osb",
            uvTile: 1.4,
            layer: "f1_frame",
            label: "1F 構造用合板（24mm剛床）",
            pad: 0.04,
          });
        }
      }
    }

    // =========================================================================
    // STAGE 8: 木造軸組・建方（上棟式！）
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 2・木造軸組・上棟",
        title: "軸組・建方（上棟）",
        desc: "1F柱・筋交い・2F床梁と剛床・2F柱を立ち上げ、最頂部の棟木を納めて祝・上棟！",
        completeNote: "🎉 祝・上棟！骨組みが堂々と立ち上がりました",
        days: 6,
        preferredView: "frame",
        substeps: [
          { name: "1F 通し柱・管柱", tool: "ヒノキ柱 105×105", spec: "金物接合", sound: "wood", color: "#dfc088", costPer: 28000, fxColor: "#ebd2a2", popLabel: "コン!" },
          { name: "1F 筋交い（耐震）", tool: "たすき掛け筋交い", spec: "耐震等級3 設計", sound: "nail", color: "#d4a66a", costPer: 22000, fxColor: "#e6c496", popLabel: "ガシッ" },
          { name: "2F 床梁・剛床合板", tool: "米松梁・24mm剛床", spec: "階段吹抜開口付", sound: "wood", color: "#cfa26b", costPer: 42000, fxColor: "#e8cca0", popLabel: "ドン!" },
          { name: "2F 柱・桁", tool: "ヒノキ柱・胴差", spec: "軒桁 GL+6.06m", sound: "wood", color: "#e3c591", costPer: 28000, fxColor: "#efd8ae", popLabel: "コン!" },
          { name: "小屋束・棟木（上棟）", tool: "棟木（祝・上棟式）", spec: "棟高 GL+7.21m", sound: "wood", color: "#c94b33", costPer: 58000, fxColor: "#ffd166", popLabel: "祝上棟!" },
        ],
      });

      const p1H = Y_1F_TOP - Y_SILL_TOP;
      const p1Y = (Y_1F_TOP + Y_SILL_TOP) * 0.5;
      const posts1F = [
        [-4, -3], [-2, -3], [0, -3], [2, -3], [4, -3],
        [-4, 3], [-2, 3], [0, 3], [3.4, 3], [4, 3],
        [-4, -1], [-4, 1], [4, -1], [4, 1],
        [-2, -1], [-2, 1], [-1, -1],
      ];
      for (const [cx, cz] of posts1F) {
        addPart(s, 0, {
          pos: [cx * M, p1Y, cz * M], size: [0.11, p1H, 0.11],
          tex: "wood_hinoki", layer: "f1_frame", label: "1F 構造柱（105角）", pad: 0.14, dropFrom: 1.0,
        });
      }

      // 1F Diagonal seismic braces (筋交い) in shear corners
      const brace1Len = Math.hypot(2 * M - 0.12, p1H - 0.12);
      const brace1Ang = Math.atan2(p1H - 0.12, 2 * M - 0.12);
      const braces1 = [
        { pos: [-1 * M, p1Y, -HD], rot: [0, 0, brace1Ang], label: "北面 筋交い" },
        { pos: [3 * M, p1Y, -HD], rot: [0, 0, -brace1Ang], label: "北面 筋交い" },
        { pos: [-HW, p1Y, -2 * M], rot: [brace1Ang, 0, 0], label: "西面 筋交い" },
        { pos: [HW, p1Y, -2 * M], rot: [-brace1Ang, 0, 0], label: "東面 筋交い" },
        { pos: [-HW, p1Y, 2 * M], rot: [-brace1Ang, 0, 0], label: "西面 筋交い" },
        { pos: [HW, p1Y, 2 * M], rot: [brace1Ang, 0, 0], label: "東面 筋交い" },
      ];
      for (const br of braces1) {
        addPart(s, 1, {
          pos: br.pos, size: [br.rot[0] ? 0.05 : brace1Len, 0.095, br.rot[0] ? brace1Len : 0.05],
          rot: br.rot, tex: "wood_cedar", layer: "f1_frame", label: br.label, pad: 0.1,
        });
      }

      // 2F Floor girders (梁) & subfloor (leaving stairwell cutout at x: -2M..-1M, z: -2M..+1M)
      const b2Y = (Y_1F_TOP + Y_2F_BEAM_TOP) * 0.5;
      const b2H = Y_2F_BEAM_TOP - Y_1F_TOP;
      const beams2 = [
        { pos: [0, b2Y, -HD], size: [HW * 2 + 0.12, b2H, 0.12] },
        { pos: [0, b2Y, HD], size: [HW * 2 + 0.12, b2H, 0.12] },
        { pos: [-HW, b2Y, 0], size: [0.12, b2H, HD * 2] },
        { pos: [HW, b2Y, 0], size: [0.12, b2H, HD * 2] },
        { pos: [0, b2Y, -M], size: [HW * 2, b2H, 0.12] },
        { pos: [0, b2Y, M], size: [HW * 2, b2H, 0.12] },
        { pos: [-2 * M, b2Y, 0], size: [0.12, b2H, HD * 2] },
        { pos: [-1 * M, b2Y, 0], size: [0.12, b2H, HD * 2] },
        { pos: [1 * M, b2Y, 0], size: [0.12, b2H, HD * 2] },
      ];
      for (const bm of beams2) {
        addPart(s, 2, { pos: bm.pos, size: bm.size, tex: "wood_cedar", layer: "f2_frame", label: "2F 床梁・胴差", pad: 0.08 });
      }
      // 2F subfloor panels (skip stairwell x in [-2,-1], z in [-2,+1])
      for (let r = -3; r < 3; r++) {
        for (let c = -4; c < 4; c += 2) {
          // Handle column [-2, 0) specially around stairwell
          if (c === -2 && r >= -2 && r < 1) {
            // Only east half [-1, 0) gets subfloor
            addPart(s, 2, {
              pos: [-0.5 * M, (Y_2F_BEAM_TOP + Y_2F_SUB) * 0.5, (r + 0.5) * M],
              size: [M - 0.015, Y_2F_SUB - Y_2F_BEAM_TOP, M - 0.015],
              tex: "wood_osb", layer: "f2_frame", label: "2F 剛床合板（階段開口脇）", pad: 0.05,
            });
            continue;
          }
          addPart(s, 2, {
            pos: [(c + 1) * M, (Y_2F_BEAM_TOP + Y_2F_SUB) * 0.5, (r + 0.5) * M],
            size: [2 * M - 0.015, Y_2F_SUB - Y_2F_BEAM_TOP, M - 0.015],
            tex: "wood_osb", layer: "f2_frame", label: "2F 構造用合板（剛床）", pad: 0.05,
          });
        }
      }

      // 2F Posts & Eaves Beams
      const p2H = Y_2F_TOP - Y_2F_SUB;
      const p2Y = (Y_2F_TOP + Y_2F_SUB) * 0.5;
      const posts2F = [
        [-4, -3], [-2, -3], [0, -3], [2, -3], [4, -3],
        [-4, 3], [-2, 3], [0, 3], [3.2, 3], [4, 3],
        [-4, -1], [-4, 1], [4, -1], [4, 1],
      ];
      for (const [cx, cz] of posts2F) {
        addPart(s, 3, {
          pos: [cx * M, p2Y, cz * M], size: [0.11, p2H, 0.11],
          tex: "wood_hinoki", layer: "f2_frame", label: "2F 構造柱", pad: 0.14, dropFrom: 1.0,
        });
      }
      const eY = (Y_2F_TOP + Y_EAVE_TOP) * 0.5;
      const eH = Y_EAVE_TOP - Y_2F_TOP;
      for (const eb of [
        { pos: [0, eY, -HD], size: [HW * 2 + 0.12, eH, 0.12] },
        { pos: [0, eY, HD], size: [HW * 2 + 0.12, eH, 0.12] },
        { pos: [-HW, eY, 0], size: [0.12, eH, HD * 2] },
        { pos: [HW, eY, 0], size: [0.12, eH, HD * 2] },
        { pos: [0, eY, 0], size: [HW * 2, eH, 0.12] },
      ]) {
        addPart(s, 3, { pos: eb.pos, size: eb.size, tex: "wood_cedar", layer: "f2_frame", label: "軒桁・小屋梁", pad: 0.08 });
      }

      // Roof king posts (束) + ridge beam (棟木) for 上棟 ceremony!
      const kpH = RIDGE_Y - Y_EAVE_TOP;
      for (const x of [-4 * M, -2 * M, 0, 2 * M, 4 * M]) {
        addPart(s, 4, {
          pos: [x, Y_EAVE_TOP + kpH * 0.5, 0], size: [0.105, kpH, 0.105],
          tex: "wood_hinoki", layer: "roof_frame", label: "小屋束", pad: 0.16,
        });
      }
      // Purlins (母屋) mid-slope
      const midZ = HD * 0.5;
      const midY = Y_EAVE_TOP + midZ * ROOF_SLOPE;
      for (const sz of [-1, 1]) {
        addPart(s, 4, {
          pos: [0, midY, sz * midZ], size: [HW * 2 + EAVE_X * 2, 0.105, 0.105],
          tex: "wood_cedar", layer: "roof_frame", label: "母屋（もや）", pad: 0.12,
        });
      }
      // THE RIDGE BEAM (棟木)
      addPart(s, 4, {
        pos: [0, RIDGE_Y, 0], size: [HW * 2 + EAVE_X * 2 + 0.04, 0.13, 0.12],
        tex: "wood_hinoki", layer: "roof_frame", label: "棟木（祝・上棟！）", pad: 0.2, dropFrom: 1.5,
      });
    }

    // =========================================================================
    // STAGE 9: 屋根骨組み・野地板・ルーフィング
    // =========================================================================
    const SLOPE_RUN = HD + EAVE_Z; // ~3.35m from ridge to eave tip
    const SLOPE_LEN = SLOPE_RUN / Math.cos(ROOF_ANGLE); // ~3.63m
    const ROOF_HALF_X = HW + EAVE_X; // ~4.14m
    const ROOF_CY = RIDGE_Y - (SLOPE_RUN * 0.5) * ROOF_SLOPE;

    {
      const s = addStage({
        phase: "PHASE 2・木造軸組・上棟",
        title: "屋根骨組み・下地",
        desc: "垂木（たるき）を規則正しく並べ、野地板と防水ルーフィングを貼って雨から家を守ります。",
        completeNote: "屋根防水下地（ルーフィング）施工完了",
        days: 4,
        preferredView: "full",
        substeps: [
          { name: "垂木（たるき）", tool: "垂木 45×60", spec: "両流れ 計16本", sound: "wood", color: "#dfb980", costPer: 14000, fxColor: "#ebd2a2", popLabel: "トントン" },
          { name: "野地板張り", tool: "構造用合板 12mm", spec: "屋根下地合板", sound: "nail", color: "#c9a46d", costPer: 36000, fxColor: "#dfc492", popLabel: "タタン!" },
          { name: "防水ルーフィング", tool: "改質アスファルト", spec: "二次防水シート", sound: "sheet", color: "#3d4147", costPer: 24000, fxColor: "#636a73", popLabel: "シューッ" },
        ],
      });

      // Rafters on both slopes
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const x = -ROOF_HALF_X + 0.25 + (i / 7) * (ROOF_HALF_X * 2 - 0.5);
          addPart(s, 0, {
            pos: [x, ROOF_CY + 0.075, side * SLOPE_RUN * 0.5],
            size: [0.055, 0.065, SLOPE_LEN],
            rot: [side * ROOF_ANGLE, 0, 0],
            tex: "wood_hinoki",
            layer: "roof_frame",
            label: "垂木（たるき）",
            pad: 0.14,
          });
        }
      }

      // Sheathing plywood (野地板) — 4 bays per slope
      const bayW = (ROOF_HALF_X * 2) / 4;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = -ROOF_HALF_X + (i + 0.5) * bayW;
          addPart(s, 1, {
            pos: [x, ROOF_CY + 0.12, side * SLOPE_RUN * 0.5],
            size: [bayW - 0.01, 0.028, SLOPE_LEN],
            rot: [side * ROOF_ANGLE, 0, 0],
            tex: "wood_osb",
            uvTile: 1.5,
            layer: "roof",
            label: "野地板（構造用合板）",
            pad: 0.08,
          });
        }
      }

      // Dark waterproof roofing felt (ルーフィング)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = -ROOF_HALF_X + (i + 0.5) * bayW;
          addPart(s, 2, {
            pos: [x, ROOF_CY + 0.142, side * SLOPE_RUN * 0.5],
            size: [bayW, 0.016, SLOPE_LEN + 0.02],
            rot: [side * ROOF_ANGLE, 0, 0],
            tex: "roofing_felt",
            uvTile: 1.6,
            layer: "roof",
            label: "防水ルーフィング",
            pad: 0.08,
          });
        }
      }
    }

    // =========================================================================
    // STAGE 10: 構造用合板・サッシ窓ドア・透湿防水シート
    // =========================================================================
    const WALL_FACES = [
      { key: "south1F", axis: "z", fixed: HD, span0: -HW, span1: HW, y0: Y_SILL_TOP, y1: Y_2F_BEAM_TOP, outDir: 1, floor: 1, label: "南1F外壁" },
      { key: "north1F", axis: "z", fixed: -HD, span0: -HW, span1: HW, y0: Y_SILL_TOP, y1: Y_2F_BEAM_TOP, outDir: -1, floor: 1, label: "北1F外壁" },
      { key: "east1F",  axis: "x", fixed: HW, span0: -HD, span1: HD, y0: Y_SILL_TOP, y1: Y_2F_BEAM_TOP, outDir: 1, floor: 1, label: "東1F外壁" },
      { key: "west1F",  axis: "x", fixed: -HW, span0: -HD, span1: HD, y0: Y_SILL_TOP, y1: Y_2F_BEAM_TOP, outDir: -1, floor: 1, label: "西1F外壁" },
      { key: "south2F", axis: "z", fixed: HD, span0: -HW, span1: HW, y0: Y_2F_BEAM_TOP, y1: Y_EAVE_TOP, outDir: 1, floor: 2, label: "南2F外壁" },
      { key: "north2F", axis: "z", fixed: -HD, span0: -HW, span1: HW, y0: Y_2F_BEAM_TOP, y1: Y_EAVE_TOP, outDir: -1, floor: 2, label: "北2F外壁" },
      { key: "east2F",  axis: "x", fixed: HW, span0: -HD, span1: HD, y0: Y_2F_BEAM_TOP, y1: Y_EAVE_TOP, outDir: 1, floor: 2, label: "東2F外壁" },
      { key: "west2F",  axis: "x", fixed: -HW, span0: -HD, span1: HD, y0: Y_2F_BEAM_TOP, y1: Y_EAVE_TOP, outDir: -1, floor: 2, label: "西2F外壁" },
    ];

    function wallBox(face, rect, offset, thick) {
      const len = rect.a1 - rect.a0;
      const midA = (rect.a0 + rect.a1) * 0.5;
      const h = rect.y1 - rect.y0;
      const midY = (rect.y0 + rect.y1) * 0.5;
      if (face.axis === "z") {
        return { pos: [midA, midY, face.fixed + face.outDir * offset], size: [len, h, thick] };
      }
      return { pos: [face.fixed + face.outDir * offset, midY, midA], size: [thick, h, len] };
    }

    {
      const s = addStage({
        phase: "PHASE 2・木造軸組・上棟",
        title: "構造壁・サッシ・防水",
        desc: "窓開口を残した構造用合板を貼り、アルミ樹脂サッシ・玄関ドアをはめ込み、透湿防水シートで包みます。",
        completeNote: "外皮の耐力・気密・一次防水完了！",
        days: 7,
        preferredView: "full",
        substeps: [
          { name: "構造用合板（耐力壁）", tool: "構造用合板 9mm", spec: "開口部カット済", sound: "nail", color: "#c9a46d", costPer: 110000, fxColor: "#e2c89c", popLabel: "バシッ" },
          { name: "サッシ・玄関ドア", tool: "樹脂複合Low-Eサッシ", spec: "枠色カスタマイズ可", sound: "glass", color: "#4e7da6", costPer: 185000, fxColor: "#cfe8fc", popLabel: "カチッ" },
          { name: "透湿防水シート", tool: "タイベック防水シート", spec: "雨漏り防止・透湿", sound: "sheet", color: "#eef2f5", costPer: 68000, fxColor: "#ffffff", popLabel: "ピンッ" },
        ],
      });

      for (const face of WALL_FACES) {
        const layer = face.floor === 1 ? "f1_wall" : "f2_wall";
        const rects = splitWallRects(face.span0, face.span1, face.y0, face.y1, OPENINGS[face.key] || []);
        for (const r of rects) {
          const b = wallBox(face, r, 0.055, 0.03);
          addPart(s, 0, {
            pos: b.pos, size: b.size, tex: "wood_osb", uvTile: 1.4,
            layer, label: `${face.label}（構造用合板）`, pad: 0.06,
            groupId: `osb_${face.key}`,
            hiddenBySub: { stageIndex: 9, subIdx: 2 },
          });
          const hw = wallBox(face, r, 0.074, 0.018);
          addPart(s, 2, {
            pos: hw.pos, size: hw.size, tex: "housewrap", uvTile: 1.35,
            layer, label: `${face.label}（透湿防水シート）`, pad: 0.06,
            groupId: `wrap_${face.key}`,
            hiddenBySub: { stageIndex: 10, subIdx: 1 },
          });
        }
        // Gable triangles on east/west 2F walls
        if (face.floor === 2 && (face.key === "east2F" || face.key === "west2F")) {
          const gY = Y_EAVE_TOP + (RIDGE_Y - Y_EAVE_TOP) * 0.5;
          const gH = RIDGE_Y - Y_EAVE_TOP;
          addPart(s, 0, {
            shape: "gable",
            pos: [face.fixed + face.outDir * 0.055, gY, 0],
            size: [0.06, gH, HD * 2],
            tex: "wood_osb", uvTile: 1.4, layer: "f2_wall",
            label: "妻壁 構造用合板", worldUV: false, pad: 0.08,
            hiddenBySub: { stageIndex: 9, subIdx: 2 },
          });
          addPart(s, 2, {
            shape: "gable",
            pos: [face.fixed + face.outDir * 0.074, gY, 0],
            size: [0.05, gH, HD * 2],
            tex: "housewrap", uvTile: 1.4, layer: "f2_wall",
            label: "妻壁 透湿防水シート", worldUV: false, pad: 0.08,
            hiddenBySub: { stageIndex: 10, subIdx: 1 },
          });
        }

        // Openings: frames + glass / door
        for (const op of OPENINGS[face.key] || []) {
          const len = op.a1 - op.a0;
          const h = op.y1 - op.y0;
          const midA = (op.a0 + op.a1) * 0.5;
          const midY = (op.y0 + op.y1) * 0.5;
          const isZ = face.axis === "z";
          const fOff = face.fixed + face.outDir * 0.09;

          if (op.kind === "door") {
            // Front insulated wooden entrance door
            addPart(s, 1, {
              pos: isZ ? [midA, midY, fOff] : [fOff, midY, midA],
              size: isZ ? [len, h, 0.08] : [0.08, h, len],
              tex: "wood_cedar", color: "#9c6234", layer, label: "断熱玄関ドア", pad: 0.12,
              groupId: `op_${face.key}_${op.label}`,
            });
            // Door handle
            addPart(s, 1, {
              pos: isZ ? [op.a1 - 0.18, 1.42, fOff + face.outDir * 0.07] : [fOff + face.outDir * 0.07, 1.42, op.a1 - 0.18],
              size: [0.04, 0.36, 0.05], tex: "white", color: "#2d3035", spec: 0.7, layer, label: "ドアハンドル", pad: 0.05,
              groupId: `op_${face.key}_${op.label}`,
            });
          } else {
            // Frame perimeter (styled by sash option!)
            const opGid = `op_${face.key}_${op.label}`;
            const frameT = 0.055;
            const fBars = [
              { a0: op.a0, a1: op.a1, y0: op.y0, y1: op.y0 + frameT },
              { a0: op.a0, a1: op.a1, y0: op.y1 - frameT, y1: op.y1 },
              { a0: op.a0, a1: op.a0 + frameT, y0: op.y0, y1: op.y1 },
              { a0: op.a1 - frameT, a1: op.a1, y0: op.y0, y1: op.y1 },
            ];
            if (op.kind === "slider" || len > 1.35) {
              fBars.push({ a0: midA - 0.025, a1: midA + 0.025, y0: op.y0, y1: op.y1 });
            }
            for (const fb of fBars) {
              const b = wallBox(face, fb, 0.095, 0.11);
              addPart(s, 1, {
                pos: b.pos, size: b.size, tex: "white", color: "#2d3035",
                spec: 0.4, layer, styleKey: "sash", label: op.label, pad: 0.1,
                groupId: opGid,
              });
            }
            // Glass pane (emissive warm glow at dusk/night!)
            const gb = wallBox(face, { a0: op.a0 + frameT, a1: op.a1 - frameT, y0: op.y0 + frameT, y1: op.y1 - frameT }, 0.092, 0.022);
            addPart(s, 1, {
              pos: gb.pos, size: gb.size, tex: "white",
              color: op.kind === "frosted" ? "#d5e5ed" : "#9dc8e2",
              alpha: op.kind === "frosted" ? 0.72 : 0.36,
              spec: 0.85, layer, label: op.label, pad: 0.08,
              groupId: opGid,
              emissiveNight: op.kind === "frosted" ? [0.42, 0.36, 0.25] : [0.68, 0.50, 0.26],
              noShadow: true,
            });
          }
        }
      }
    }

    // =========================================================================
    // STAGE 11: 屋根材・外壁仕上げ・バルコニー・玄関庇
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 2・木造軸組・上棟",
        title: "屋根材・外壁仕上げ",
        desc: "お好みの屋根材と外壁材を選んで施工しましょう！破風・雨樋・バルコニー・玄関庇まで仕上げます。",
        completeNote: "堂々とした外観ファサードが完成！",
        days: 14,
        preferredView: "full",
        substeps: [
          { name: "屋根仕上げ・棟板金", tool: "屋根材（右上から変更可）", spec: "棟板金・雨樋付", sound: "tile", color: "#505760", costPer: 145000, fxColor: "#8b939c", popLabel: "カチン!" },
          { name: "外壁仕上げ材", tool: "外壁材（右上から変更可）", spec: "シーリング・コーナー付", sound: "panel", color: "#e5ded2", costPer: 265000, fxColor: "#f2ece2", popLabel: "ピタッ!" },
          { name: "玄関庇・バルコニー", tool: "アルミ庇・手すり", spec: "軒先デザイン", sound: "wood", color: "#3d4045", costPer: 85000, fxColor: "#d6b080", popLabel: "シャキッ" },
        ],
      });

      // Roof finished courses (4 per slope, style-linked!)
      const bayW = (ROOF_HALF_X * 2) / 4;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = -ROOF_HALF_X + (i + 0.5) * bayW;
          addPart(s, 0, {
            pos: [x, ROOF_CY + 0.19, side * SLOPE_RUN * 0.5],
            size: [bayW + 0.01, 0.07, SLOPE_LEN + 0.08],
            rot: [side * ROOF_ANGLE, 0, 0],
            tex: "roof_kawara",
            uvTile: 1.15,
            layer: "roof",
            styleKey: "roof",
            label: "屋根仕上げ材",
            pad: 0.08,
          });
        }
        // Rain gutters (雨樋) along eaves
        const eaveZ = side * (HD + EAVE_Z + 0.04);
        const eaveY = Y_EAVE_TOP - EAVE_Z * ROOF_SLOPE + 0.10;
        addPart(s, 0, {
          pos: [0, eaveY, eaveZ], size: [ROOF_HALF_X * 2 + 0.06, 0.075, 0.08],
          tex: "white", color: "#2d3034", spec: 0.3, layer: "roof", label: "雨樋（軒樋）", pad: 0.08,
          groupId: "roof_trim_gutters",
        });
      }
      // Ridge cap (棟板金 / 棟瓦)
      addPart(s, 0, {
        pos: [0, RIDGE_Y + 0.25, 0], size: [ROOF_HALF_X * 2 + 0.1, 0.11, 0.22],
        tex: "white", color: "#32363c", spec: 0.3, layer: "roof", styleKey: "roof", stylePart: "cap", label: "棟板金・棟瓦", pad: 0.1,
        groupId: "roof_trim_gutters",
      });
      // Gable fascia boards (破風板) along east & west roof edges
      for (const gx of [-ROOF_HALF_X - 0.02, ROOF_HALF_X + 0.02]) {
        for (const side of [-1, 1]) {
          addPart(s, 0, {
            pos: [gx, ROOF_CY + 0.15, side * SLOPE_RUN * 0.5],
            size: [0.05, 0.16, SLOPE_LEN + 0.1],
            rot: [side * ROOF_ANGLE, 0, 0],
            tex: "white", color: "#2d3035", spec: 0.25, layer: "roof", styleKey: "sash", label: "破風板（はふいた）", pad: 0.06,
            groupId: "roof_trim_gutters",
          });
        }
      }

      // Exterior finished siding panels (style-linked!)
      for (const face of WALL_FACES) {
        const layer = face.floor === 1 ? "f1_wall" : "f2_wall";
        const rects = splitWallRects(face.span0, face.span1, face.y0, face.y1, OPENINGS[face.key] || []);
        for (const r of rects) {
          const b = wallBox(face, r, 0.092, 0.042);
          addPart(s, 1, {
            pos: b.pos, size: b.size, tex: "siding_shikkui", uvTile: 1.5,
            layer, styleKey: "siding", label: `${face.label}（仕上げ）`, pad: 0.06,
            groupId: `siding_${face.key}`,
          });
        }
        if (face.floor === 2 && (face.key === "east2F" || face.key === "west2F")) {
          const gY = Y_EAVE_TOP + (RIDGE_Y - Y_EAVE_TOP) * 0.5;
          const gH = RIDGE_Y - Y_EAVE_TOP;
          addPart(s, 1, {
            shape: "gable",
            pos: [face.fixed + face.outDir * 0.092, gY, 0],
            size: [0.075, gH + 0.05, HD * 2 + 0.08],
            tex: "siding_shikkui", uvTile: 1.4, layer: "f2_wall",
            styleKey: "siding", label: "妻壁 仕上げ材", worldUV: false, pad: 0.08,
          });
        }
      }

      // Corner trim boards (出隅コーナー)
      for (const [cx, cz] of [[-HW, -HD], [HW, -HD], [-HW, HD], [HW, HD]]) {
        addPart(s, 1, {
          pos: [cx + Math.sign(cx) * 0.09, (Y_SILL_TOP + Y_EAVE_TOP) * 0.5, cz + Math.sign(cz) * 0.09],
          size: [0.09, Y_EAVE_TOP - Y_SILL_TOP, 0.09],
          tex: "white", color: "#3d3c3a", layer: "f2_wall", styleKey: "sash", label: "コーナー見切り材", pad: 0.05,
        });
      }

      // Entrance canopy (玄関庇) & vertical cedar columns
      addPart(s, 2, {
        pos: [-2.95 * M, 2.98, HD + 0.62], size: [2.3 * M, 0.10, 1.30],
        rot: [0.08, 0, 0], tex: "roof_galva", layer: "f1_wall", label: "玄関庇（キャノピー）", pad: 0.12,
      });
      addPart(s, 2, {
        pos: [-2.95 * M, 2.91, HD + 0.60], size: [2.2 * M, 0.04, 1.22],
        rot: [0.08, 0, 0], tex: "wood_cedar", layer: "f1_wall", label: "庇 軒天木張り", pad: 0.05,
      });
      for (const px of [-3.9 * M, -1.95 * M]) {
        addPart(s, 2, {
          pos: [px, 1.65, HD + 1.15], size: [0.09, 2.65, 0.09],
          tex: "wood_dark", layer: "f1_wall", label: "ポーチ化粧柱", pad: 0.1,
        });
      }

      // 2F Cantilever Balcony (deck + glass/slat railing)
      const balX0 = -0.2 * M, balX1 = 3.85 * M, balW = balX1 - balX0;
      const balCX = (balX0 + balX1) * 0.5;
      addPart(s, 2, {
        pos: [balCX, Y_2F_BEAM_TOP + 0.06, HD + 0.56], size: [balW, 0.18, 1.12],
        tex: "wood_dark", layer: "f2_wall", label: "2F バルコニー床", pad: 0.1,
      });
      addPart(s, 2, {
        pos: [balCX, Y_2F_BEAM_TOP + 0.62, HD + 1.09], size: [balW, 0.96, 0.06],
        tex: "white", color: "#9dc8e2", alpha: 0.42, spec: 0.8, layer: "f2_wall", label: "バルコニーガラス手すり", noShadow: true, pad: 0.08,
      });
      addPart(s, 2, {
        pos: [balCX, Y_2F_BEAM_TOP + 1.12, HD + 1.09], size: [balW + 0.04, 0.06, 0.09],
        tex: "white", color: "#2e3136", layer: "f2_wall", styleKey: "sash", label: "バルコニー笠木", pad: 0.08,
      });
      for (const sx of [balX0 + 0.03, balX1 - 0.03]) {
        addPart(s, 2, {
          pos: [sx, Y_2F_BEAM_TOP + 0.64, HD + 0.56], size: [0.06, 1.02, 1.10],
          tex: "white", color: "#2e3136", layer: "f2_wall", styleKey: "sash", label: "バルコニー袖手すり", pad: 0.08,
        });
      }
    }

    // =========================================================================
    // STAGE 12: 電気配線・断熱材・石膏ボード（自動で室内カット表示！）
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 3・断熱・内装・外構",
        title: "配線・断熱・石膏ボード",
        desc: "自動で屋根カット表示に切り替わり、電気配線（VVF）・グラスウール断熱材・石膏ボードと間仕切り壁を施工します。",
        completeNote: "断熱等級6相当の高気密・高断熱空間が完成！",
        days: 10,
        preferredView: "f1",
        substeps: [
          { name: "電気配線・分電盤", tool: "VVFケーブル・分電盤", spec: "各室スイッチ・照明回路", sound: "wire", color: "#eab308", costPer: 36000, fxColor: "#fef08a", popLabel: "配線OK", autoView: "f1" },
          { name: "壁断熱材（グラスウール）", tool: "高性能グラスウール", spec: "壁厚105mm 隙間なく充填", sound: "insulation", color: "#e8a2aa", costPer: 28000, fxColor: "#f7cbd0", popLabel: "モフッ", autoView: "f1" },
          { name: "石膏ボード・間仕切り", tool: "石膏ボード 12.5mm", spec: "各部屋を仕切る内装壁", sound: "nail", color: "#ece3cf", costPer: 32000, fxColor: "#f5efe2", popLabel: "ビシッ", autoView: "f1" },
        ],
      });

      // Electrical distribution panel & yellow VVF runs
      addPart(s, 0, {
        pos: [-3.35 * M, 2.25, 0.85 * M], size: [0.42, 0.32, 0.12],
        tex: "white", color: "#e8edf0", layer: "f1_int", label: "ホーム分電盤", pad: 0.22,
      });
      const wires = [
        { pos: [-1.0 * M, 2.95, 0], size: [4.8 * M, 0.045, 0.045], label: "1F 天井幹線ケーブル" },
        { pos: [1.5 * M, 2.95, -0.5 * M], size: [0.045, 0.045, 3.6 * M], label: "LDK 照明回路" },
        { pos: [0.8 * M, 2.0, -HD + 0.16], size: [0.04, 1.85, 0.04], label: "キッチン電源" },
        { pos: [3.85 * M, 1.9, 0.5 * M], size: [0.04, 1.65, 0.04], label: "ダイニングコンセント回路" },
        { pos: [1.4 * M, 5.65, 0], size: [4.4 * M, 0.045, 0.045], label: "2F 照明幹線ケーブル" },
      ];
      for (const w of wires) {
        addPart(s, 0, {
          pos: w.pos, size: w.size, tex: "white", color: "#facc15",
          layer: w.pos[1] > 3.5 ? "f2_int" : "f1_int", label: w.label, pad: 0.18,
        });
      }

      // Pink fiberglass insulation batts on inner faces of 1F & 2F north/east/west walls (south kept clear for cutaway sightlines)
      const insulWalls = [
        { pos: [0, 1.85, -HD + 0.02], size: [HW * 2 - 0.16, 2.45, 0.05], layer: "f1_int", label: "1F 北壁 断熱材" },
        { pos: [-HW + 0.02, 1.85, 0], size: [0.05, 2.45, HD * 2 - 0.16], layer: "f1_int", label: "1F 西壁 断熱材" },
        { pos: [HW - 0.02, 1.85, -1.6 * M], size: [0.05, 2.45, 2.4 * M], layer: "f1_int", label: "1F 東壁 断熱材" },
        { pos: [0, 4.62, -HD + 0.02], size: [HW * 2 - 0.16, 2.38, 0.05], layer: "f2_int", label: "2F 北壁 断熱材" },
        { pos: [-HW + 0.02, 4.62, 0], size: [0.05, 2.38, HD * 2 - 0.16], layer: "f2_int", label: "2F 西壁 断熱材" },
      ];
      // Wall fiberglass / urethane / neoma insulation (styleKey: insul!)
      for (const iw of insulWalls) {
        addPart(s, 1, {
          pos: iw.pos, size: iw.size, tex: "insulation_wall", uvTile: 0.9,
          layer: iw.layer, styleKey: "insul", label: iw.label, pad: 0.08,
          hiddenBySub: { stageIndex: 11, subIdx: 2 },
        });
      }

      // Cream gypsum drywall liners & interior partition walls (with real room doorways & north window cutouts!)
      const drywallDefs = [
        // 1F North wall drywall split cleanly around bathroom window (-3.45M..-2.55M) & kitchen window (0.6M..2.6M)
        { pos: [0, 1.09, -HD + 0.04], size: [HW * 2 - 0.2, 1.12, 0.03], layer: "f1_int", label: "1F 北面 内装ボード（下部）" },
        { pos: [0, 2.81, -HD + 0.04], size: [HW * 2 - 0.2, 0.62, 0.03], layer: "f1_int", label: "1F 北面 内装ボード（上部）" },
        { pos: [-3.72 * M, 2.08, -HD + 0.04], size: [0.46 * M, 0.88, 0.03], layer: "f1_int", label: "1F 北面 内装ボード" },
        { pos: [-0.97 * M, 2.08, -HD + 0.04], size: [3.14 * M, 0.88, 0.03], layer: "f1_int", label: "1F 北面 内装ボード" },
        { pos: [3.28 * M, 2.08, -HD + 0.04], size: [1.34 * M, 0.88, 0.03], layer: "f1_int", label: "1F 北面 内装ボード" },
        { pos: [-HW + 0.04, 1.85, 0], size: [0.03, 2.52, HD * 2 - 0.2], layer: "f1_int", label: "1F 西面 内装ボード" },
        // Interior partitions separating bath / wash / toilet / genkan WITH real door openings!
        { pos: [-2 * M, 1.85, -2.0 * M], size: [0.09, 2.52, 2.0 * M], layer: "f1_int", label: "浴室 間仕切り壁" },
        { pos: [-2 * M, 1.85, -0.45 * M], size: [0.09, 2.52, 1.0 * M], layer: "f1_int", label: "洗面・トイレ 間仕切り壁" },
        { pos: [-2 * M, 2.68, 0.48 * M], size: [0.09, 0.86, 0.90 * M], layer: "f1_int", label: "洗面入口 垂れ壁" },
        { pos: [-3.62 * M, 1.85, -1.0 * M], size: [0.76 * M, 2.52, 0.09], layer: "f1_int", label: "浴室/トイレ 間仕切り" },
        { pos: [-2.22 * M, 1.85, -1.0 * M], size: [0.44 * M, 2.52, 0.09], layer: "f1_int", label: "浴室入口 袖壁" },
        { pos: [-2.84 * M, 2.68, -1.0 * M], size: [0.80 * M, 0.86, 0.09], layer: "f1_int", label: "浴室入口 垂れ壁" },
        { pos: [-3.0 * M, 1.85, 0], size: [2.0 * M, 2.52, 0.09], layer: "f1_int", label: "トイレ/洗面 間仕切り" },
        { pos: [-3.62 * M, 1.85, 1.0 * M], size: [0.76 * M, 2.52, 0.09], layer: "f1_int", label: "玄関/洗面 間仕切り" },
        { pos: [-2.22 * M, 1.85, 1.0 * M], size: [0.44 * M, 2.52, 0.09], layer: "f1_int", label: "玄関ホール 袖壁" },
        { pos: [-2.84 * M, 2.68, 1.0 * M], size: [0.80 * M, 0.86, 0.09], layer: "f1_int", label: "玄関ホール 垂れ壁" },
        // 2F North wall drywall split cleanly around study window (0.5M..2.6M)
        { pos: [0, 3.86, -HD + 0.04], size: [HW * 2 - 0.2, 0.96, 0.03], layer: "f2_int", label: "2F 北面 内装ボード（下部）" },
        { pos: [0, 5.64, -HD + 0.04], size: [HW * 2 - 0.2, 0.44, 0.03], layer: "f2_int", label: "2F 北面 内装ボード（上部）" },
        { pos: [-1.72 * M, 4.88, -HD + 0.04], size: [4.44 * M, 1.12, 0.03], layer: "f2_int", label: "2F 北面 内装ボード" },
        { pos: [3.28 * M, 4.88, -HD + 0.04], size: [1.34 * M, 1.12, 0.03], layer: "f2_int", label: "2F 北面 内装ボード" },
        // 2F interior walls WITH real doorway openings!
        { pos: [-2 * M, 4.62, 1.45 * M], size: [0.09, 2.42, 2.45 * M], layer: "f2_int", label: "2F 洋室 間仕切り壁" },
        { pos: [-2 * M, 4.62, -1.35 * M], size: [0.09, 2.42, 0.55 * M], layer: "f2_int", label: "2F 洋室 間仕切り壁（北）" },
        { pos: [-2 * M, 5.45, -0.45 * M], size: [0.09, 0.76, 1.10 * M], layer: "f2_int", label: "2F 洋室入口 垂れ壁" },
        { pos: [2.15 * M, 4.62, -1 * M], size: [3.35 * M, 2.42, 0.09], layer: "f2_int", label: "主寝室/書斎 間仕切り壁" },
        { pos: [-0.08 * M, 5.45, -1 * M], size: [1.10 * M, 0.76, 0.09], layer: "f2_int", label: "書斎入口 垂れ壁" },
      ];
      for (const dw of drywallDefs) {
        addPart(s, 2, {
          pos: dw.pos, size: dw.size, tex: "drywall", uvTile: 1.4,
          layer: dw.layer, styleKey: "wall", label: dw.label, pad: 0.08,
        });
      }
    }

    // =========================================================================
    // STAGE 13: 内装床・階段・住設・家具・照明
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 3・断熱・内装・外構",
        title: "内装床・階段・家具",
        desc: "フローリングと琉球畳、13段の室内階段、キッチン・浴室・LDK家具・寝室・書斎の照明まで仕上げます！",
        completeNote: "ぬくもり溢れるインテリアが完成！",
        days: 14,
        preferredView: "f1",
        substeps: [
          { name: "床フローリング・畳", tool: "無垢材・琉球畳", spec: "右上から床色を変更可", sound: "wood", color: "#d5b082", costPer: 48000, fxColor: "#ebd2ad", popLabel: "ツヤッ", autoView: "f1" },
          { name: "室内階段（13段）", tool: "ヒノキ直階段＋手すり", spec: "1F→2F 蹴上219mm", sound: "wood", color: "#d8af78", costPer: 18000, fxColor: "#ecd0a0", popLabel: "コツッ", autoView: "f1" },
          { name: "1F キッチン・浴室・LDK", tool: "アイランドキッチン・家具", spec: "生活動線レイアウト", sound: "pop", color: "#73a697", costPer: 140000, fxColor: "#d9efe8", popLabel: "イイ感じ!", autoView: "f1" },
          { name: "2F 家具・照明器具", tool: "ベッド・書斎・照明", spec: "夜景で温かく点灯", sound: "pop", color: "#f6c465", costPer: 95000, fxColor: "#ffebb3", popLabel: "灯り!", autoView: "f2" },
        ],
      });

      // 1F Flooring zones (LDK styled + genkan tile + bath tile + tatami corner!)
      addPart(s, 0, {
        pos: [1.5 * M, Y_1F_FIN - 0.008, 0], size: [5 * M - 0.04, 0.02, 6 * M - 0.06],
        tex: "floor_oak", uvTile: 1.35, layer: "f1_int", styleKey: "floor", label: "LDK 無垢フローリング", pad: 0.06,
      });
      addPart(s, 0, {
        pos: [-3 * M, 0.375, 2 * M], size: [2 * M - 0.16, 0.03, 2 * M - 0.16],
        tex: "tile_porch", uvTile: 0.9, layer: "f1_int", label: "玄関タイル床", pad: 0.06,
      });
      addPart(s, 0, {
        pos: [-3 * M, Y_1F_FIN - 0.008, -2 * M], size: [2 * M - 0.16, 0.022, 2 * M - 0.16],
        tex: "tile_bath", uvTile: 0.85, layer: "f1_int", label: "浴室フロアタイル", pad: 0.06,
      });
      // Small Japanese tatami nook in living corner
      addPart(s, 0, {
        pos: [2.8 * M, Y_1F_FIN + 0.02, 1.85 * M], size: [1.85, 0.045, 1.85],
        tex: "tatami", uvTile: 0.925, layer: "f1_int", label: "琉球畳コーナー（2帖）", pad: 0.08,
      });
      // 2F Flooring
      addPart(s, 0, {
        pos: [1.5 * M, Y_2F_FIN - 0.008, 0], size: [5 * M - 0.06, 0.02, 6 * M - 0.06],
        tex: "floor_oak", uvTile: 1.35, layer: "f2_int", styleKey: "floor", label: "2F 主寝室・書斎フローリング", pad: 0.06,
      });
      addPart(s, 0, {
        pos: [-3 * M, Y_2F_FIN - 0.008, 0], size: [2 * M - 0.06, 0.02, 6 * M - 0.06],
        tex: "floor_oak", uvTile: 1.35, layer: "f2_int", styleKey: "floor", label: "2F 洋室フローリング", pad: 0.06,
      });

      // 13-step wooden staircase rising south -> north inside x: [-2M, -1M] + stringers & handrail
      const steps = 13;
      for (let i = 0; i < steps; i++) {
        const ty = Y_1F_FIN + ((i + 1) / steps) * (Y_2F_FIN - Y_1F_FIN);
        const tz = 1.1 * M - (i / (steps - 1)) * (2.95 * M);
        addPart(s, 1, {
          pos: [-1.5 * M, ty, tz], size: [0.82, 0.045, 0.25],
          tex: "wood_hinoki", layer: "f1_int", label: `階段踏板 ${i + 1}段目`, pad: 0.08,
        });
      }
      const stRun = 2.95 * M;
      const stRise = Y_2F_FIN - Y_1F_FIN;
      const stLen = Math.hypot(stRun, stRise);
      const stAng = Math.atan2(stRise, stRun);
      const stMidZ = (1.1 * M + (1.1 * M - stRun)) * 0.5;
      const stMidY = (Y_1F_FIN + Y_2F_FIN) * 0.5;
      for (const sxOff of [-0.36, 0.36]) {
        addPart(s, 1, {
          pos: [-1.5 * M + sxOff, stMidY - 0.06, stMidZ],
          size: [0.06, 0.14, stLen],
          rot: [stAng, 0, 0],
          tex: "wood_dark", layer: "f1_int", label: "階段ささら桁", pad: 0.05,
          groupId: "stair_structure",
        });
      }
      addPart(s, 1, {
        pos: [-1.5 * M + 0.42, stMidY + 0.85, stMidZ],
        size: [0.045, 0.045, stLen],
        rot: [stAng, 0, 0],
        tex: "wood_dark", layer: "f1_int", label: "階段手すり", pad: 0.05,
        groupId: "stair_structure",
      });

      // 1F Multi-Part Detailed Furniture, Appliances & Fixtures (grouped cleanly per assembly!)
      function addGroup(subIdx, gid, label, layer, list) {
        for (const it of list) {
          addPart(s, subIdx, {
            shape: it.shape || "box",
            pos: it.pos, size: it.size, rot: it.rot || [0, 0, 0],
            tex: it.tex || "white", color: it.color || "#ffffff",
            uvTile: it.uvTile ?? 1.2, alpha: it.alpha ?? 1.0, spec: it.spec ?? 0.1,
            styleKey: it.styleKey || null, stylePart: it.stylePart || null,
            layer, groupId: gid, label: it.label || label,
            pad: it.pad ?? 0.1, noShadow: !!it.noShadow,
            isLight: !!it.isLight, emissiveDay: it.emissiveDay || null, emissiveNight: it.emissiveNight || null,
          });
        }
      }

      // 1F Island System Kitchen (cabinet, toe-kick, quartz top, recessed sink, gooseneck faucet, 3-burner IH, kettle)
      addGroup(2, "f1_kitchen_island", "アイランドキッチン", "f1_int", [
        { pos: [1.45 * M, 0.59, -1.55 * M], size: [2.18, 0.08, 0.72], tex: "wood_dark", color: "#2c2a29" },
        { pos: [1.45 * M, 1.01, -1.55 * M], size: [2.25, 0.78, 0.80], tex: "wood_dark", color: "#5c5752" },
        { pos: [1.45 * M, 1.42, -1.55 * M], size: [2.32, 0.05, 0.90], color: "#eeece6", spec: 0.48 },
        // Sink & gooseneck chrome faucet
        { pos: [0.78 * M, 1.452, -1.55 * M], size: [0.68, 0.015, 0.44], color: "#8e969e", spec: 0.75 },
        { shape: "cylinder", pos: [0.78 * M, 1.62, -1.78 * M], size: [0.032, 0.34, 0.032], color: "#cbd4dd", spec: 0.85 },
        { pos: [0.78 * M, 1.78, -1.68 * M], size: [0.03, 0.03, 0.22], color: "#cbd4dd", spec: 0.85 },
        // 3-zone IH cooktop + kettle
        { pos: [2.05 * M, 1.452, -1.55 * M], size: [0.62, 0.016, 0.46], color: "#1d2024", spec: 0.8 },
        { shape: "cylinder", pos: [1.92 * M, 1.462, -1.48 * M], size: [0.15, 0.008, 0.15], color: "#3d4248" },
        { shape: "cylinder", pos: [2.18 * M, 1.462, -1.48 * M], size: [0.15, 0.008, 0.15], color: "#3d4248" },
        { shape: "sphere", pos: [1.92 * M, 1.54, -1.48 * M], size: [0.16, 0.14, 0.16], color: "#c9cfd6", spec: 0.75 },
        // Range hood & vertical flue
        { pos: [2.05 * M, 2.38, -1.55 * M], size: [0.80, 0.10, 0.56], color: "#d7dce0", spec: 0.5 },
        { pos: [2.05 * M, 2.74, -1.55 * M], size: [0.24, 0.65, 0.22], color: "#c5cbd1", spec: 0.45 },
      ]);
      // Back Cupboard + Steam Oven + Espresso Machine + French-door Refrigerator
      addGroup(2, "f1_cupboard", "背面カップボード・家電", "f1_int", [
        { pos: [1.55 * M, 0.98, -2.62 * M], size: [2.05, 0.84, 0.48], tex: "wood_dark", color: "#5c5752" },
        { pos: [1.55 * M, 1.42, -2.62 * M], size: [2.08, 0.04, 0.52], color: "#eeece6", spec: 0.42 },
        { pos: [1.0 * M, 1.62, -2.62 * M], size: [0.46, 0.34, 0.36], color: "#2d3035", spec: 0.4 }, // microwave
        { pos: [1.55 * M, 1.56, -2.62 * M], size: [0.24, 0.24, 0.22], color: "#c44d35", spec: 0.4 }, // espresso
        { pos: [1.55 * M, 2.35, -2.72 * M], size: [2.05, 0.48, 0.34], tex: "wood_cedar" },
        // French-door fridge
        { pos: [3.22 * M, 1.48, -2.52 * M], size: [0.76, 1.84, 0.68], color: "#d8dee4", spec: 0.55 },
        { pos: [3.22 * M, 1.72, -2.17 * M], size: [0.015, 0.95, 0.02], color: "#78808a" },
        { pos: [3.14 * M, 1.72, -2.16 * M], size: [0.025, 0.34, 0.03], color: "#98a2ac", spec: 0.7 },
        { pos: [3.30 * M, 1.72, -2.16 * M], size: [0.025, 0.34, 0.03], color: "#98a2ac", spec: 0.7 },
      ]);

      // Dining Table + Sculpted 4-leg Chairs + Vase Centerpiece
      function addChair(gid, cx, cz, yaw) {
        const list = [
          { pos: [cx, 0.98, cz], size: [0.44, 0.055, 0.42], tex: "wood_hinoki", rot: [0, yaw, 0] },
          { pos: [cx, 0.99, cz], size: [0.40, 0.04, 0.38], color: "#c6beb2", styleKey: "decor", stylePart: "sofa", rot: [0, yaw, 0] },
        ];
        const bx = cx - Math.sin(yaw) * 0.19;
        const bz = cz - Math.cos(yaw) * 0.19;
        list.push({ pos: [bx, 1.24, bz], size: [0.42, 0.32, 0.045], tex: "wood_hinoki", rot: [0, yaw, 0] });
        for (const [lx, lz] of [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]]) {
          const rx = cx + lx * Math.cos(yaw) + lz * Math.sin(yaw);
          const rz = cz - lx * Math.sin(yaw) + lz * Math.cos(yaw);
          list.push({ pos: [rx, 0.76, rz], size: [0.04, 0.42, 0.04], tex: "wood_dark", rot: [0, yaw, 0] });
        }
        addGroup(2, gid, "ダイニングチェア", "f1_int", list);
      }
      addGroup(2, "f1_dining_table", "ダイニングテーブル", "f1_int", [
        { pos: [2.5 * M, 1.28, -0.05 * M], size: [1.58, 0.055, 0.88], tex: "wood_cedar" },
        { pos: [1.88 * M, 0.91, -0.35 * M], size: [0.06, 0.72, 0.06], tex: "wood_dark" },
        { pos: [1.88 * M, 0.91, 0.25 * M], size: [0.06, 0.72, 0.06], tex: "wood_dark" },
        { pos: [3.12 * M, 0.91, -0.35 * M], size: [0.06, 0.72, 0.06], tex: "wood_dark" },
        { pos: [3.12 * M, 0.91, 0.25 * M], size: [0.06, 0.72, 0.06], tex: "wood_dark" },
        // Ceramic vase + greenery
        { shape: "cylinder", pos: [2.5 * M, 1.39, -0.05 * M], size: [0.12, 0.18, 0.12], color: "#ebe6dc", spec: 0.45 },
        { shape: "sphere", pos: [2.5 * M, 1.54, -0.05 * M], size: [0.22, 0.20, 0.22], tex: "grass", color: "#80b266" },
      ]);
      addChair("f1_chair_1", 2.18 * M, -0.64 * M, 0);
      addChair("f1_chair_2", 2.82 * M, -0.64 * M, 0);
      addChair("f1_chair_3", 2.18 * M, 0.54 * M, Math.PI);
      addChair("f1_chair_4", 2.82 * M, 0.54 * M, Math.PI);

      // Living L-Shaped Sofa + Throw Pillows + Woven Rug + Coffee Table + Books/Mug
      addGroup(2, "f1_living_sofa", "L字ソファ・ラグ", "f1_int", [
        { pos: [0.58 * M, 0.568, 1.48 * M], size: [2.25, 0.02, 1.72], tex: "rug_woven", uvTile: 1.1, styleKey: "decor", stylePart: "rug" },
        // Sofa base wood frame
        { pos: [0.55 * M, 0.65, 0.92 * M], size: [2.04, 0.14, 0.84], tex: "wood_dark" },
        // Cushions + chaise arm
        { pos: [0.55 * M, 0.84, 0.92 * M], size: [1.96, 0.26, 0.78], color: "#6c807c", styleKey: "decor", stylePart: "sofa" },
        { pos: [-0.22 * M, 0.84, 1.45 * M], size: [0.68, 0.26, 0.82], color: "#6c807c", styleKey: "decor", stylePart: "sofa" },
        { pos: [0.55 * M, 1.16, 0.62 * M], size: [1.96, 0.42, 0.20], color: "#5e726e", styleKey: "decor", stylePart: "sofaBack" },
        { pos: [-0.38 * M, 1.02, 0.94 * M], size: [0.18, 0.34, 0.80], color: "#5e726e", styleKey: "decor", stylePart: "sofaBack" },
        { pos: [1.48 * M, 1.02, 0.94 * M], size: [0.18, 0.34, 0.80], color: "#5e726e", styleKey: "decor", stylePart: "sofaBack" },
        // Accent throw pillows
        { pos: [-0.15 * M, 1.08, 0.84 * M], size: [0.34, 0.30, 0.12], rot: [-0.2, 0.3, 0], color: "#e8cf9b", styleKey: "decor", stylePart: "pillow" },
        { pos: [1.22 * M, 1.08, 0.84 * M], size: [0.34, 0.30, 0.12], rot: [-0.2, -0.25, 0], color: "#e8cf9b", styleKey: "decor", stylePart: "pillow" },
        // Coffee table + book + mug
        { pos: [0.72 * M, 0.92, 1.72 * M], size: [1.06, 0.05, 0.56], tex: "wood_cedar" },
        { pos: [0.28 * M, 0.74, 1.72 * M], size: [0.04, 0.34, 0.46], tex: "wood_dark" },
        { pos: [1.16 * M, 0.74, 1.72 * M], size: [0.04, 0.34, 0.46], tex: "wood_dark" },
        { pos: [0.55 * M, 0.96, 1.68 * M], size: [0.22, 0.03, 0.17], color: "#3c658a" },
        { shape: "cylinder", pos: [0.92 * M, 0.985, 1.76 * M], size: [0.07, 0.08, 0.07], color: "#f7f4ee" },
      ]);

      // TV Console + 55" OLED TV (ambient landscape screen!) + Potted Indoor Plant + Tatami Zashiki Table
      addGroup(2, "f1_tv_unit", "テレビボード・55型OLED", "f1_int", [
        { pos: [0.68 * M, 0.76, 2.52 * M], size: [1.72, 0.42, 0.38], tex: "wood_dark" },
        { pos: [0.68 * M, 0.99, 2.52 * M], size: [1.76, 0.04, 0.42], tex: "wood_cedar" },
        { pos: [0.68 * M, 1.44, 2.58 * M], size: [1.34, 0.76, 0.05], color: "#1d2024", spec: 0.75 },
        { pos: [0.68 * M, 1.44, 2.548 * M], size: [1.26, 0.68, 0.01], tex: "tv_screen", uvTile: 1.3, worldUV: false, spec: 0.4 },
        // Small potted fiddle-leaf plant
        { shape: "cylinder", pos: [-0.45 * M, 0.78, 2.48 * M], size: [0.28, 0.42, 0.28], color: "#ebe6dc" },
        { shape: "cylinder", pos: [-0.45 * M, 1.24, 2.48 * M], size: [0.05, 0.56, 0.05], tex: "wood_dark" },
        { shape: "sphere", pos: [-0.45 * M, 1.62, 2.48 * M], size: [0.58, 0.52, 0.58], tex: "grass", color: "#5e9e4c" },
        // Zashiki table + 2 zabuton on tatami corner
        { pos: [2.8 * M, 0.88, 1.85 * M], size: [0.85, 0.05, 0.62], tex: "wood_dark" },
        { pos: [2.48 * M, 0.72, 1.85 * M], size: [0.05, 0.28, 0.50], tex: "wood_dark" },
        { pos: [3.12 * M, 0.72, 1.85 * M], size: [0.05, 0.28, 0.50], tex: "wood_dark" },
        { pos: [2.8 * M, 0.63, 1.38 * M], size: [0.44, 0.07, 0.44], color: "#5e7868", styleKey: "decor", stylePart: "sofa" },
        { pos: [2.8 * M, 0.63, 2.32 * M], size: [0.44, 0.07, 0.44], color: "#5e7868", styleKey: "decor", stylePart: "sofa" },
      ]);

      // Air Conditioner on north kitchen/living wall + Sheer curtains on south slider!
      addGroup(2, "f1_ac_curtain", "エアコン・カーテン", "f1_int", [
        { pos: [2.8 * M, 2.75, -HD + 0.20], size: [0.88, 0.28, 0.24], color: "#f6f7f8", spec: 0.35 },
        { pos: [2.8 * M, 2.63, -HD + 0.26], size: [0.80, 0.04, 0.14], color: "#2d3035" },
        // Curtain drapes framing sliding glass door
        { pos: [0.35 * M, 1.62, HD - 0.10], size: [0.28, 2.08, 0.10], color: "#f3eee4", alpha: 0.78, noShadow: true },
        { pos: [3.25 * M, 1.62, HD - 0.10], size: [0.28, 2.08, 0.10], color: "#f3eee4", alpha: 0.78, noShadow: true },
      ]);

      // Realistic Wet Room Fixtures (Unit Bath w/ water & shower bar, Vanity + Drum Washer, Tankless Toilet, Genkan Cabinet)
      addGroup(2, "f1_unit_bath", "ユニットバス・シャワー", "f1_int", [
        { pos: [-3.1 * M, 0.84, -2.25 * M], size: [1.58, 0.56, 0.84], color: "#f2f7f9", spec: 0.55 },
        { pos: [-3.1 * M, 1.07, -2.25 * M], size: [1.42, 0.06, 0.68], color: "#7cc2d9", alpha: 0.65, spec: 0.85, noShadow: true },
        { shape: "cylinder", pos: [-3.82 * M, 1.56, -2.25 * M], size: [0.03, 1.15, 0.03], color: "#cbd4dd", spec: 0.85 },
        { pos: [-3.74 * M, 2.05, -2.25 * M], size: [0.16, 0.06, 0.08], color: "#dce2e8", spec: 0.8 },
        { pos: [-3.1 * M, 1.48, -2.68 * M], size: [0.95, 0.65, 0.03], color: "#b6ccd8", spec: 0.85 },
      ]);
      addGroup(2, "f1_wash_toilet", "洗面化粧台・ドラム洗濯機・トイレ", "f1_int", [
        // Vanity + mirror
        { pos: [-3.22 * M, 0.96, 0.52 * M], size: [0.84, 0.82, 0.50], tex: "wood_dark" },
        { pos: [-3.22 * M, 1.38, 0.52 * M], size: [0.86, 0.04, 0.52], color: "#f5f7f8", spec: 0.55 },
        { pos: [-3.58 * M, 1.78, 0.52 * M], size: [0.04, 0.72, 0.72], color: "#c2d8e4", spec: 0.88 },
        // Front-load drum washing machine
        { pos: [-2.48 * M, 1.04, 0.52 * M], size: [0.62, 0.98, 0.60], color: "#edf1f4", spec: 0.45 },
        { shape: "cylinder", pos: [-2.48 * M, 1.02, 0.83 * M], rot: [Math.PI * 0.5, 0, 0], size: [0.42, 0.04, 0.42], color: "#2d353e", spec: 0.8 },
        // Tankless toilet (ネオレスト調)
        { pos: [-3.25 * M, 0.80, -0.52 * M], size: [0.40, 0.44, 0.56], color: "#f7f9fa", spec: 0.55 },
        { pos: [-3.25 * M, 1.04, -0.56 * M], size: [0.38, 0.06, 0.48], color: "#ffffff", spec: 0.65 },
        { pos: [-3.52 * M, 0.98, -0.52 * M], size: [0.18, 0.14, 0.36], color: "#f0f4f7" },
      ]);
      addGroup(2, "f1_genkan_cabinet", "玄関下駄箱・姿見・傘立て", "f1_int", [
        { pos: [-3.65 * M, 1.24, 2.0 * M], size: [0.36, 1.65, 1.28], tex: "wood_cedar" },
        { pos: [-3.46 * M, 1.48, 2.25 * M], size: [0.02, 1.15, 0.38], color: "#c8dbe6", spec: 0.88 },
        { shape: "cylinder", pos: [-3.6 * M, 0.62, 1.22 * M], size: [0.22, 0.48, 0.22], color: "#4a4e54", spec: 0.4 },
      ]);

      // 1F Warm pendant lights
      for (const [idx, lp] of [[2.5 * M, 2.18, -0.05 * M], [0.65 * M, 2.48, 1.48 * M]].entries()) {
        addGroup(2, `f1_pendant_${idx}`, "ペンダントライト", "f1_int", [
          { shape: "cylinder", pos: [lp[0], lp[1] + 0.36, lp[2]], size: [0.02, 0.52, 0.02], color: "#2d3035" },
          { shape: "cone", pos: [lp[0], lp[1] + 0.08, lp[2]], size: [0.36, 0.16, 0.36], color: idx === 0 ? "#4a535a" : "#e5d9c5" },
          { shape: "sphere", pos: lp, size: [0.22, 0.20, 0.22], color: "#fff3cc", isLight: true, emissiveDay: [0.25, 0.20, 0.08], emissiveNight: [1.0, 0.82, 0.45] },
        ]);
      }

      // 2F Multi-Part Detailed Furniture: Master Bed + Nightstands/Lamps, Study PC/Swivel Chair/Bookshelf, Kids Room
      addGroup(3, "f2_master_bed", "主寝室 ダブルベッド・サイド灯", "f2_int", [
        { pos: [1.85 * M, 3.60, 1.3 * M], size: [1.88, 0.26, 2.08], tex: "wood_dark" },
        { pos: [1.85 * M, 4.18, 0.30 * M], size: [1.92, 0.96, 0.10], tex: "wood_cedar" },
        { pos: [1.85 * M, 3.84, 1.32 * M], size: [1.74, 0.22, 1.94], color: "#f3efe6" },
        { pos: [1.85 * M, 3.96, 1.66 * M], size: [1.78, 0.14, 1.24], color: "#68889a", styleKey: "decor", stylePart: "quilt" },
        { pos: [1.85 * M, 4.02, 2.02 * M], size: [1.80, 0.08, 0.42], color: "#e8cf9b", styleKey: "decor", stylePart: "pillow" },
        { pos: [1.42 * M, 4.02, 0.62 * M], size: [0.60, 0.14, 0.36], color: "#ffffff" },
        { pos: [2.28 * M, 4.02, 0.62 * M], size: [0.60, 0.14, 0.36], color: "#ffffff" },
        // Dual nightstands + warm lamps
        { pos: [0.58 * M, 3.66, 0.56 * M], size: [0.42, 0.48, 0.42], tex: "wood_dark" },
        { pos: [3.12 * M, 3.66, 0.56 * M], size: [0.42, 0.48, 0.42], tex: "wood_dark" },
        { shape: "cylinder", pos: [0.58 * M, 4.08, 0.56 * M], size: [0.22, 0.24, 0.22], color: "#fff0c2", isLight: true, emissiveDay: [0.2, 0.16, 0.05], emissiveNight: [1.0, 0.78, 0.38] },
        { shape: "cylinder", pos: [3.12 * M, 4.08, 0.56 * M], size: [0.22, 0.24, 0.22], color: "#fff0c2", isLight: true, emissiveDay: [0.2, 0.16, 0.05], emissiveNight: [1.0, 0.78, 0.38] },
        // Wardrobe closet
        { pos: [3.42 * M, 4.42, 1.55 * M], size: [0.58, 2.02, 1.65], tex: "wood_oak" },
      ]);

      addGroup(3, "f2_study_desk", "書斎デスク・PCモニター・本棚", "f2_int", [
        { pos: [1.55 * M, 4.14, -2.25 * M], size: [1.68, 0.055, 0.74], tex: "wood_cedar" },
        { pos: [0.85 * M, 3.76, -2.25 * M], size: [0.06, 0.74, 0.66], tex: "wood_dark" },
        { pos: [2.25 * M, 3.76, -2.25 * M], size: [0.34, 0.74, 0.66], tex: "wood_dark" },
        // Ultrawide monitor + stand + keyboard
        { pos: [1.55 * M, 4.24, -2.42 * M], size: [0.16, 0.16, 0.12], color: "#2d3035" },
        { pos: [1.55 * M, 4.48, -2.44 * M], size: [0.84, 0.38, 0.035], color: "#1d2228", spec: 0.7 },
        { pos: [1.55 * M, 4.18, -2.18 * M], size: [0.42, 0.02, 0.14], color: "#cfd4d8" },
        // Desk lamp
        { shape: "cylinder", pos: [0.95 * M, 4.44, -2.35 * M], size: [0.04, 0.44, 0.04], color: "#2d3035" },
        { shape: "sphere", pos: [0.98 * M, 4.66, -2.25 * M], size: [0.20, 0.14, 0.20], color: "#fff1c0", isLight: true, emissiveDay: [0.2, 0.16, 0.05], emissiveNight: [1.0, 0.80, 0.40] },
        // Swivel chair
        { shape: "cylinder", pos: [1.55 * M, 3.60, -1.62 * M], size: [0.06, 0.38, 0.06], color: "#2d3035" },
        { pos: [1.55 * M, 3.82, -1.62 * M], size: [0.48, 0.08, 0.48], color: "#4d5966" },
        { pos: [1.55 * M, 4.12, -1.42 * M], size: [0.44, 0.56, 0.08], color: "#4d5966" },
        // Loaded colorful bookshelf
        { pos: [3.35 * M, 4.45, -2.0 * M], size: [0.40, 2.08, 1.32], tex: "wood_dark" },
        { pos: [3.14 * M, 4.45, -2.0 * M], size: [0.03, 1.94, 1.22], tex: "bookshelf_spines", uvTile: 1.2, worldUV: false },
      ]);

      addGroup(3, "f2_kids_room", "2F 洋室・ベッド・学習机", "f2_int", [
        { pos: [-3.05 * M, 3.64, -1.35 * M], size: [1.16, 0.32, 1.96], tex: "wood_hinoki" },
        { pos: [-3.05 * M, 4.02, -2.28 * M], size: [1.18, 0.68, 0.08], tex: "wood_hinoki" },
        { pos: [-3.05 * M, 3.88, -1.32 * M], size: [1.08, 0.20, 1.82], color: "#f6f2ea" },
        { pos: [-3.05 * M, 3.96, -1.06 * M], size: [1.10, 0.14, 1.24], color: "#d68c74", styleKey: "decor", stylePart: "quilt" },
        { pos: [-3.05 * M, 4.02, -1.96 * M], size: [0.54, 0.12, 0.32], color: "#ffffff" },
        // Study desk + chair
        { pos: [-3.05 * M, 4.12, 1.95 * M], size: [1.22, 0.055, 0.64], tex: "wood_hinoki" },
        { pos: [-3.52 * M, 3.75, 1.95 * M], size: [0.06, 0.72, 0.56], tex: "wood_dark" },
        { pos: [-2.58 * M, 3.75, 1.95 * M], size: [0.06, 0.72, 0.56], tex: "wood_dark" },
        { pos: [-3.05 * M, 3.80, 1.38 * M], size: [0.42, 0.06, 0.42], tex: "wood_cedar" },
        { pos: [-3.05 * M, 4.04, 1.18 * M], size: [0.40, 0.38, 0.05], tex: "wood_cedar" },
      ]);

      // 2F warm ceiling lights
      for (const [idx, lp] of [[1.85 * M, 5.42, 1.2 * M], [-3.05 * M, 5.42, 0.3 * M]].entries()) {
        addPart(s, 3, {
          shape: "cylinder", pos: lp, size: [0.42, 0.10, 0.42], tex: "white", color: "#fff3cc",
          layer: "f2_int", label: "シーリング照明", isLight: true,
          emissiveDay: [0.22, 0.18, 0.06], emissiveNight: [1.0, 0.80, 0.42], pad: 0.18,
          groupId: `f2_ceil_light_${idx}`,
        });
      }
    }

    // =========================================================================
    // STAGE 14: 外構・ウッドデッキ・植栽・完成検査！
    // =========================================================================
    {
      const s = addStage({
        phase: "PHASE 3・断熱・内装・外構",
        title: "外構・植栽・完成照明",
        desc: "ウッドデッキとタイルポーチ、木製フェンス、シンボルツリー、ソーラー灯を仕上げて堂々の引き渡しへ！",
        completeNote: "🏡 すべての工程が完了しました！お疲れさまです！",
        days: 8,
        preferredView: "full",
        substeps: [
          { name: "ポーチ・ウッドデッキ", tool: "タイル・天然木デッキ", spec: "リビング連動テラス", sound: "wood", color: "#a96d3f", costPer: 95000, fxColor: "#d9a273", popLabel: "完成!" },
          { name: "アプローチ・門柱・柵", tool: "木製フェンス・ポスト", spec: "外周プライバシー確保", sound: "stake", color: "#8c613c", costPer: 42000, fxColor: "#cfa37c", popLabel: "トントン" },
          { name: "シンボルツリー・照明", tool: "樹種選択可・庭園灯", spec: "夕暮れで温かく点灯", sound: "pop", color: "#4e8a42", costPer: 36000, fxColor: "#b8e09e", popLabel: "癒やし!" },
        ],
      });

      // Entrance porch tile + wide steps
      addPart(s, 0, {
        pos: [-2.95 * M, 0.22, HD + 0.65], size: [2.25 * M, 0.44, 1.32],
        tex: "tile_porch", uvTile: 0.9, layer: "ext", label: "玄関タイルポーチ", pad: 0.08,
      });
      addPart(s, 0, {
        pos: [-2.95 * M, 0.11, HD + 1.48], size: [2.25 * M, 0.22, 0.42],
        tex: "tile_porch", uvTile: 0.9, layer: "ext", label: "玄関ステップ", pad: 0.08,
      });
      // Warm cedar wood deck outside sliding terrace door
      addPart(s, 0, {
        pos: [1.85 * M, 0.42, HD + 0.92], size: [4.2 * M, 0.12, 1.84],
        tex: "deck_wood", uvTile: 1.0, layer: "ext", label: "南側 ウッドデッキ", pad: 0.1,
      });
      for (const [lx, lz] of [[0, HD + 1.7], [3.6 * M, HD + 1.7], [1.8 * M, HD + 1.7]]) {
        addPart(s, 0, {
          pos: [lx, 0.18, lz], size: [0.12, 0.36, 0.12],
          tex: "wood_dark", layer: "ext", label: "デッキ束柱", pad: 0.06,
        });
      }
      addPart(s, 0, {
        pos: [1.85 * M, 0.19, HD + 2.0], size: [1.45, 0.22, 0.36],
        tex: "deck_wood", layer: "ext", label: "デッキ踏み段", pad: 0.08,
      });
      // Sculpted slatted outdoor deck chairs + table + coffee cups (no flat white cubes!)
      addPart(s, 0, { pos: [1.2 * M, 0.84, HD + 1.05], size: [0.68, 0.05, 0.68], tex: "wood_cedar", layer: "ext", label: "ガーデンテーブル", groupId: "ext_deck_set", pad: 0.1 });
      addPart(s, 0, { shape: "cylinder", pos: [1.2 * M, 0.65, HD + 1.05], size: [0.08, 0.38, 0.08], tex: "wood_dark", layer: "ext", label: "テーブル脚", groupId: "ext_deck_set", pad: 0.05 });
      addPart(s, 0, { shape: "cylinder", pos: [1.06 * M, 0.90, HD + 1.00], size: [0.075, 0.075, 0.075], tex: "white", color: "#f6f2ea", layer: "ext", label: "マグカップ", groupId: "ext_deck_set", pad: 0.04 });
      addPart(s, 0, { shape: "cylinder", pos: [1.34 * M, 0.90, HD + 1.12], size: [0.075, 0.075, 0.075], tex: "white", color: "#c94c2e", layer: "ext", label: "マグカップ", groupId: "ext_deck_set", pad: 0.04 });
      for (const [cx, dir, gid] of [[0.48 * M, 1, "ext_chair_l"], [1.92 * M, -1, "ext_chair_r"]]) {
        addPart(s, 0, { pos: [cx, 0.72, HD + 1.05], size: [0.46, 0.05, 0.48], tex: "wood_cedar", layer: "ext", label: "ウッドテラスチェア", groupId: gid, pad: 0.08 });
        addPart(s, 0, { pos: [cx, 0.76, HD + 1.05], size: [0.40, 0.05, 0.42], tex: "white", color: "#dcd6cb", styleKey: "decor", stylePart: "rug", layer: "ext", label: "チェアクッション", groupId: gid, pad: 0.06 });
        addPart(s, 0, { pos: [cx - dir * 0.20, 0.98, HD + 1.05], size: [0.055, 0.48, 0.46], rot: [0, 0, dir * 0.16], tex: "wood_cedar", layer: "ext", label: "チェア背もたれ", groupId: gid, pad: 0.06 });
        for (const [lx, lz] of [[-0.18, -0.19], [0.18, -0.19], [-0.18, 0.19], [0.18, 0.19]]) {
          addPart(s, 0, { pos: [cx + lx, 0.59, HD + 1.05 + lz], size: [0.045, 0.26, 0.045], tex: "wood_dark", layer: "ext", label: "チェア脚", groupId: gid, pad: 0.04 });
        }
      }
      // Real Japanese outdoor utilities: EcoCute heat pump tank (NW), AC outdoor unit (E), EV wall charger & Downspouts!
      addPart(s, 1, { pos: [-HW - 0.52, 0.92, -1.75 * M], size: [0.64, 1.84, 0.72], tex: "white", color: "#e8edf0", spec: 0.35, layer: "ext", label: "エコキュート貯湯タンク", groupId: "ext_ecocute", pad: 0.12 });
      addPart(s, 1, { pos: [-HW - 0.52, 0.34, -0.82 * M], size: [0.36, 0.62, 0.78], tex: "white", color: "#dde3e7", spec: 0.3, layer: "ext", label: "ヒートポンプユニット", groupId: "ext_ecocute", pad: 0.1 });
      addPart(s, 1, { pos: [HW + 0.42, 0.38, -1.55 * M], size: [0.36, 0.62, 0.82], tex: "white", color: "#eaeef0", spec: 0.3, layer: "ext", label: "エアコン室外機", groupId: "ext_ac_unit", pad: 0.1 });
      addPart(s, 1, { shape: "cylinder", pos: [HW + 0.60, 0.40, -1.55 * M], rot: [0, 0, Math.PI * 0.5], size: [0.46, 0.04, 0.46], tex: "white", color: "#2d3238", layer: "ext", label: "室外機ファン", groupId: "ext_ac_unit", pad: 0.05 });
      // EV charger box beside parking pad
      addPart(s, 1, { pos: [HW + 0.18, 1.15, HD - 0.35], size: [0.16, 0.42, 0.24], tex: "white", color: "#cfd6dc", spec: 0.45, layer: "ext", label: "EV普通充電コンセント", groupId: "ext_ev_box", pad: 0.1 });
      // Vertical rain downspouts (竪樋) + rainwater drainage traps (雨水桝)
      for (const [dx, dz] of [[-HW - 0.14, HD + 0.14], [HW + 0.14, HD + 0.14], [-HW - 0.14, -HD - 0.14], [HW + 0.14, -HD - 0.14]]) {
        addPart(s, 1, { shape: "cylinder", pos: [dx, 2.95, dz], size: [0.065, 5.9, 0.065], tex: "white", color: "#2d3035", spec: 0.35, layer: "ext", label: "竪樋（雨どい）", groupId: "ext_downspouts", pad: 0.06 });
        addPart(s, 1, { shape: "cylinder", pos: [dx, 0.03, dz], size: [0.24, 0.06, 0.24], tex: "concrete_dry", color: "#9da09c", layer: "ext", label: "雨水桝（うすいます）", groupId: "ext_downspouts", pad: 0.05 });
      }

      // Stepping stones approach + wooden gatepost & mailbox + privacy fence
      for (let i = 0; i < 4; i++) {
        addPart(s, 1, {
          pos: [-2.95 * M + (i % 2) * 0.14, 0.025, HD + 2.05 + i * 0.62],
          size: [0.78, 0.05, 0.42], tex: "tile_porch", color: "#d5cec2", layer: "ext", label: "アプローチ敷石", pad: 0.1,
        });
      }
      // Functional gatepost (門柱) + mailbox
      addPart(s, 1, { pos: [-3.9 * M, 0.68, HD + 2.45], size: [0.46, 1.36, 0.18], tex: "wood_dark", layer: "ext", label: "機能門柱・表札", pad: 0.14 });
      addPart(s, 1, { pos: [-3.9 * M, 0.92, HD + 2.57], size: [0.34, 0.24, 0.10], tex: "white", color: "#c64b33", spec: 0.3, layer: "ext", label: "ポスト（郵便受け）", pad: 0.1 });
      // Back & side wooden privacy fences
      const fDefs = [
        { pos: [0, 0.72, -HD - 1.95], size: [12.4, 1.44, 0.09], label: "北側 木製フェンス" },
        { pos: [HW + 2.55, 0.72, -0.2], size: [0.09, 1.44, 9.2], label: "東側 木製フェンス" },
        { pos: [-HW - 2.35, 0.72, -1.6], size: [0.09, 1.44, 6.4], label: "西側 木製フェンス" },
      ];
      for (const fd of fDefs) {
        addPart(s, 1, { pos: fd.pos, size: fd.size, tex: "wood_cedar", uvTile: 1.2, layer: "ext", label: fd.label, pad: 0.1 });
      }

      // Symbol tree (selectable maple/green/sakura!) placed beside deck overlooking living room, clear of parking pad!
      addPart(s, 2, { shape: "cylinder", pos: [HW + 1.35, 1.2, 1.85], size: [0.22, 2.4, 0.22], tex: "wood_dark", layer: "ext", label: "シンボルツリー幹", pad: 0.14 });
      addPart(s, 2, { shape: "sphere", pos: [HW + 1.35, 2.75, 1.85], size: [1.85, 1.55, 1.85], tex: "white", color: "#c94c2e", styleKey: "tree", stylePart: "main", layer: "ext", label: "シンボルツリー葉冠", pad: 0.18 });
      addPart(s, 2, { shape: "sphere", pos: [HW + 0.78, 2.35, 1.55], size: [1.18, 1.0, 1.18], tex: "white", color: "#d96d32", styleKey: "tree", stylePart: "alt", layer: "ext", label: "シンボルツリー枝葉", pad: 0.1 });
      addPart(s, 2, { shape: "sphere", pos: [HW + 1.82, 2.45, 2.15], size: [1.05, 0.92, 1.05], tex: "white", color: "#d96d32", styleKey: "tree", stylePart: "alt", layer: "ext", label: "シンボルツリー枝葉", pad: 0.1 });

      // Shrubs along deck & entrance
      for (const [bx, bz, s_] of [[-1.35 * M, HD + 1.75, 0.72], [4.1 * M, HD + 1.05, 0.65], [4.25 * M, HD + 0.25, 0.58], [-4.25 * M, HD + 1.95, 0.62]]) {
        addPart(s, 2, { shape: "sphere", pos: [bx, s_ * 0.42, bz], size: [s_ * 1.25, s_ * 0.82, s_ * 1.1], tex: "grass", color: "#80b266", layer: "ext", label: "低木・植栽", pad: 0.12 });
      }
      // Warm garden solar lanterns
      for (const [lx, lz] of [[-2.05 * M, HD + 2.35], [-3.75 * M, HD + 3.45], [0.05 * M, HD + 2.15], [3.65 * M, HD + 2.15]]) {
        addPart(s, 2, { shape: "cylinder", pos: [lx, 0.30, lz], size: [0.08, 0.60, 0.08], tex: "white", color: "#2d3035", layer: "ext", label: "庭園ソーラー灯", pad: 0.18 });
        addPart(s, 2, {
          shape: "sphere", pos: [lx, 0.64, lz], size: [0.18, 0.18, 0.18], tex: "white", color: "#ffe7a8",
          isLight: true, emissiveDay: [0.15, 0.12, 0.04], emissiveNight: [1.0, 0.76, 0.35],
          layer: "ext", label: "ソーラー灯ランプ", pad: 0.14,
        });
      }
    }

    const bp = {
      M, HW, HD, SLAB_HW, SLAB_HD, PIT_HW, PIT_HD, DIG_COLS, DIG_ROWS, CELL_W, CELL_D,
      Y_DIG, Y_GRAVEL_TOP, Y_SLAB_TOP, Y_STEM_TOP, Y_SILL_TOP, Y_1F_SUB, Y_1F_FIN, Y_2F_FIN, Y_EAVE_TOP, RIDGE_Y,
      stages,
      parts,
      partMap: Object.fromEntries(parts.map((p) => [p.id, p])),
      styleOptions: STYLE_OPTIONS,
      decorCatalog: DECOR_CATALOG,
      getStyleItem,
      getPartSpec,
    };
    return window.applyPlanExtras ? window.applyPlanExtras(bp, plan) : bp;
  }

  window.buildBlueprints = buildBlueprints;
})();
