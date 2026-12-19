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
      this.$("btn-auto-step").addEventListener("click", () => this.cb.onAutoStep());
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
        this.$("substep-strip").innerHTML = `<span class="sub-pill done">✓ 全14工程完了</span>`;
        this.$("btn-focus-next").classList.add("hidden");
        this.$("btn-auto-step").classList.add("hidden");
      } else {
        const stage = this.bp.stages[stageIdx];
        const sub = stage.substeps[subIdx];
        const stageIds = stage.substeps.flatMap((s) => s.partIds);
        const stageDone = stageIds.filter((id) => built.has(id)).length;
        const subUnits = new Set(sub.partIds.map((id) => this.bp.partMap[id].groupId || id));
        const subDoneUnits = new Set(sub.partIds.filter((id) => built.has(id)).map((id) => this.bp.partMap[id].groupId || id));

        this.$("stage-phase-badge").textContent = stage.phase;
        this.$("stage-title").textContent = `${stageIdx + 1}. ${stage.title}`;
        this.$("stage-fraction").textContent = `${subDoneUnits.size} / ${subUnits.size}`;
        this.$("stage-progress-bar").style.width = `${(stageDone / stageIds.length) * 100}%`;
        this.$("stage-desc").textContent = stage.desc;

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
          <div class="diag-sub">断熱等級 ${d.insulGrade} (${d.zehTag})</div>
        </div>
        <div class="diag-card">
          <div class="diag-k">耐震等級・屋根荷重</div>
          <div class="diag-v good">等級 3</div>
          <div class="diag-sub">余裕率 ${d.seismicMargin}%（${d.roofName}）</div>
        </div>
        <div class="diag-card">
          <div class="diag-k">太陽光 PV 発電</div>
          <div class="diag-v ${d.pvKw > 0.1 ? "good" : ""}">${d.pvKw.toFixed(1)} kW</div>
          <div class="diag-sub">${d.hasSolar ? `年間削減約 ¥${d.pvSavings.toLocaleString("ja-JP")}` : "屋根材「太陽光付」で搭載可"}</div>
        </div>
        <div class="diag-card">
          <div class="diag-k">延床面積・構造</div>
          <div class="diag-v">79.5 m²</div>
          <div class="diag-sub">木造軸組2階建 (910mm基準)</div>
        </div>
      `;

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

    openComplete(quality, days, cost) {
      const d = this.cb.getDiagnostics();
      const foundGrade = quality >= 92 ? "S (極上)" : quality >= 80 ? "A+" : "A";
      this.$("cert-grades").innerHTML = `
        <div class="grade-box"><div class="grade-label">耐震等級</div><div class="grade-val">等級 3</div></div>
        <div class="grade-box"><div class="grade-label">断熱性能</div><div class="grade-val">等級 ${d.insulGrade}</div></div>
        <div class="grade-box"><div class="grade-label">施工評価</div><div class="grade-val">${foundGrade}</div></div>
      `;
      this.$("cert-metrics").innerHTML = `
        <span>総工期：<b>${Math.round(days)}日</b></span>
        <span>UA値：<b>${d.ua.toFixed(2)}</b></span>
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
