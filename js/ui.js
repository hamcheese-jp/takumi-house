// HUD, tooltips, toolbars, Inspector spec card, Diagnostics/Estimate modal & dimension overlays
(function () {
  class GameUI {
    constructor(bp, callbacks) {
      this.bp = bp;
      this.cb = callbacks;
      this.bannerTimer = null;
      // Start style customizer collapsed on narrow/mobile screens so the 3D house stays large & unobstructed
      this.styleCollapsed = window.innerWidth <= 760;

      this.$ = (id) => document.getElementById(id);
      this._bindEvents();
      this._renderDecorCatalog();
      if (this.styleCollapsed) {
        this.$("style-body").classList.add("hidden");
        this.$("btn-style-toggle").textContent = "+";
      }
    }

    _bindEvents() {
      this.$("btn-start-new").addEventListener("click", () => this.cb.onStartNew());
      this.$("btn-start-continue").addEventListener("click", () => this.cb.onContinue());
      this.$("btn-focus-next").addEventListener("click", () => this.cb.onFocusNext());
      this.$("btn-guide-open").addEventListener("click", () => this.openGuide());
      this.$("btn-guide-close").addEventListener("click", () => this.closeGuide());
      this.$("guide-backdrop").addEventListener("click", (e) => {
        if (e.target.id === "guide-backdrop") this.closeGuide();
      });
      this.$("btn-auto-step").addEventListener("click", () => {
        this.closeGuide();
        this.cb.onAutoStep();
      });
      this.$("btn-timing-hit").addEventListener("click", () => this.cb.onTimingHit());
      this.$("btn-timing-cancel").addEventListener("click", () => this.cb.onTimingCancel());
      this.$("btn-event-ok").addEventListener("click", () => this.closeEvent());
      this.$("btn-replan").addEventListener("click", () => {
        this.closeSettings();
        this.cb.onOpenPlanning();
      });
      this.$("btn-open-town").addEventListener("click", () => this.cb.onOpenTown());
      this.$("btn-open-town-settings").addEventListener("click", () => {
        this.closeSettings();
        this.cb.onOpenTown();
      });
      this._initTownModal();
      this._initPlanStudio();
      this.$("btn-blueprint-drawer").addEventListener("click", () => this.openSchedule());
      this.$("btn-drawer-close").addEventListener("click", () => this.closeSchedule());
      this.$("drawer-backdrop").addEventListener("click", (e) => {
        if (e.target.id === "drawer-backdrop") this.closeSchedule();
      });

      this.$("btn-audio").addEventListener("click", () => this.cb.onToggleAudio());
      this.$("btn-modal-audio").addEventListener("click", () => this.cb.onToggleAudio());
      this.$("btn-modal-guides").addEventListener("click", () => this.cb.onToggleGuides());
      this._initPwaInstall();
      this.$("btn-camera-reset").addEventListener("click", () => this.cb.onResetCamera());
      this.$("btn-screenshot").addEventListener("click", () => this.cb.onScreenshot());
      this.$("btn-settings").addEventListener("click", () => this.openSettings());
      this.$("btn-settings-close").addEventListener("click", () => this.closeSettings());
      this.$("settings-backdrop").addEventListener("click", (e) => {
        if (e.target.id === "settings-backdrop") this.closeSettings();
      });

      this.$("btn-reset-ask").addEventListener("click", () => {
        this.$("btn-reset-ask").classList.add("hidden");
        this.$("reset-confirm-group").classList.remove("hidden");
      });
      this.$("btn-reset-cancel").addEventListener("click", () => {
        this.$("reset-confirm-group").classList.add("hidden");
        this.$("btn-reset-ask").classList.remove("hidden");
      });
      this.$("btn-reset-confirm").addEventListener("click", () => {
        this.closeSettings();
        this.cb.onResetAll();
      });

      // View cutaway buttons
      document.querySelectorAll(".view-btn[data-view]").forEach((btn) => {
        btn.addEventListener("click", () => this.cb.onSetView(btn.dataset.view));
      });

      // Tool Palette buttons
      document.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
        btn.addEventListener("click", () => this.cb.onSetTool(btn.dataset.tool));
      });
      this.$("btn-brush-size").addEventListener("click", () => this.cb.onToggleBrush());
      this.$("btn-grid-toggle").addEventListener("click", () => this.cb.onToggleGrid());
      this.$("btn-diag-grid-toggle").addEventListener("click", () => this.cb.onToggleGrid());
      this.$("btn-diag-open").addEventListener("click", () => this.openDiagnostics());
      this.$("btn-diag-close").addEventListener("click", () => this.closeDiagnostics());
      this.$("diag-backdrop").addEventListener("click", (e) => {
        if (e.target.id === "diag-backdrop") this.closeDiagnostics();
      });
      this.$("btn-thermal-toggle").addEventListener("click", () => {
        this.cb.onToggleThermal();
        this.openDiagnostics();
      });

      this.$("btn-insp-close").addEventListener("click", () => this.showInspector(null));
      this.$("btn-measure-clear").addEventListener("click", () => this.cb.onClearMeasures());
      this.$("btn-decor-rot").addEventListener("click", () => this.cb.onRotateDecor());
      this.$("btn-decor-clear").addEventListener("click", () => this.cb.onClearDecor());

      this.$("btn-scaffolding").addEventListener("click", () => this.cb.onToggleScaffolding());
      this.$("btn-auto-orbit").addEventListener("click", () => this.cb.onToggleAutoOrbit());

      this.$("time-slider").addEventListener("input", (e) => {
        this.cb.onSetTime(parseFloat(e.target.value) / 100);
      });

      this.$("btn-style-toggle").addEventListener("click", () => {
        this.styleCollapsed = !this.styleCollapsed;
        this.$("style-body").classList.toggle("hidden", this.styleCollapsed);
        this.$("btn-style-toggle").textContent = this.styleCollapsed ? "+" : "−";
      });

      // Completion Certificate modal actions
      this.$("btn-cert-fpv").addEventListener("click", () => {
        this.closeComplete();
        this.cb.onEnterFpv("f1");
      });
      this.$("btn-cert-street").addEventListener("click", () => {
        this.closeComplete();
        this.cb.onSetView("street");
      });
      this.$("btn-cert-town").addEventListener("click", () => {
        this.closeComplete();
        this.cb.onOpenTown();
      });
      this.$("btn-cert-night").addEventListener("click", () => {
        this.closeComplete();
        this.cb.onSetView("full");
        this.cb.onSetTime(0.86);
        this.$("time-slider").value = 86;
      });
      this.$("btn-cert-xray").addEventListener("click", () => {
        this.closeComplete();
        this.cb.onSetView("xray");
      });
      this.$("btn-cert-photo").addEventListener("click", () => this.cb.onScreenshot());
      this.$("btn-cert-close").addEventListener("click", () => this.closeComplete());
      this.$("complete-backdrop").addEventListener("click", (e) => {
        if (e.target.id === "complete-backdrop") this.closeComplete();
      });
    }

    _initPlanStudio() {
      this._planStep = 0;
      this._planTab = "sketch";
      this._planSubTab = "form";
      this._planFloor = 1;
      const presets = {
        hiraya:  { plan: { shape: "rect", floors: 1, roofType: "gable", carport: "single", garden: "zen", interior: "wamodern", room2f: "family", voidStyle: "standard" }, styles: { siding: "siding_sand", roof: "roof_kawara", sash: "sash_wood", floor: "floor_hinoki", wall: "wall_wabi", decor: "decor_japandi", tree: "tree_maple" } },
        classic: { plan: { shape: "rect", floors: 2, roofType: "gable", carport: "none", garden: "lawn", interior: "ldk_island", room2f: "family", voidStyle: "standard" }, styles: { siding: "siding_shikkui", roof: "roof_kawara", sash: "sash_dark", floor: "floor_oak", wall: "wall_white", decor: "decor_nordic", tree: "tree_maple" } },
        sky:     { plan: { shape: "rect", floors: 3, roofType: "flat",  carport: "wide", garden: "terrace", interior: "theater_luxe", room2f: "suite", voidStyle: "atrium" }, styles: { siding: "siding_greige", roof: "roof_galva", sash: "sash_dark", floor: "floor_mortar", wall: "wall_white", decor: "decor_modern", tree: "tree_green" } },
        lshape:  { plan: { shape: "l_shape", floors: 2, roofType: "shed", carport: "single", garden: "deck", interior: "cafe_loft", room2f: "gym_hobby", voidStyle: "standard" }, styles: { siding: "siding_galva_navy", roof: "roof_solar", sash: "sash_white", floor: "floor_herringbone", wall: "wall_sage", decor: "decor_terra", tree: "tree_sakura" } },
      };
      document.querySelectorAll(".ptab[data-ptab]").forEach((b) => {
        b.addEventListener("click", () => {
          this._planTab = b.dataset.ptab;
          this.renderPlanStudio();
        });
      });
      document.querySelectorAll(".pstab[data-pstab]").forEach((b) => {
        b.addEventListener("click", () => {
          this._planSubTab = b.dataset.pstab;
          this.renderPlanStudio();
        });
      });
      document.querySelectorAll(".pfbtn[data-pfl]").forEach((b) => {
        b.addEventListener("click", () => {
          this._planFloor = parseInt(b.dataset.pfl, 10) || 1;
          this.renderPlanStudio();
        });
      });
      window.addEventListener("resize", () => {
        if (!this.$("plan-studio").classList.contains("hidden")) {
          this.renderPlanDrawing();
        }
      });
      document.querySelectorAll(".preset-btn[data-preset]").forEach((b) => {
        b.addEventListener("click", () => {
          const p = presets[b.dataset.preset];
          if (p) {
            this.cb.onPlanChange(p.plan, p.styles);
            this._planStep = 1;
            this.renderPlanStudio();
          }
        });
      });
      document.querySelectorAll(".plan-opts").forEach((grp) => {
        const key = grp.dataset.planKey;
        grp.querySelectorAll(".plan-opt").forEach((b) => {
          b.addEventListener("click", () => {
            const val = key === "floors" ? parseInt(b.dataset.val, 10) : b.dataset.val;
            this.cb.onPlanChange({ [key]: val });
            this.renderPlanStudio();
          });
        });
      });
      this.$("btn-plan-random").addEventListener("click", () => {
        if (!window.PLAN_META) return;
        const rnd = window.PLAN_META.randomPlanAndStyles();
        this.cb.onPlanChange(rnd.plan, rnd.styles);
        this.renderPlanStudio();
      });
      this.$("btn-plan-copy").addEventListener("click", () => {
        const st = this.cb.getState();
        const plan = st.plan || {};
        const lot = st.selectedLot || { id: "C3", zoneShort: "住居60/200", covLimit: 60, farLimit: 200, lotM2: 120 };
        const code = window.PLAN_META ? window.PLAN_META.encodePlanCode(plan, st.styles) : "";
        const shareUrl = `${location.origin}${location.pathname}?p=${code}`;
        const shName = { rect: "長方形", l_shape: "L字(東)", l_west: "逆L字(西)" }[plan.shape] || "長方形";
        const rfName = { gable: "切妻", shed: "片流れ", flat: "屋上テラス" }[plan.roofType] || "切妻";
        const intName = { ldk_island: "標準LDK", wamodern: "和モダン囲炉裏", cafe_loft: "カフェバー", theater_luxe: "100型シアター" }[plan.interior || "ldk_island"] || "標準LDK";
        const r2Name = { family: "家族3室", suite: "天蓋スイート", gym_hobby: "ジム&音楽室", atelier: "アトリエ図書館" }[plan.room2f || "family"] || "家族3室";
        const txt = `【匠の家づくり】設計ID: ${code}\n${shName}・${plan.floors}F・${rfName} (${st.bp.floorAreaM2}m²)\n内装: ${intName} / ${r2Name}${plan.voidStyle === "atrium" && plan.floors >= 2 ? " / 吹抜" : ""}\n180億通りから作ったマイホーム計画！\n${shareUrl}`;
        const btn = this.$("btn-plan-copy");
        const done = () => {
          const prev = btn.textContent;
          btn.textContent = "✓ コピーしました！";
          setTimeout(() => { btn.textContent = prev; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(done).catch(() => { prompt("コピーしてSNSに貼れます", txt); });
        } else {
          prompt("コピーしてSNSに貼れます", txt);
        }
      });
      this.$("btn-plan-prev").addEventListener("click", () => {
        if (this._planStep === 0) {
          this.closePlanStudio();
          this.cb.onReturnToTown();
          return;
        }
        this._planStep = Math.max(0, this._planStep - 1);
        this.renderPlanStudio();
      });
      this.$("btn-plan-next").addEventListener("click", () => {
        this._planStep = Math.min(2, this._planStep + 1);
        this.renderPlanStudio();
      });
      this.$("btn-plan-land").addEventListener("click", () => {
        this.closePlanStudio();
        this.cb.onReturnToTown();
      });
      this.$("btn-plan-approve").addEventListener("click", () => {
        const ownerVal = (this.$("plan-owner-input") && this.$("plan-owner-input").value) || "";
        const titleVal = (this.$("plan-title-input") && this.$("plan-title-input").value) || "";
        this.closePlanStudio();
        this.cb.onPlanApprove({ owner: ownerVal, title: titleVal });
      });
    }

    _renderPlanStyleRows(container, keys, st) {
      if (!container || !st.bp || !st.bp.styleOptions) return;
      const curStyles = st.styles || {};
      container.innerHTML = keys.map((k) => {
        const meta = st.bp.styleOptions[k];
        if (!meta) return "";
        const btns = meta.items.map((it) => `
          <button class="plan-opt ${curStyles[k] === it.id ? "active" : ""}" data-skey="${k}" data-sval="${it.id}" type="button">
            <span class="pstyle-sw" style="background:${it.color || "#ccc"}"></span>${it.name}
          </button>
        `).join("");
        return `<div class="plan-row"><span class="plan-lbl">${meta.label}</span><div class="plan-opts">${btns}</div></div>`;
      }).join("");
      container.querySelectorAll(".plan-opt[data-skey]").forEach((b) => {
        b.addEventListener("click", () => {
          this.cb.onPlanChange(null, { [b.dataset.skey]: b.dataset.sval });
          this.renderPlanStudio();
        });
      });
    }

    openPlanStudio() {
      this._planStep = 0;
      this._planTab = "sketch";
      this._planSubTab = "form";
      this._planFloor = 1;
      this.$("title-screen").classList.add("hidden");
      this.$("hud").classList.add("hidden");
      this.$("plan-studio").classList.remove("hidden");
      this.renderPlanStudio();
      requestAnimationFrame(() => this.renderPlanDrawing());
    }

    closePlanStudio() {
      this.$("plan-studio").classList.add("hidden");
    }

    renderPlanDrawing() {
      const st = this.cb.getState();
      const plan = st.plan || { shape: "rect", floors: 2, roofType: "gable", carport: "none", garden: "lawn" };
      const bp = st.bp;
      const diag = this.cb.getDiagnostics();
      const cv = this.$("plan-draw-canvas");
      const specSheet = this.$("plan-spec-sheet");
      if (!cv || !specSheet) return;

      const floors = plan.floors || 2;
      if (this._planFloor > floors) this._planFloor = floors;

      document.querySelectorAll(".ptab[data-ptab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.ptab === this._planTab);
      });
      const flSw = this.$("plan-floor-switch");
      flSw.classList.toggle("hidden", this._planTab !== "floor");
      flSw.querySelectorAll(".pfbtn").forEach((b) => {
        const f = parseInt(b.dataset.pfl, 10);
        b.classList.toggle("hidden", f > floors);
        b.classList.toggle("active", f === this._planFloor);
      });

      const isSpec = this._planTab === "spec";
      cv.classList.toggle("hidden", isSpec);
      specSheet.classList.toggle("hidden", !isSpec);

      if (isSpec) {
        const shName = { rect: "長方形 (8M×6M)", l_shape: "L字型東 (＋3M×2M)", l_west: "逆L字型西 (＋3M×2M)" }[plan.shape];
        const rfName = { gable: "切妻（4.2寸勾配）", shed: "片流れ（高差1.65m）", flat: "陸屋根（屋上テラス・塔屋）" }[plan.roofType];
        const cpName = { none: "なし", single: "1台片持ちポリカ", wide: "2台ワイド木調SC" }[plan.carport];
        const gdName = { lawn: "ナチュラル芝生", deck: "ワイドデッキ", zen: "枯山水坪庭", terrace: "タイルテラス" }[plan.garden || "lawn"];
        const fhName = { none: "なし", electric: "電気式PTC", hotwater: "温水式LDK" }[plan.floorHeat || "none"];
        const vtName = { type3: "第3種換気", type1: "第1種全熱交換" }[plan.vent || "type3"];
        const smName = { grade3: "耐震等級3", damper: "耐震3＋制震ダンパー" }[plan.seismic || "grade3"];
        const lot = st.selectedLot || { id: "C3", zoneShort: "住居60/200", covLimit: 60, farLimit: 200, lotM2: 120 };
        const code = window.PLAN_META ? window.PLAN_META.encodePlanCode(plan, st.styles) : "";
        specSheet.innerHTML = `
          <div class="spec-grid">
            <div class="spec-cell"><div class="spec-cell-lbl">設計ID（全180億通り）</div><div class="spec-cell-val" style="color:#a03824">${code}</div></div>
            <div class="spec-cell"><div class="spec-cell-lbl">区画・敷地面積 / 建ぺい率</div><div class="spec-cell-val">${lot.id} ${lot.lotM2}m² / ${diag.cov}%（上限${lot.covLimit}%）</div></div>
            <div class="spec-cell"><div class="spec-cell-lbl">延床面積 / 容積率</div><div class="spec-cell-val">${bp.floorAreaM2}m² (${bp.tsubo}坪) / ${diag.far}%（上限${lot.farLimit}%）</div></div>
            <div class="spec-cell"><div class="spec-cell-lbl">建物形状・階数・庭</div><div class="spec-cell-val">${shName}・${floors}F・${gdName}</div></div>
            <div class="spec-cell"><div class="spec-cell-lbl">屋根・駐車計画</div><div class="spec-cell-val">${rfName} / ${cpName}</div></div>
            <div class="spec-cell"><div class="spec-cell-lbl">床暖 / 24h換気 / 構造</div><div class="spec-cell-val">${fhName} / ${vtName} / ${smName}</div></div>
          </div>
          <div class="spec-law-list">
            ${(diag.lawChecks || []).map((l) => `
              <div class="spec-law-row">
                <div><b>${l.title}</b><div style="color:var(--ink-muted);font-size:9.5px">${l.detail}</div></div>
                <span style="color:${l.status.includes("⚠") ? "#b91c1c" : "var(--jade)"};font-weight:900;white-space:nowrap">${l.status}</span>
              </div>
            `).join("")}
          </div>
        `;
        return;
      }

      if (!window.BlueprintDrawer) return;
      if (this._planTab === "sketch") {
        window.BlueprintDrawer.drawPerspective(cv, plan, bp, diag, st.styles);
      } else if (this._planTab === "floor") {
        window.BlueprintDrawer.drawFloorPlan(cv, plan, bp, this._planFloor, st.styles);
      } else {
        window.BlueprintDrawer.drawElevation(cv, plan, bp, diag, st.styles);
      }
    }

    renderPlanStudio() {
      const titles = ["1. 暮らし方のイメージ", "2. カスタム設計（180億通り）", "3. 図面確認・建築確認申請"];
      this.$("plan-step-title").textContent = titles[this._planStep];
      [0, 1, 2].forEach((i) => {
        this.$(`plan-step-${i}`).classList.toggle("hidden", i !== this._planStep);
      });
      document.querySelectorAll(".pdot").forEach((d) => {
        d.classList.toggle("active", parseInt(d.dataset.ps, 10) <= this._planStep);
      });
      this.$("btn-plan-prev").style.visibility = "visible";
      this.$("btn-plan-prev").textContent = this._planStep === 0 ? "← みんなの街" : "← 戻る";
      this.$("btn-plan-next").classList.toggle("hidden", this._planStep === 2);
      this.$("btn-plan-approve").classList.toggle("hidden", this._planStep !== 2);

      // Step 2 sub-tabs
      document.querySelectorAll(".pstab[data-pstab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.pstab === this._planSubTab);
      });
      ["form", "layout", "style", "mep"].forEach((t) => {
        const el = this.$(`pstab-${t}`);
        if (el) el.classList.toggle("hidden", t !== this._planSubTab);
      });

      const st = this.cb.getState();
      const plan = st.plan || { shape: "rect", floors: 2, roofType: "gable", carport: "none", garden: "lawn" };
      const bp = st.bp;
      const lot = st.selectedLot || { id: "C3", zoneShort: "住居60/200", covLimit: 60, farLimit: 200, lotM2: 120 };
      const landChip = this.$("btn-plan-land");
      if (landChip) landChip.textContent = `← 街 · ${lot.id}`;
      const ownerInp = this.$("plan-owner-input");
      if (ownerInp && !ownerInp.value && st.ownerNick) ownerInp.value = st.ownerNick;
      document.querySelectorAll(".plan-opts[data-plan-key]").forEach((grp) => {
        const k = grp.dataset.planKey;
        grp.querySelectorAll(".plan-opt").forEach((b) => {
          const val = k === "floors" ? parseInt(b.dataset.val, 10) : b.dataset.val;
          b.classList.toggle("active", plan[k] === val);
        });
      });
      this._renderPlanStyleRows(this.$("plan-style-controls"), ["siding", "roof", "sash", "floor", "wall", "decor", "tree"], st);
      this._renderPlanStyleRows(this.$("plan-insul-controls"), ["insul"], st);

      const diag = this.cb.getDiagnostics();
      const code = window.PLAN_META ? window.PLAN_META.encodePlanCode(plan, st.styles) : "";
      const shName = { rect: "長方形", l_shape: "L字(東)", l_west: "逆L字(西)" }[plan.shape];
      const rfName = { gable: "切妻屋根", shed: "片流れ", flat: "屋上テラス" }[plan.roofType];
      const cpName = { none: "なし", single: "1台カーポート", wide: "2台木調SC" }[plan.carport];
      const gdName = { lawn: "芝生", deck: "ワイドデッキ", zen: "枯山水坪庭", terrace: "タイルテラス" }[plan.garden || "lawn"];
      const fhName = { none: "なし", electric: "電気式PTC", hotwater: "温水式LDK" }[plan.floorHeat || "none"];
      const vtName = { type3: "第3種換気", type1: "第1種全熱交換" }[plan.vent || "type3"];
      const smName = { grade3: "耐震等級3", damper: "耐震3＋制震ダンパー" }[plan.seismic || "grade3"];
      const intName = { ldk_island: "標準LDK", wamodern: "和モダン囲炉裏", cafe_loft: "カフェバー", theater_luxe: "100型シアター" }[plan.interior || "ldk_island"];
      const r2Name = { family: "家族3室", suite: "天蓋スイート", gym_hobby: "ジム&音楽室", atelier: "アトリエ図書館" }[plan.room2f || "family"];
      const vdName = (plan.floors >= 2 && plan.voidStyle === "atrium") ? "吹抜リビング" : "標準天井";
      this.$("plan-metrics").innerHTML = `
        <span class="plan-metric-pill plan-metric-code">${code}</span>
        <span class="plan-metric-pill">${bp.floorAreaM2}m² (${bp.tsubo}坪)</span>
        <span class="plan-metric-pill">概算 ¥${Math.round(diag.totalPlan / 10000).toLocaleString("ja-JP")}万</span>
      `;
      this.$("plan-summary").innerHTML = `
        <b>区画・用途</b>：${lot.id}（${lot.zoneShort} / 敷地${lot.lotM2}m²）<br>
        <b>設計ID</b>：<span style="color:#a03824;font-weight:900">${code}</span>（全180億通り）<br>
        <b>形状・規模</b>：${shName}（${plan.floors}階建・${rfName}・${bp.floorAreaM2}m²）<br>
        <b>間取り・空間</b>：${intName} ／ ${plan.floors >= 2 ? `${r2Name} ／ ${vdName}` : "平屋ワンフロア"}<br>
        <b>外観・庭</b>：${bp.getStyleItem(st.styles, "siding").name} ／ ${bp.getStyleItem(st.styles, "roof").name} ／ ${gdName}<br>
        <b>外構・駐車</b>：カーポート ${cpName} ／ ${bp.getStyleItem(st.styles, "tree").name}<br>
        <b>快適・設備</b>：床暖 ${fhName} ／ 24h換気 ${vtName} ／ ${bp.getStyleItem(st.styles, "insul").name}<br>
        <b>構造・耐震</b>：${smName}（建ぺい${diag.cov}%/${lot.covLimit}%・容積${diag.far}%/${lot.farLimit}%）<br>
        <b>概算見積</b>：¥${Math.round(diag.totalPlan).toLocaleString("ja-JP")}（建物本体）
        ${(diag.cov > lot.covLimit || diag.far > lot.farLimit) ? "<br><b style='color:#b91c1c'>⚠ 用途地域の建ぺい率/容積率を超過しています！階数・形状を見直すか別の区画を選んでください</b>" : ""}
        ${plan.floors === 3 ? "<br><b style='color:var(--indigo)'>※法20条：3階建ては許容応力度計算（構造計算）対象</b>" : ""}
      `;
      this.renderPlanDrawing();
    }

    // ---- Open-World Town Map Modal ----
    _initTownModal() {
      const cv = this.$("town-canvas");
      if (!cv) return;
      let drag = null;
      cv.addEventListener("pointerdown", (e) => {
        cv.setPointerCapture(e.pointerId);
        drag = { sx: e.clientX, sy: e.clientY, cx: this._town ? this._town.camX : 0, cy: this._town ? this._town.camY : 0, moved: 0 };
      });
      cv.addEventListener("pointermove", (e) => {
        if (!drag || !this._town) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
        this._town.camX = M3.clamp(drag.cx + dx, -220, 220);
        this._town.camY = M3.clamp(drag.cy + dy, -180, 180);
        this._town.drawMap(cv, this.bp);
      });
      const end = (e) => {
        if (!drag || !this._town) return;
        const wasTap = drag.moved < 9;
        drag = null;
        if (wasTap) {
          const hit = this._town.hitTest(cv, e.clientX, e.clientY);
          if (hit) {
            this._town.selectedLotId = hit;
            this.renderTownModal();
          }
        }
      };
      cv.addEventListener("pointerup", end);
      cv.addEventListener("pointercancel", () => { drag = null; });
      window.addEventListener("resize", () => {
        if (!this.$("town-modal").classList.contains("hidden") && this._town) this._town.drawMap(cv, this.bp);
      });

      this.$("btn-town-zin").addEventListener("click", () => {
        if (!this._town) return;
        this._town.zoom = Math.min(1.9, this._town.zoom + 0.22);
        this._town.drawMap(cv, this.bp);
      });
      this.$("btn-town-zout").addEventListener("click", () => {
        if (!this._town) return;
        this._town.zoom = Math.max(0.75, this._town.zoom - 0.22);
        this._town.drawMap(cv, this.bp);
      });
      this.$("btn-town-zrst").addEventListener("click", () => {
        if (!this._town) return;
        this._town.camX = 0; this._town.camY = 0; this._town.zoom = 1.0;
        this._town.drawMap(cv, this.bp);
      });
      this.$("btn-town-close").addEventListener("click", () => this.closeTownModal());
      this.$("btn-town-config").addEventListener("click", () => {
        this.$("town-config-box").classList.toggle("hidden");
        if (this._town) {
          this.$("town-nick-input").value = this._town.nick || "";
          this.$("town-api-input").value = this._town.apiUrl || "";
        }
      });
      this.$("btn-town-cfg-save").addEventListener("click", async () => {
        if (!this._town) return;
        this._town.setNick(this.$("town-nick-input").value);
        this._town.setApiUrl(this.$("town-api-input").value);
        this.$("town-config-box").classList.add("hidden");
        await this._town.fetchTown();
        this.renderTownModal();
      });
      this.$("btn-town-cfg-clear").addEventListener("click", async () => {
        if (!this._town) return;
        this._town.setApiUrl("");
        this.$("town-api-input").value = "";
        this.$("town-config-box").classList.add("hidden");
        await this._town.fetchTown();
        this.renderTownModal();
      });
      this.$("btn-town-refresh").addEventListener("click", async () => {
        if (!this._town) return;
        await this._town.fetchTown();
        this.renderTownModal();
      });
      // 3D House Tour Banner actions
      this.$("btn-tour-fpv").addEventListener("click", () => this.cb.onEnterFpv("f1"));
      this.$("btn-tour-back").addEventListener("click", () => this.cb.onExitTour());
      this.$("btn-tour-night").addEventListener("click", () => this.cb.onToggleTourNight());
      this.$("btn-tour-like").addEventListener("click", async () => {
        if (!this._tourLotId || !this._town) return;
        const likes = await this._town.likePlot(this._tourLotId);
        if (likes !== null) this.$("btn-tour-like").textContent = `♥ ${likes}`;
      });
      // First-Person Interior Walkthrough HUD actions
      this.$("btn-view-fpv").addEventListener("click", () => this.cb.onEnterFpv("f1"));
      this.$("btn-fpv-exit").addEventListener("click", () => this.cb.onExitFpv());
      this.$("btn-fpv-night").addEventListener("click", () => this.cb.onToggleTourNight());
      document.querySelectorAll(".fpv-spot-btn[data-fpv]").forEach((b) => {
        b.addEventListener("click", () => this.cb.onFpvSpot(b.dataset.fpv));
      });
      document.querySelectorAll(".fpv-dir[data-dir]").forEach((b) => {
        const dir = b.dataset.dir;
        const on = (e) => { e.preventDefault(); b.classList.add("pressing"); this.cb.onFpvMove(dir, true); };
        const off = () => { b.classList.remove("pressing"); this.cb.onFpvMove(dir, false); };
        b.addEventListener("pointerdown", on);
        b.addEventListener("pointerup", off);
        b.addEventListener("pointercancel", off);
        b.addEventListener("pointerleave", off);
      });
    }

    showFpvHud(show, plan, activeSpot = "f1") {
      const el = this.$("fpv-hud");
      if (!el) return;
      el.classList.toggle("hidden", !show);
      if (show && plan) {
        const fl = plan.floors || 2;
        const isL = plan.shape === "l_shape" || plan.shape === "l_west";
        this.$("btn-fpv-annex").classList.toggle("hidden", !isL);
        this.$("btn-fpv-f2").classList.toggle("hidden", fl < 2);
        this.$("btn-fpv-f3").classList.toggle("hidden", fl < 3);
        this.$("btn-fpv-roof").classList.toggle("hidden", plan.roofType !== "flat");
        document.querySelectorAll(".fpv-spot-btn[data-fpv]").forEach((b) => {
          b.classList.toggle("active", b.dataset.fpv === activeSpot);
        });
      }
    }

    showTourBanner(show, lotId, rec) {
      const el = this.$("tour-banner");
      if (!el) return;
      el.classList.toggle("hidden", !show);
      if (show && rec) {
        this._tourLotId = lotId;
        this.$("tour-title").textContent = `🏠 ${rec.title}（3D完成見学）`;
        const dec = window.PLAN_META && rec.code ? window.PLAN_META.decodePlanCode(rec.code) : null;
        const intTag = dec ? ({ ldk_island: "標準LDK", wamodern: "和モダン", cafe_loft: "カフェバー", theater_luxe: "100型劇場" }[dec.plan.interior] || "") : "";
        const r2Tag = dec && dec.plan.floors >= 2 ? ({ family: "家族3室", suite: "スイート", gym_hobby: "ジム&音楽", atelier: "アトリエ" }[dec.plan.room2f] || "") : "";
        const vdTag = dec && dec.plan.floors >= 2 && dec.plan.voidStyle === "atrium" ? "・吹抜" : "";
        const specLine = intTag ? ` ／ ${intTag}${r2Tag ? "・" + r2Tag : ""}${vdTag}` : "";
        this.$("tour-sub").textContent = `施主：${rec.owner} ／ 区画 ${lotId}${specLine}`;
        this.$("btn-tour-like").textContent = `♥ ${rec.likes || 0}`;
      }
    }

    async openTownModal(town) {
      this._town = town;
      this.$("title-screen").classList.add("hidden");
      this.$("hud").classList.add("hidden");
      this.$("plan-studio").classList.add("hidden");
      this.$("town-modal").classList.remove("hidden");
      this.renderTownModal();
      requestAnimationFrame(() => this._town && this._town.drawMap(this.$("town-canvas"), this.bp));
      if (town.isOnlineMode()) {
        await town.fetchTown();
        this.renderTownModal();
      }
    }

    closeTownModal() {
      this.$("town-modal").classList.add("hidden");
      const st = this.cb.getState();
      if (st.inPlanning) this.$("plan-studio").classList.remove("hidden");
      else if (st.townReturnMode === "hud" && !st.inTitle) this.$("hud").classList.remove("hidden");
      else this.$("title-screen").classList.remove("hidden");
    }

    renderTownModal() {
      if (!this._town) return;
      const badge = this.$("town-mode-badge");
      if (this._town.isOnlineMode()) {
        badge.textContent = this._town.synced ? "シート共有中" : "同期エラー";
        badge.classList.toggle("online", this._town.synced);
      } else {
        badge.textContent = "ローカル街";
        badge.classList.remove("online");
      }
      this._town.drawMap(this.$("town-canvas"), this.bp);
      const lot = this._town.getLot(this._town.selectedLotId);
      const rec = this._town.getRecord(lot.id);
      const card = this.$("town-lot-card");
      if (!rec) {
        card.innerHTML = `
          <div class="tlot-top">
            <span class="tlot-id">📍 区画 ${lot.id}（${lot.shapeLabel}・${lot.tag}）</span>
            <span class="tlot-zone">${lot.zoneName} (${lot.covLimit}/${lot.farLimit})</span>
          </div>
          <div class="tlot-info">敷地 <b>${lot.lotM2}m²</b> ／ ${lot.roadDir} ／ 土地参考価格 <b>¥${lot.landPriceMan.toLocaleString("ja-JP")}万</b></div>
          <div class="tlot-actions">
            <button id="btn-lot-build" class="btn-primary" type="button">🏡 この土地を選んで設計へ進む</button>
          </div>
        `;
        card.querySelector("#btn-lot-build").addEventListener("click", () => {
          this.$("town-modal").classList.add("hidden");
          this.cb.onSelectLot(lot.id);
        });
      } else {
        const statusTxt = rec.status === "done" ? "完成済" : "建築中";
        const canRebuild = !this._town.isOnlineMode() || this._town.isMyPlot(lot.id);
        card.innerHTML = `
          <div class="tlot-top">
            <span class="tlot-id">🏠 ${rec.title}（${lot.id}・${statusTxt}）</span>
            <span class="tlot-zone">${lot.shapeLabel}</span>
          </div>
          <div class="tlot-info">施主：<b>${rec.owner}</b> ／ 設計ID：<b>${rec.code || "—"}</b> ／ ♥ <b>${rec.likes || 0}</b>${canRebuild ? "" : " ／ ※他の方の区画"}</div>
          <div class="tlot-actions">
            <button id="btn-lot-like" class="btn-chip btn-chip-warm" type="button">♥ いいね</button>
            ${rec.code && rec.status === "done" ? `<button id="btn-lot-tour" class="btn-primary" type="button">🚶 3D見学</button>` : ""}
            ${rec.code ? `<button id="btn-lot-view" class="btn-chip btn-chip-indigo" type="button">📐 図面</button>` : ""}
            ${canRebuild ? `<button id="btn-lot-build" class="btn-chip" type="button">建てる</button>` : ""}
          </div>
        `;
        card.querySelector("#btn-lot-like").addEventListener("click", async () => {
          await this._town.likePlot(lot.id);
          this.renderTownModal();
        });
        const tBtn = card.querySelector("#btn-lot-tour");
        if (tBtn) {
          tBtn.addEventListener("click", () => {
            this.$("town-modal").classList.add("hidden");
            this.cb.onTourPlot(lot.id, rec);
          });
        }
        const vBtn = card.querySelector("#btn-lot-view");
        if (vBtn) {
          vBtn.addEventListener("click", () => {
            this.$("town-modal").classList.add("hidden");
            this.cb.onInspectTownPlot(lot.id, rec);
          });
        }
        const bBtn = card.querySelector("#btn-lot-build");
        if (bBtn) {
          bBtn.addEventListener("click", () => {
            this.$("town-modal").classList.add("hidden");
            this.cb.onSelectLot(lot.id);
          });
        }
      }
    }

    _initPwaInstall() {
      this._deferredPrompt = null;
      const btn = this.$("btn-pwa-install");
      const row = this.$("pwa-install-row");
      if (!btn || !row) return;
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      if (isStandalone) {
        row.classList.add("hidden");
        return;
      }
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        this._deferredPrompt = e;
      });
      btn.addEventListener("click", async () => {
        if (this._deferredPrompt) {
          this._deferredPrompt.prompt();
          await this._deferredPrompt.userChoice.catch(() => {});
          this._deferredPrompt = null;
          this.closeSettings();
        } else {
          this.closeSettings();
          const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
          this.showBanner(
            "アプリ化ガイド",
            isIOS ? "Safariの共有ボタン → ホーム画面に追加" : "ブラウザメニュー → アプリをインストール",
            "追加後は全画面＆オフラインで遊べます",
            4200
          );
        }
      });
    }

    _renderDecorCatalog() {
      const box = this.$("decor-items");
      if (!box) return;
      box.innerHTML = "";
      for (const item of this.bp.decorCatalog) {
        const b = document.createElement("button");
        b.className = "tool-btn";
        b.dataset.decor = item.id;
        b.title = `${item.desc} (¥${item.price.toLocaleString("ja-JP")})`;
        b.textContent = `${item.icon} ${item.name}`;
        b.addEventListener("click", () => this.cb.onSelectDecor(item.id));
        box.appendChild(b);
      }
    }

    showTitle(hasSave) {
      this.$("title-screen").classList.remove("hidden");
      this.$("hud").classList.add("hidden");
      this.$("btn-start-continue").classList.toggle("hidden", !hasSave);
    }

    hideTitle() {
      this.$("title-screen").classList.add("hidden");
      this.$("hud").classList.remove("hidden");
    }

    updateHUD(state) {
      const {
        stageIdx, subIdx, built, allDone, quality, cost, days, viewMode,
        showScaffolding, autoOrbit, timeOfDay, audioOn, guidesOn, styles,
        activeTool, wideBrush, showGrid, thermalMode, selectedDecor, measurePending,
      } = state;

      const totalParts = this.bp.parts.length;
      const doneParts = built.size;
      const pct = Math.round((doneParts / totalParts) * 100);
      this.$("stat-overall").textContent = `${pct}%`;
      this.$("stat-quality").textContent = String(Math.round(quality));
      this.$("stat-cost").textContent = `¥${Math.round(cost).toLocaleString("ja-JP")}`;
      this.$("stage-day").textContent = `Day ${Math.max(1, Math.round(days))}`;

      if (allDone) {
        this.$("stage-phase-badge").textContent = "竣工・完成鑑賞モード";
        this.$("stage-title").textContent = "マイホーム完成！";
        this.$("stage-fraction").textContent = `${totalParts} / ${totalParts}`;
        this.$("stage-progress-bar").style.width = "100%";
        this.$("stage-desc").textContent = "計測・検査ルーペ・塗装変更・家具配置・断熱/太陽光診断で細部まで楽しめます。";
        this.$("stage-guide-box").classList.add("hidden");
        this.$("substep-strip").innerHTML = `<span class="sub-pill done">✓ 全14工程完了</span>`;
        this.$("btn-focus-next").classList.add("hidden");
        this.$("btn-auto-step").classList.add("hidden");
      } else {
        const stage = this.bp.stages[stageIdx];
        const sub = stage.substeps[subIdx];
        const guide = GUIDE_DATA.getSubGuide(stageIdx, subIdx);
        const stageIds = stage.substeps.flatMap((s) => s.partIds);
        const stageDone = stageIds.filter((id) => built.has(id)).length;
        const subUnits = new Set(sub.partIds.map((id) => this.bp.partMap[id].groupId || id));
        const subDoneUnits = new Set(sub.partIds.filter((id) => built.has(id)).map((id) => this.bp.partMap[id].groupId || id));

        this.$("stage-phase-badge").textContent = stage.phase;
        this.$("stage-title").textContent = `${stageIdx + 1}. ${stage.title}`;
        this.$("stage-fraction").textContent = `${subDoneUnits.size} / ${subUnits.size}`;
        this.$("stage-progress-bar").style.width = `${(stageDone / stageIds.length) * 100}%`;
        this.$("stage-desc").textContent = stage.desc;
        this.$("stage-guide-box").classList.remove("hidden");
        this.$("stage-mode-badge").textContent = guide.badge;
        this.$("stage-action-hint").textContent = guide.action;

        const strip = this.$("substep-strip");
        strip.innerHTML = "";
        stage.substeps.forEach((ss, idx) => {
          const pill = document.createElement("span");
          const sDoneCount = ss.partIds.filter((id) => built.has(id)).length;
          const isD = sDoneCount === ss.partIds.length;
          pill.className = "sub-pill" + (idx === subIdx ? " active" : isD ? " done" : "");
          pill.textContent = (isD ? "✓ " : "") + ss.name;
          strip.appendChild(pill);
        });

        this.$("btn-focus-next").classList.remove("hidden");
        this.$("btn-auto-step").classList.remove("hidden");
      }

      // Update floor-cutaway buttons dynamically to match actual house floors (1F / 2F / 3F)
      const f3Btn = this.$("btn-view-f3");
      const f2Btn = this.$("btn-view-f2");
      if (f3Btn) f3Btn.classList.toggle("hidden", (this.cb.getState().plan?.floors || 2) < 3);
      if (f2Btn) f2Btn.classList.toggle("hidden", (this.cb.getState().plan?.floors || 2) < 2);

      // View & tool states
      document.querySelectorAll(".view-btn[data-view]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.view === viewMode);
      });
      document.querySelectorAll(".tool-btn[data-tool]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.tool === activeTool);
      });
      this.$("btn-brush-size").textContent = wideBrush ? "広範囲" : "単体";
      this.$("btn-brush-size").classList.toggle("active", wideBrush);
      this.$("btn-grid-toggle").classList.toggle("active", showGrid);
      this.$("btn-diag-open").classList.toggle("active", thermalMode);
      this.$("btn-scaffolding").classList.toggle("active", showScaffolding);
      this.$("btn-auto-orbit").classList.toggle("active", autoOrbit);
      this.$("btn-audio").textContent = audioOn ? "🔊" : "🔇";
      this.$("btn-modal-audio").textContent = audioOn ? "ON" : "OFF";
      this.$("btn-modal-guides").textContent = guidesOn ? "ON" : "OFF";

      // Contextual tool subbars
      this.$("decor-bar").classList.toggle("hidden", activeTool !== "decor");
      this.$("measure-bar").classList.toggle("hidden", activeTool !== "measure");
      if (activeTool === "measure") {
        this.$("measure-hint").textContent = measurePending
          ? "2点目をクリックして距離確定（mm）"
          : "3Dの1点目をクリックして計測開始";
      }
      document.querySelectorAll("#decor-items .tool-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.decor === selectedDecor);
      });

      // Time label
      const t = timeOfDay;
      this.$("time-slider").value = Math.round(t * 100);
      if (t < 0.22) { this.$("time-icon").textContent = "🌅"; this.$("time-label").textContent = "朝"; }
      else if (t < 0.60) { this.$("time-icon").textContent = "☀"; this.$("time-label").textContent = "昼"; }
      else if (t < 0.78) { this.$("time-icon").textContent = "🌇"; this.$("time-label").textContent = "夕方"; }
      else { this.$("time-icon").textContent = "🌙"; this.$("time-label").textContent = "夜"; }

      this._updateStyleDock(stageIdx, allDone, styles);
    }

    _updateStyleDock(stageIdx, allDone, styles) {
      const dock = this.$("style-dock");
      const entries = Object.entries(this.bp.styleOptions).filter(
        ([, opt]) => allDone || stageIdx >= opt.stageMin - 1
      );
      if (entries.length === 0) {
        dock.classList.add("hidden");
        return;
      }
      dock.classList.remove("hidden");
      const body = this.$("style-body");
      body.innerHTML = "";
      for (const [key, opt] of entries) {
        const grp = document.createElement("div");
        grp.className = "style-group";
        grp.innerHTML = `<div class="style-group-label">${opt.label}</div>`;
        const row = document.createElement("div");
        row.className = "swatch-row";
        for (const item of opt.items) {
          const btn = document.createElement("button");
          btn.className = "swatch-btn" + (styles[key] === item.id ? " active" : "");
          btn.title = item.specDesc || item.name;
          btn.innerHTML = `<span class="swatch-dot" style="background:${item.color}"></span><span>${item.name}</span>`;
          btn.addEventListener("click", () => this.cb.onSetStyle(key, item.id));
          row.appendChild(btn);
        }
        grp.appendChild(row);
        body.appendChild(grp);
      }
    }

    updateCompass(yaw) {
      const el = this.$("compass-arrow");
      if (!el) return;
      el.style.transform = `rotate(${Math.round((-yaw * 180) / Math.PI)}deg)`;
    }

    showTooltip(part, x, y, phaseText, hintText) {
      const el = this.$("hover-tooltip");
      if (!part) {
        el.classList.add("hidden");
        return;
      }
      el.classList.remove("hidden");
      el.style.left = `${Math.min(window.innerWidth - 200, x)}px`;
      el.style.top = `${Math.max(40, Math.min(window.innerHeight - 60, y))}px`;
      this.$("ht-phase").textContent = phaseText;
      this.$("ht-name").textContent = part.label;
      this.$("ht-hint").textContent = hintText || (part.digCell !== null ? "ドラッグで掘削" : "クリック / ドラッグで施工");
    }

    showInspector(part, styles) {
      const card = this.$("inspector-card");
      if (!part) {
        card.classList.add("hidden");
        return;
      }
      const sp = this.bp.getPartSpec(part, styles);
      this.$("insp-cat").textContent = sp.category;
      this.$("insp-title").textContent = part.label;
      this.$("insp-dim").textContent = sp.dim;
      this.$("insp-mat").textContent = sp.material;
      this.$("insp-perf").textContent = sp.perf;
      card.classList.remove("hidden");
    }

    renderOverlays(dimLines, axisLabels) {
      const svg = this.$("dim-svg");
      const box = this.$("dim-labels");
      let svgHtml = "";
      let lblHtml = "";

      for (const ln of dimLines) {
        if (!ln.a || !ln.b) continue;
        svgHtml += `<line x1="${ln.a.x}" y1="${ln.a.y}" x2="${ln.b.x}" y2="${ln.b.y}" stroke="#38bdf8" stroke-width="2.5" stroke-dasharray="6 4"/>`;
        svgHtml += `<circle cx="${ln.a.x}" cy="${ln.a.y}" r="4.5" fill="#ffe066" stroke="#1e293b" stroke-width="1.5"/>`;
        svgHtml += `<circle cx="${ln.b.x}" cy="${ln.b.y}" r="4.5" fill="#ffe066" stroke="#1e293b" stroke-width="1.5"/>`;
        const mx = (ln.a.x + ln.b.x) * 0.5;
        const my = (ln.a.y + ln.b.y) * 0.5;
        lblHtml += `<div class="dim-badge" style="left:${mx}px;top:${my}px">${ln.label}</div>`;
      }
      for (const ax of axisLabels) {
        if (!ax.pt) continue;
        lblHtml += `<div class="axis-bubble" style="left:${ax.pt.x}px;top:${ax.pt.y}px">${ax.label}</div>`;
      }
      svg.innerHTML = svgHtml;
      box.innerHTML = lblHtml;
    }

    spawnFloat(text, x, y, color = "#fff4c2") {
      const layer = this.$("floating-fx");
      const el = document.createElement("div");
      el.className = "float-pop";
      el.textContent = text;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.color = color;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 880);
    }

    updateBeacons(screenPts) {
      const layer = this.$("beacon-layer");
      while (layer.children.length > screenPts.length) layer.lastChild.remove();
      while (layer.children.length < screenPts.length) {
        const d = document.createElement("div");
        d.className = "beacon-dot";
        layer.appendChild(d);
      }
      for (let i = 0; i < screenPts.length; i++) {
        const el = layer.children[i];
        el.style.left = `${screenPts[i].x}px`;
        el.style.top = `${screenPts[i].y}px`;
      }
    }

    showBanner(kicker, title, note, ms = 2400) {
      const el = this.$("stage-banner");
      this.$("banner-kicker").textContent = kicker;
      this.$("banner-title").textContent = title;
      this.$("banner-note").textContent = note;
      el.classList.remove("hidden");
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => el.classList.add("hidden"), ms);
    }

    openDiagnostics() {
      const d = this.cb.getDiagnostics();
      this.$("btn-thermal-toggle").textContent = `🌡 断熱ヒートマップ表示：${d.thermalMode ? "ON" : "OFF"}`;
      this.$("btn-diag-grid-toggle").textContent = `📐 通り芯表示：${d.showGrid ? "ON" : "OFF"}`;

      this.$("diag-cards").innerHTML = `
        <div class="diag-card">
          <div class="diag-k">外皮平均熱貫流率 (UA値)</div>
          <div class="diag-v good">${d.ua.toFixed(2)}</div>
          <div class="diag-sub">断熱等級 ${d.insulGrade} (${d.zehTag})・C値約${d.cVal}</div>
        </div>
        <div class="diag-card">
          <div class="diag-k">耐震・制震性能</div>
          <div class="diag-v good">等級 3</div>
          <div class="diag-sub">余裕率 ${d.seismicMargin}%（${d.seismicLabel}）</div>
        </div>
        <div class="diag-card">
          <div class="diag-k">太陽光 PV 発電</div>
          <div class="diag-v ${d.pvKw > 0.1 ? "good" : ""}">${d.pvKw.toFixed(1)} kW</div>
          <div class="diag-sub">${d.hasSolar ? `年間削減約 ¥${d.pvSavings.toLocaleString("ja-JP")}` : "屋根材「太陽光付」で搭載可"}</div>
        </div>
        <div class="diag-card">
          <div class="diag-k">延床面積・設備</div>
          <div class="diag-v">${d.floorAreaM2} m²</div>
          <div class="diag-sub">${d.floors}階建 / 床暖:${d.floorHeatLabel} / ${d.ventLabel}</div>
        </div>
      `;

      const lawBox = this.$("diag-law");
      if (lawBox) {
        lawBox.innerHTML = d.lawChecks.map((lc) => `
          <div class="law-row">
            <span><b>${lc.title}</b>：${lc.detail}</span>
            <span class="law-badge" style="${lc.status.includes("⚠") ? "background:rgba(185,28,28,0.14);color:#b91c1c;" : ""}">${lc.status}</span>
          </div>
        `).join("");
      }

      const est = this.$("diag-estimate");
      est.innerHTML = d.trades.map((tr) => `
        <div class="est-row">
          <span>${tr.name}</span>
          <span>¥${Math.round(tr.done).toLocaleString("ja-JP")}</span>
          <span style="color:var(--ink-muted)">/ ¥${Math.round(tr.plan).toLocaleString("ja-JP")}</span>
        </div>
      `).join("") + `
        <div class="est-row est-total">
          <span>合計概算（追加家具含）</span>
          <span>¥${Math.round(d.totalDone).toLocaleString("ja-JP")}</span>
          <span>/ ¥${Math.round(d.totalPlan).toLocaleString("ja-JP")}</span>
        </div>
      `;
      this.$("diag-backdrop").classList.remove("hidden");
    }

    closeDiagnostics() {
      this.$("diag-backdrop").classList.add("hidden");
    }

    openSchedule() {
      const list = this.$("schedule-list");
      list.innerHTML = "";
      const state = this.cb.getState();
      this.bp.stages.forEach((st, idx) => {
        const ids = st.substeps.flatMap((s) => s.partIds);
        const done = ids.filter((id) => state.built.has(id)).length;
        const isDone = done === ids.length;
        const isCur = !state.allDone && idx === state.stageIdx;
        const row = document.createElement("div");
        row.className = "sched-item" + (isDone ? " done" : isCur ? " current" : "");
        row.innerHTML = `
          <div class="sched-num">${isDone ? "✓" : idx + 1}</div>
          <div>
            <div class="sched-name">${st.title}</div>
            <div class="sched-desc">${st.substeps.map((s) => s.name).join(" → ")}</div>
          </div>
          <div class="sched-status">${isDone ? "完了" : isCur ? `${done}/${ids.length}` : "未着工"}</div>
        `;
        list.appendChild(row);
      });
      this.$("drawer-backdrop").classList.remove("hidden");
    }

    closeSchedule() {
      this.$("drawer-backdrop").classList.add("hidden");
    }

    openSettings() {
      this.$("reset-confirm-group").classList.add("hidden");
      this.$("btn-reset-ask").classList.remove("hidden");
      this.$("settings-backdrop").classList.remove("hidden");
    }

    closeSettings() {
      this.$("settings-backdrop").classList.add("hidden");
    }

    showActionRing(pt, ratio, label) {
      const el = this.$("action-ring");
      if (!pt || ratio <= 0) {
        el.classList.add("hidden");
        return;
      }
      el.classList.remove("hidden");
      el.style.left = `${pt.x}px`;
      el.style.top = `${pt.y}px`;
      const arc = this.$("action-ring-arc");
      arc.setAttribute("stroke-dashoffset", String(157.08 * (1 - M3.clamp(ratio, 0, 1))));
      this.$("action-ring-label").textContent = label;
    }

    showTimingPanel(active, title = "", partName = "", needlePct = 50) {
      const p = this.$("timing-panel");
      p.classList.toggle("hidden", !active);
      if (!active) return;
      this.$("timing-title").textContent = title;
      this.$("timing-part").textContent = partName;
      this.$("timing-needle").style.left = `${needlePct}%`;
    }

    openGuide() {
      const st = this.cb.getState();
      const rank = GUIDE_DATA.getMasterRank(st.masterPts || 0, st.quality);
      if (st.allDone) {
        this.$("guide-modal-title").textContent = "完成！自由鑑賞・リフォームモード";
        this.$("guide-action").textContent = "お好みの時間帯（朝〜夜）や素材変更、家具配置、レーザー計測でじっくり楽しめます。";
        this.$("guide-why-text").textContent = "土台から全14工程を完遂しました。いつでも設定から更地に戻して別のデザインの家を建てられます！";
      } else {
        const sub = this.bp.stages[st.stageIdx].substeps[st.subIdx];
        const g = GUIDE_DATA.getSubGuide(st.stageIdx, st.subIdx);
        this.$("guide-modal-title").textContent = `${st.stageIdx + 1}. ${sub.name}（${g.badge}）`;
        this.$("guide-action").textContent = g.action;
        this.$("guide-why-text").textContent = g.why;
      }
      this.$("guide-rank-row").innerHTML = `
        <div class="grade-box"><div class="grade-label">匠ランク</div><div class="grade-val">${rank}</div></div>
        <div class="grade-box"><div class="grade-label">ご近所評価</div><div class="grade-val">${Math.round(st.neighbor || 0)}</div></div>
        <div class="grade-box"><div class="grade-label">施主満足度</div><div class="grade-val">${Math.round(st.satisfaction || 0)}</div></div>
      `;
      const badges = st.badges || [];
      this.$("guide-badges").innerHTML = badges.length
        ? badges.map((b) => `<span class="event-badge-pill">🏅 ${b}</span>`).join("")
        : `<span class="settings-hint">まだありません。工程を進めると楽しい現場イベントが発生します！</span>`;
      this.$("guide-backdrop").classList.remove("hidden");
    }

    closeGuide() {
      this.$("guide-backdrop").classList.add("hidden");
    }

    openEvent(ev, onChoice) {
      this._eventDoneCb = null;
      this.$("event-icon").textContent = ev.icon;
      this.$("event-kicker").textContent = ev.kicker;
      this.$("event-title").textContent = ev.title;
      this.$("event-body").textContent = ev.body;
      this.$("event-reply-box").classList.add("hidden");
      const stampsBox = this.$("event-stamps");
      const choicesBox = this.$("event-choices");
      stampsBox.innerHTML = "";
      choicesBox.innerHTML = "";

      if (ev.isStampCheck) {
        stampsBox.classList.remove("hidden");
        choicesBox.classList.add("hidden");
        let doneCount = 0;
        ev.checks.forEach((chk) => {
          const row = document.createElement("div");
          row.className = "stamp-row";
          row.innerHTML = `<span>${chk.label}</span><button class="stamp-btn">確認する</button>`;
          const btn = row.querySelector("button");
          btn.addEventListener("click", () => {
            if (btn.classList.contains("stamped")) return;
            btn.classList.add("stamped");
            btn.textContent = "合格";
            soundFX.play("stake");
            doneCount++;
            if (doneCount >= ev.checks.length) {
              setTimeout(() => {
                onChoice({ effect: ev.reward, reply: ev.reply });
                this.$("event-reply-text").textContent = ev.reply;
                this.$("event-reply-box").classList.remove("hidden");
                soundFX.play("stage_complete");
              }, 260);
            }
          });
          stampsBox.appendChild(row);
        });
      } else {
        stampsBox.classList.add("hidden");
        choicesBox.classList.remove("hidden");
        ev.choices.forEach((ch) => {
          const b = document.createElement("button");
          b.className = "event-choice-btn";
          b.textContent = ch.label;
          b.addEventListener("click", () => {
            choicesBox.classList.add("hidden");
            onChoice(ch);
            this.$("event-reply-text").textContent = ch.reply;
            this.$("event-reply-box").classList.remove("hidden");
          });
          choicesBox.appendChild(b);
        });
      }
      this.$("event-backdrop").classList.remove("hidden");
    }

    closeEvent() {
      this.$("event-backdrop").classList.add("hidden");
      if (this.cb.onEventClosed) this.cb.onEventClosed();
    }

    openComplete(quality, days, cost) {
      const d = this.cb.getDiagnostics();
      const st = this.cb.getState();
      const rank = GUIDE_DATA.getMasterRank(st.masterPts || 0, quality);
      this.$("cert-grades").innerHTML = `
        <div class="grade-box"><div class="grade-label">耐震 / 断熱</div><div class="grade-val">3 / 等級${d.insulGrade}</div></div>
        <div class="grade-box"><div class="grade-label">匠ランク</div><div class="grade-val">${rank}</div></div>
        <div class="grade-box"><div class="grade-label">施主満足度</div><div class="grade-val">${Math.round(st.satisfaction || 100)}</div></div>
      `;
      this.$("cert-metrics").innerHTML = `
        <span>総工期：<b>${Math.round(days)}日</b></span>
        <span>UA値：<b>${d.ua.toFixed(2)}</b></span>
        <span>ご近所：<b>${Math.round(st.neighbor || 0)}</b></span>
        <span>概算費用：<b>¥${Math.round(cost).toLocaleString("ja-JP")}</b></span>
      `;
      this.$("complete-backdrop").classList.remove("hidden");
    }

    closeComplete() {
      this.$("complete-backdrop").classList.add("hidden");
    }
  }

  window.GameUI = GameUI;
})();
