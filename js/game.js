// Main game loop, 3D scene composition, dynamic excavation pit, site props,
// 6 architectural tools (build, laser measure, spec inspector, paint, decor, diagnostics),
// solar PV roof array, 3D axis grid, cutaway/X-ray/thermal views, save/load & camera controls
(function () {
  const SAVE_KEY = "takumi_house_save_v1";

  class HouseGame {
    constructor() {
      this.canvas = document.getElementById("gl-canvas");
      this.engine = new Engine3D(this.canvas);
      this.plan = { shape: "rect", floors: 2, roofType: "gable", carport: "none", garden: "lawn", floorHeat: "none", vent: "type3", seismic: "grade3", interior: "ldk_island", room2f: "family", voidStyle: "standard" };
      this.bp = buildBlueprints(this.plan);
      this.town = window.TownManager ? new TownManager() : null;
      this.selectedLotId = (this.town && this.town.selectedLotId) || "C3";
      this.houseTitle = "マイホーム";
      this.inPlanning = false;
      this.tourMode = false;
      this._tourBackup = null;
      this._townReturnMode = "title";
      this.fpvMode = false;
      this.fpvSpot = "f1";
      this.fpvMove = { fwd: false, back: false, left: false, right: false };
      this._fpvBackup = null;
      this.craneYaw = 0; // live 3D mobile crane boom swing
      this.craneDrop = 0.25; // live 3D cable extension

      this.built = new Set();
      this.animStart = new Map();
      this.partProgress = new Map(); // unitKey -> hit / dig count
      this.holdState = null; // { part, start, dur }
      this.timingState = null; // { part, phase, speed, dir }
      this.craftPart = null;
      this.craft = new CraftWorkbench(document.getElementById("craft-panel"), {
        play: (s) => soundFX.play(s),
        vibrate: (ms) => { if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(ms); } catch {} },
        onComplete: (bonusPts, label) => this._onCraftDone(bonusPts, label),
        onCancel: () => { this.craftPart = null; },
        onCraneMove: (nx, ny) => { this.craneYaw = nx * 0.55; this.craneDrop = ny; },
      });
      this.lastSweepAt = 0;

      // Story events, weather & craftsmanship stats
      this.seenEvents = new Set();
      this.badges = [];
      this.masterPts = 0;
      this.neighbor = 50;
      this.satisfaction = 50;
      this.hasCat = false;
      this.rainTimer = 0;
      this.ambientLeafTimer = 0;
      this.eventQueue = [];
      this.eventOpen = false;

      this.stageIdx = 0;
      this.subIdx = 0;
      this.allDone = false;
      this.quality = 100;
      this.cost = 0;
      this.eventCost = 0;
      this.days = 1;
      this.viewMode = "full";
      this.showScaffolding = true;
      this.autoOrbit = false;
      this.guidesOn = true;
      this.inTitle = true;

      // Simulator tools state
      this.activeTool = "build"; // build | measure | inspect | paint | decor
      this.wideBrush = false;
      this.showGrid = false;
      this.thermalMode = false;
      this.measures = [];
      this.measurePending = null;
      this.inspectedPart = null;
      this.selectedDecor = "plant";
      this.decorRot = 0;
      this.decorHoverPos = null;
      this.placedDecor = [];
      this.decorSeq = 1;

      this.styles = this._defaultStyles();
      this.hoveredPart = null;
      this.beaconTimer = 0;

      this.ptr = { down: false, mode: null, x: 0, y: 0, lastX: 0, lastY: 0, moved: 0, isTouch: false };
      this.activePointers = new Map(); // multi-touch pointerId -> { x, y, type }
      this.pinchState = null; // { dist, midX, midY }
      this.keys = new Set();

      this.ui = new GameUI(this.bp, {
        onStartNew: () => this.openTown(),
        onOpenTown: () => this.openTown(),
        onSelectLot: (lotId) => this.selectLotAndPlan(lotId),
        onInspectTownPlot: (lotId, rec) => this.inspectTownPlot(lotId, rec),
        onReturnToTown: () => this.returnToTownFromPlan(),
        onTourPlot: (lotId, rec) => this.startTour(lotId, rec),
        onExitTour: () => this.exitTour(),
        onEnterFpv: (spot) => this.enterFpv(spot),
        onExitFpv: () => this.exitFpv(),
        onFpvSpot: (spot) => this.teleportFpv(spot),
        onFpvMove: (dir, on) => { this.fpvMove[dir] = !!on; },
        onToggleTourNight: () => {
          this.engine.timeOfDay = this.engine.timeOfDay > 0.65 ? 0.38 : 0.86;
          this.refreshUI();
        },
        onOpenPlanning: () => this.openPlanning(),
        onPlanChange: (patch, stylePatch) => this.applyPlanPreview(patch, stylePatch),
        onPlanApprove: (meta) => this.approvePlanAndStart(meta),
        onContinue: () => this.continueGame(),
        onFocusNext: () => this.focusRemaining(),
        onAutoStep: () => this.autoFinishSubstep(),
        onTimingHit: () => this.resolveTimingHit(),
        onTimingCancel: () => this.cancelTiming(),
        onEventClosed: () => this._onEventClosed(),
        onSetView: (v) => this.setView(v),
        onSetTool: (tool) => this.setTool(tool),
        onToggleBrush: () => {
          soundFX.unlock(); soundFX.play("pop");
          this.wideBrush = !this.wideBrush;
          this.refreshUI();
        },
        onToggleGrid: () => {
          soundFX.unlock(); soundFX.play("pop");
          this.showGrid = !this.showGrid;
          this.refreshUI();
          if (!document.getElementById("diag-backdrop").classList.contains("hidden")) this.ui.openDiagnostics();
        },
        onToggleThermal: () => {
          soundFX.unlock(); soundFX.play("pop");
          this.thermalMode = !this.thermalMode;
          this.refreshUI();
        },
        onClearMeasures: () => {
          this.measures = [];
          this.measurePending = null;
          this.refreshUI();
        },
        onSelectDecor: (id) => {
          soundFX.unlock(); soundFX.play("pop");
          this.selectedDecor = id;
          this.refreshUI();
        },
        onRotateDecor: () => {
          soundFX.unlock(); soundFX.play("rotate");
          this.decorRot += Math.PI * 0.25;
        },
        onClearDecor: () => {
          this.placedDecor = [];
          this.saveGame();
          this.refreshUI();
        },
        onToggleScaffolding: () => { this.showScaffolding = !this.showScaffolding; this.refreshUI(); },
        onToggleAutoOrbit: () => { this.autoOrbit = !this.autoOrbit; this.refreshUI(); },
        onSetTime: (t) => { this.engine.timeOfDay = M3.clamp(t, 0, 1); this.refreshUI(); },
        onSetStyle: (key, val) => {
          soundFX.unlock(); soundFX.play("paint");
          this.styles[key] = val;
          this.saveGame();
          this.refreshUI();
        },
        onToggleAudio: () => {
          soundFX.unlock(); soundFX.enabled = !soundFX.enabled;
          if (soundFX.enabled) soundFX.play("pop");
          this.refreshUI();
        },
        onToggleGuides: () => { this.guidesOn = !this.guidesOn; this.refreshUI(); },
        onResetCamera: () => this.resetCamera(),
        onScreenshot: () => this.exportScreenshot(),
        onResetAll: () => {
          localStorage.removeItem(SAVE_KEY);
          this.resetState();
          this.inTitle = false;
          this.ui.hideTitle();
          this.refreshUI();
          this.ui.showBanner("更地リセット", "新しい家づくりを開始！", "遣り方（木杭・水糸）から始めましょう");
          this._queueEvents(0, 0, "before");
        },
        getState: () => this.getUiState(),
        getDiagnostics: () => this.computeDiagnostics(),
      });

      this.hasSave = this._checkSave();
      const sharedCode = new URLSearchParams(location.search).get("p");
      const decoded = sharedCode && window.PLAN_META ? window.PLAN_META.decodePlanCode(sharedCode) : null;
      if (decoded) {
        this.plan = { ...this.plan, ...decoded.plan };
        this.styles = { ...this._defaultStyles(), ...decoded.styles };
        this.bp = buildBlueprints(this.plan);
        this.ui.bp = this.bp;
        this.openPlanning();
      } else {
        this.ui.showTitle(this.hasSave);
      }

      // Framing for live title diorama
      this.engine.cam.tYaw = 0.65; this.engine.cam.yaw = 0.65;
      this.engine.cam.tPitch = 0.48; this.engine.cam.pitch = 0.48;
      this.engine.cam.tDist = 18.8; this.engine.cam.dist = 18.8;
      this.engine.cam.tTarget = [-1.1, 1.2, 0.2]; this.engine.cam.target = [-1.1, 1.2, 0.2];

      this._bindInput();
      this.lastTime = performance.now();
      requestAnimationFrame((now) => this.loop(now));
    }

    _defaultStyles() {
      const out = {};
      for (const [k, opt] of Object.entries(this.bp.styleOptions)) out[k] = opt.default;
      return out;
    }

    _checkSave() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        return Array.isArray(data.built) && data.built.length > 0;
      } catch { return false; }
    }

    saveGame() {
      if (this.inTitle || this.tourMode) return;
      try {
        this.cost = this.computeDiagnostics().totalDone;
        localStorage.setItem(SAVE_KEY, JSON.stringify({
          built: Array.from(this.built),
          styles: this.styles,
          quality: this.quality,
          cost: this.cost,
          eventCost: this.eventCost,
          days: this.days,
          timeOfDay: this.engine.timeOfDay,
          placedDecor: this.placedDecor,
          seenEvents: Array.from(this.seenEvents),
          badges: this.badges,
          masterPts: this.masterPts,
          neighbor: this.neighbor,
          satisfaction: this.satisfaction,
          hasCat: this.hasCat,
          plan: this.plan,
          lotId: this.selectedLotId,
          houseTitle: this.houseTitle,
          v: 5,
        }));
      } catch {}
    }

    loadGame() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (data.plan) {
          this.plan = { shape: "rect", floors: 2, roofType: "gable", carport: "none", garden: "lawn", floorHeat: "none", vent: "type3", seismic: "grade3", interior: "ldk_island", room2f: "family", voidStyle: "standard", ...data.plan };
          this.bp = buildBlueprints(this.plan);
          this.ui.bp = this.bp;
        }
        this.resetState();
        // v1->v2 graceful migration: mark all valid saved IDs, and if Stage 12+ was already completed, auto-fill upgraded furniture
        for (const id of data.built || []) {
          if (this.bp.partMap[id]) this.built.add(id);
        }
        if ((data.v || 1) < 2 && data.built && data.built.length >= 700) {
          for (const p of this.bp.parts) this.built.add(p.id);
        }
        if (data.styles) this.styles = { ...this._defaultStyles(), ...data.styles };
        if (Array.isArray(data.placedDecor)) this.placedDecor = data.placedDecor;
        if (Array.isArray(data.seenEvents)) this.seenEvents = new Set(data.seenEvents);
        if (Array.isArray(data.badges)) this.badges = data.badges;
        if (typeof data.masterPts === "number") this.masterPts = data.masterPts;
        if (typeof data.neighbor === "number") this.neighbor = data.neighbor;
        if (typeof data.satisfaction === "number") this.satisfaction = data.satisfaction;
        if (typeof data.hasCat === "boolean") this.hasCat = data.hasCat;
        if (typeof data.quality === "number") this.quality = data.quality;
        if (typeof data.eventCost === "number") this.eventCost = data.eventCost;
        if (typeof data.lotId === "string") {
          this.selectedLotId = data.lotId;
          if (this.town) this.town.selectedLotId = data.lotId;
        }
        if (typeof data.houseTitle === "string") this.houseTitle = data.houseTitle;
        if (typeof data.days === "number") this.days = data.days;
        if (typeof data.timeOfDay === "number") this.engine.timeOfDay = data.timeOfDay;
        this._syncCursorToBuilt();
        // Always derive cost directly from exact built trade breakdown so HUD & Estimate modal match 100%!
        this.cost = this.computeDiagnostics().totalDone;
        return true;
      } catch { return false; }
    }

    resetState() {
      this.built.clear();
      this.animStart.clear();
      this.partProgress.clear();
      this.holdState = null;
      this.timingState = null;
      this.craftPart = null;
      this.craft.close(false);
      this.seenEvents.clear();
      this.badges = [];
      this.masterPts = 0;
      this.neighbor = 50;
      this.satisfaction = 50;
      this.hasCat = false;
      this.rainTimer = 0;
      this.eventQueue = [];
      this.eventOpen = false;
      this.ui.showTimingPanel(false);
      this.ui.showActionRing(null, 0, "");
      this.stageIdx = 0;
      this.subIdx = 0;
      this.allDone = false;
      this.quality = 100;
      this.cost = 0;
      this.eventCost = 0;
      this.days = 1;
      this.viewMode = "full";
      this.showScaffolding = true;
      this.autoOrbit = false;
      this.activeTool = "build";
      this.wideBrush = false;
      this.thermalMode = false;
      this.measures = [];
      this.measurePending = null;
      this.inspectedPart = null;
      this.placedDecor = [];
      this.styles = this._defaultStyles();
      this.engine.timeOfDay = 0.38;
      this.hoveredPart = null;
      this.beaconTimer = 0;
      this.ui.showInspector(null);
    }

    _syncCursorToBuilt() {
      for (let s = 0; s < this.bp.stages.length; s++) {
        const st = this.bp.stages[s];
        for (let ss = 0; ss < st.substeps.length; ss++) {
          if (st.substeps[ss].partIds.some((id) => !this.built.has(id))) {
            this.stageIdx = s;
            this.subIdx = ss;
            this.allDone = false;
            return;
          }
        }
      }
      this.allDone = true;
      this.stageIdx = this.bp.stages.length - 1;
      this.subIdx = this.bp.stages[this.stageIdx].substeps.length - 1;
      this.showScaffolding = false;
    }

    openTown() {
      soundFX.unlock(); soundFX.play("pop");
      this._townReturnMode = this.inPlanning ? "plan" : (this.inTitle ? "title" : "hud");
      if (this.town) this.ui.openTownModal(this.town);
      else this.openPlanning();
    }

    returnToTownFromPlan() {
      // Restore previous plan/styles when returning without approving a new build
      if (this._planBackup) {
        const b = this._planBackup;
        this._planBackup = null;
        this.plan = b.plan;
        this.styles = b.styles;
        this.selectedLotId = b.lotId;
        this.allDone = b.allDone;
        this.bp = buildBlueprints(this.plan);
        this.ui.bp = this.bp;
      }
      this.inPlanning = false;
      this._townReturnMode = this._planPrevMode || "title";
      this._planPrevMode = null;
      if (this.town) this.ui.openTownModal(this.town);
    }

    selectLotAndPlan(lotId) {
      soundFX.unlock(); soundFX.play("pop");
      if (!this._planBackup) {
        this._planBackup = { plan: { ...this.plan }, styles: { ...this.styles }, lotId: this.selectedLotId, allDone: this.allDone };
        this._planPrevMode = this._townReturnMode || (this.inTitle ? "title" : "hud");
      }
      this.selectedLotId = lotId;
      if (this.town) this.town.selectedLotId = lotId;
      this.openPlanning();
    }

    startTour(lotId, rec) {
      if (!rec || !rec.code || !window.PLAN_META) return;
      const decoded = window.PLAN_META.decodePlanCode(rec.code);
      if (!decoded) return;
      soundFX.unlock(); soundFX.play("stage_complete");
      if (!this.tourMode) {
        this._tourBackup = {
          plan: { ...this.plan }, styles: { ...this.styles }, lotId: this.selectedLotId,
          houseTitle: this.houseTitle, inTitle: this.inTitle, viewMode: this.viewMode,
          allDone: this.allDone,
        };
      }
      this.tourMode = true;
      this.inTitle = false;
      this.inPlanning = false;
      this.holdState = null;
      this.timingState = null;
      this.craftPart = null;
      this.hoveredPart = null;
      this.craft.close(false);
      this.ui.showTimingPanel(false);
      this.ui.showActionRing(null, 0, "");
      this.ui.showTooltip(null);
      this.ui.showInspector(null);
      this.ui.updateBeacons([]);
      this.selectedLotId = lotId;
      this.plan = { ...this.plan, ...decoded.plan };
      this.styles = { ...this._defaultStyles(), ...decoded.styles };
      this.bp = buildBlueprints(this.plan);
      this.ui.bp = this.bp;
      this.ui.hideTitle();
      this.ui.$("hud").classList.add("hidden");
      this.ui.showTourBanner(true, lotId, rec);
      this.viewMode = "street";
      this.engine.cam.tYaw = 0.62;
      this.engine.cam.tPitch = 0.42;
      this.engine.cam.tDist = 24.5;
      this.engine.cam.tTarget = [0, this.plan.floors === 3 ? 3.5 : 2.2, 0.2];
    }

    enterFpv(spotId = "f1") {
      soundFX.unlock(); soundFX.play("pop");
      if (!this.fpvMode) {
        this._fpvBackup = {
          viewMode: this.viewMode,
          fromTour: this.tourMode,
          autoOrbit: this.autoOrbit,
        };
      }
      this.fpvMode = true;
      this.autoOrbit = false;
      this.holdState = null;
      this.timingState = null;
      this.craftPart = null;
      this.hoveredPart = null;
      this.craft.close(false);
      this.ui.showTimingPanel(false);
      this.ui.showActionRing(null, 0, "");
      this.ui.showTooltip(null);
      this.ui.showInspector(null);
      this.ui.updateBeacons([]);
      this.ui.$("hud").classList.add("hidden");
      this.ui.$("tour-banner").classList.add("hidden");
      this.viewMode = "full";
      this.engine.fpv = this.engine.fpv || { active: false, x: 1.3, y: 2.05, z: 1.8, yaw: Math.PI, tYaw: Math.PI, pitch: -0.04, tPitch: -0.04 };
      this.engine.fpv.active = true;
      this.teleportFpv(spotId);
    }

    teleportFpv(spotId = "f1") {
      const fl = this.plan.floors || 2;
      const isL = this.plan.shape === "l_shape" || this.plan.shape === "l_west";
      const axCenter = this.plan.shape === "l_west" ? -2.5 * this.bp.M : 2.5 * this.bp.M;
      const roofY = this.bp.roofBaseY || (3.36 + (fl - 1) * 2.70);
      const spots = {
        porch: { x: -1.15, y: 1.85, z: 7.45, yaw: Math.PI - 0.14, pitch: 0.14 },
        f1:    { x: 0.55,  y: 1.96, z: 2.15, yaw: Math.PI - 0.34, pitch: -0.05 },
        annex: { x: axCenter, y: 1.96, z: -2.42, yaw: Math.PI, pitch: -0.04 },
        f2:    { x: 0.35,  y: 4.86, z: -0.35, yaw: 0.62, pitch: -0.08 },
        f3:    { x: 1.1,   y: 7.56, z: 1.85, yaw: Math.PI - 0.15, pitch: -0.04 },
        roof:  { x: 1.5,   y: roofY + 1.65, z: 1.55, yaw: Math.PI - 0.35, pitch: -0.08 },
      };
      const sp = spots[spotId] || spots.f1;
      if (spotId === "annex" && !isL) spotId = "f1";
      this.fpvSpot = spots[spotId] ? spotId : "f1";
      const f = this.engine.fpv;
      f.x = sp.x; f.y = sp.y; f.z = sp.z;
      f.yaw = sp.yaw; f.tYaw = sp.yaw;
      f.pitch = sp.pitch; f.tPitch = sp.pitch;
      this.ui.showFpvHud(true, this.plan, this.fpvSpot);
    }

    exitFpv() {
      if (!this.fpvMode) return;
      this.fpvMode = false;
      this.fpvMove = { fwd: false, back: false, left: false, right: false };
      if (this.engine.fpv) this.engine.fpv.active = false;
      this.ui.showFpvHud(false);
      const b = this._fpvBackup;
      this._fpvBackup = null;
      if (b) this.viewMode = b.viewMode;
      if (b && b.fromTour && this.tourMode) {
        this.ui.$("tour-banner").classList.remove("hidden");
      } else if (!this.inTitle && !this.inPlanning) {
        this.ui.$("hud").classList.remove("hidden");
        this.refreshUI();
      }
    }

    exitTour() {
      if (this.fpvMode) this.exitFpv();
      this.tourMode = false;
      this.ui.showTourBanner(false);
      if (this._tourBackup) {
        const b = this._tourBackup;
        this._tourBackup = null;
        this.plan = b.plan; this.styles = b.styles; this.selectedLotId = b.lotId;
        this.houseTitle = b.houseTitle; this.inTitle = b.inTitle; this.viewMode = b.viewMode;
        this.allDone = b.allDone;
        this.bp = buildBlueprints(this.plan);
        this.ui.bp = this.bp;
      }
      this.refreshUI();
      this.openTown();
    }

    inspectTownPlot(lotId, rec) {
      if (!rec || !rec.code || !window.PLAN_META) return;
      const decoded = window.PLAN_META.decodePlanCode(rec.code);
      if (!decoded) return;
      if (!this._planBackup) {
        this._planBackup = { plan: { ...this.plan }, styles: { ...this.styles }, lotId: this.selectedLotId, allDone: this.allDone };
        this._planPrevMode = this._townReturnMode || (this.inTitle ? "title" : "hud");
      }
      this.selectedLotId = lotId;
      if (this.town) this.town.selectedLotId = lotId;
      this.plan = { ...this.plan, ...decoded.plan };
      this.styles = { ...this._defaultStyles(), ...decoded.styles };
      this.bp = buildBlueprints(this.plan);
      this.ui.bp = this.bp;
      this.openPlanning();
    }

    openPlanning() {
      soundFX.unlock(); soundFX.play("pop");
      if (!this._planBackup) {
        this._planBackup = { plan: { ...this.plan }, styles: { ...this.styles }, lotId: this.selectedLotId, allDone: this.allDone };
        this._planPrevMode = this.inTitle ? "title" : "hud";
      }
      this.inTitle = false;
      this.inPlanning = true;
      this.ui.openPlanStudio();
      this._framePlanCamera();
    }

    _framePlanCamera() {
      const c = this.engine.cam;
      const f = this.plan.floors || 2;
      c.tYaw = 0.62;
      c.tPitch = this.plan.roofType === "flat" ? 0.56 : 0.44;
      c.tDist = f === 3 ? 22.8 : (f === 1 ? 16.5 : 18.8);
      c.tTarget = [0, f === 3 ? 3.8 : (f === 1 ? 1.4 : 2.5), this.plan.shape === "l_shape" ? -0.4 : 0.2];
    }

    applyPlanPreview(patch, stylePatch) {
      soundFX.unlock(); soundFX.play("pop");
      if (patch) {
        this.plan = { ...this.plan, ...patch };
        this.bp = buildBlueprints(this.plan);
        this.ui.bp = this.bp;
      }
      if (stylePatch) {
        this.styles = { ...this.styles, ...stylePatch };
      }
      this._framePlanCamera();
    }

    approvePlanAndStart(meta = {}) {
      soundFX.unlock(); soundFX.play("stage_complete");
      this._planBackup = null;
      this._planPrevMode = null;
      const chosenStyles = { ...this.styles };
      this.inPlanning = false;
      this.bp = buildBlueprints(this.plan);
      this.ui.bp = this.bp;
      this.resetState();
      this.styles = chosenStyles;
      this.inTitle = false;
      this.ui.hideTitle();
      this.resetCamera(true);
      this.refreshUI();
      if (this.town) {
        if (meta.owner) this.town.setNick(meta.owner);
        this.houseTitle = (meta.title || "").trim() || `${this.bp.getStyleItem(this.styles, "siding").name}の家`;
        const code = window.PLAN_META ? window.PLAN_META.encodePlanCode(this.plan, this.styles) : "";
        this.town.savePlot(this.selectedLotId, { owner: this.town.nick, title: this.houseTitle, code, status: "building" }).then((res) => {
          if (res && res.ok === false && res.error === "owned_by_other") {
            this.ui.showBanner("区画の共有通知", "他のプレイヤーの土地です", "ローカルで建築中（共有シートへは未登録）。街マップから空き地も選べます！", 3600);
          }
        });
      }
      this.ui.showBanner("建築確認済！着工", `区画 ${this.selectedLotId}・遣り方`, "カスタムプランの建築を土台から始めましょう！");
      this.badges.push("建築確認済");
      this.saveGame();
      this._queueEvents(0, 0, "before");
    }

    startNew() {
      this.openTown();
    }

    continueGame() {
      soundFX.unlock(); soundFX.play("pop");
      this.loadGame();
      this.inTitle = false;
      this.ui.hideTitle();
      this.viewMode = this.allDone ? "full" : this.bp.stages[this.stageIdx].preferredView;
      this.resetCamera(true);
      this.refreshUI();
    }

    setTool(tool) {
      soundFX.unlock(); soundFX.play("pop");
      this.activeTool = tool;
      this.measurePending = null;
      if (tool !== "inspect") this.ui.showInspector(null);
      if (tool !== "decor") this.decorHoverPos = null;
      this.refreshUI();
    }

    resetCamera(forActive = false) {
      const c = this.engine.cam;
      if (this.allDone || !forActive) {
        c.tYaw = 0.62; c.tPitch = 0.50; c.tDist = 18.2; c.tTarget = [0, 2.3, 0.2];
        return;
      }
      if (this.stageIdx <= 6) {
        c.tYaw = 0.68; c.tPitch = 0.66; c.tDist = 14.5; c.tTarget = [0, 0.0, 0.0];
      } else if (this.stageIdx <= 10) {
        c.tYaw = 0.64; c.tPitch = 0.44; c.tDist = 17.5; c.tTarget = [0, 2.8, 0.0];
      } else if (this.stageIdx <= 12) {
        c.tYaw = 0.52; c.tPitch = 0.62; c.tDist = 14.8; c.tTarget = [0, this.viewMode === "f2" ? 4.0 : 1.7, 0.0];
      } else {
        c.tYaw = 0.58; c.tPitch = 0.48; c.tDist = 19.2; c.tTarget = [0, 2.1, 0.5];
      }
    }

    setView(v) {
      this.viewMode = v;
      if (v === "foundation") {
        this.engine.cam.tPitch = Math.max(0.62, this.engine.cam.tPitch);
        this.engine.cam.tTarget = [0, 0.1, 0];
      } else if (v === "f1") this.engine.cam.tTarget = [0, 1.35, 0];
      else if (v === "f2") this.engine.cam.tTarget = [0, 4.0, 0];
      else if (v === "f3") this.engine.cam.tTarget = [0, 6.7, 0];
      else if (v === "street") {
        this.engine.cam.tYaw = 0.62;
        this.engine.cam.tPitch = 0.46;
        this.engine.cam.tDist = 36.5;
        this.engine.cam.tTarget = [0, 2.2, 0.0];
      } else this.engine.cam.tTarget = [0, this.plan.floors === 3 ? 3.5 : 2.2, 0.2];
      this.refreshUI();
    }

    getUiState() {
      const selectedLot = this.town ? this.town.getLot(this.selectedLotId) : { id: "C3", zoneShort: "住居60/200", covLimit: 60, farLimit: 200, lotM2: 120 };
      return {
        plan: this.plan, bp: this.bp, selectedLot, inTitle: this.inTitle, inPlanning: this.inPlanning,
        townReturnMode: this._townReturnMode || "title",
        ownerNick: (this.town && this.town.nick) || "",
        stageIdx: this.stageIdx, subIdx: this.subIdx, built: this.built, allDone: this.allDone,
        quality: this.quality, cost: this.cost, days: this.days, viewMode: this.viewMode,
        showScaffolding: this.showScaffolding, autoOrbit: this.autoOrbit,
        timeOfDay: this.engine.timeOfDay, audioOn: soundFX.enabled, guidesOn: this.guidesOn,
        styles: this.styles, activeTool: this.activeTool, wideBrush: this.wideBrush,
        showGrid: this.showGrid, thermalMode: this.thermalMode,
        selectedDecor: this.selectedDecor, measurePending: !!this.measurePending,
        masterPts: this.masterPts, neighbor: this.neighbor, satisfaction: this.satisfaction, badges: this.badges,
      };
    }

    // ---- Site Event Queue & Effects ----
    _queueEvents(sIdx, subIdx, when) {
      for (const ev of GUIDE_DATA.SITE_EVENTS) {
        if (ev.triggerStage === sIdx && ev.triggerSub === subIdx && ev.when === when && !this.seenEvents.has(ev.id)) {
          this.seenEvents.add(ev.id);
          this.eventQueue.push(ev);
        }
      }
      if (!this.eventOpen && this.eventQueue.length) this._openNextEvent();
    }

    _openNextEvent() {
      const ev = this.eventQueue.shift();
      if (!ev) { this.eventOpen = false; return; }
      this.eventOpen = true;
      this.holdState = null;
      this.timingState = null;
      this.craftPart = null;
      this.craft.close(false);
      this.hoveredPart = null;
      this.ui.showTooltip(null);
      this.ui.showTimingPanel(false);
      this.ui.showActionRing(null, 0, "");
      if (ev.isRain) this.rainTimer = 10.0;
      if (ev.isConfetti) {
        this.engine.spawnParticles([0, 6.2, 0.5], 55, "#ffd166", { rainbow: true, speed: 7.2, upBias: 4.8, gravity: 4.0, life: 1.9, size: 0.13 });
        soundFX.play("grand_complete");
      } else {
        soundFX.play("sub_complete");
      }
      this.ui.openEvent(ev, (choice) => {
        const eff = choice.effect || {};
        if (eff.quality) this.quality = M3.clamp(this.quality + eff.quality, 0, 100);
        if (eff.neighbor) this.neighbor += eff.neighbor;
        if (eff.satisfaction) this.satisfaction += eff.satisfaction;
        if (eff.masterPts) this.masterPts += eff.masterPts;
        if (eff.cost) this.eventCost += eff.cost;
        if (eff.badge && !this.badges.includes(eff.badge)) this.badges.push(eff.badge);
        if (choice.styleSet) {
          this.styles = { ...this.styles, ...choice.styleSet };
        }
        if (ev.spawnCat) this.hasCat = true;
        if (ev.isRain) this.rainTimer = 3.2;
        this.saveGame();
        this.refreshUI();
      });
    }

    _onEventClosed() {
      this.eventOpen = false;
      if (this.eventQueue.length) {
        setTimeout(() => this._openNextEvent(), 220);
      } else if (this.allDone) {
        setTimeout(() => this.ui.openComplete(this.quality, this.days, this.cost), 360);
      }
    }

    // ---- Realistic Step-by-Step Build Interactions (Hit / Dig / Hold / Timing / Sweep) ----
    _interactBuildPart(part, isDrag = false) {
      if (this.eventOpen || this.allDone || this.built.has(part.id)) return;
      const g = GUIDE_DATA.getSubGuide(part.stageIndex, part.subIdx);
      const uKey = part.groupId || part.id;

      // Never allow careless finger-drag wiping on precision / workbench tasks!
      const workbenchModes = ["screw", "trowel", "cut", "level", "wire", "compact", "crane"];
      if (isDrag && (g.mode === "hit" || g.mode === "hold" || g.mode === "timing" || workbenchModes.includes(g.mode))) return;

      if (workbenchModes.includes(g.mode)) {
        if (!this.craft.isOpen()) {
          soundFX.play("pop");
          this.craftPart = part;
          this.hoveredPart = null;
          this.ui.showTooltip(null);
          this.craft.open(g.mode, g.badge, part.label, {
            foam: !!g.foam,
            slope: !!g.slope,
            screwKind: g.screwKind || "wrench",
            trowelKind: g.trowelKind || "slab",
            isRidge: !!g.isRidge,
          });
        }
        return;
      }

      if (g.mode === "timing") {
        if (!this.timingState) {
          soundFX.play("pop");
          this.timingState = { part, phase: 0.12, dir: 1, speed: 1.08 };
          this.ui.showTimingPanel(true, g.badge, part.label, 12);
        }
        return;
      }

      if (g.mode === "hold") {
        if (!this.holdState) {
          soundFX.play("pop");
          this.holdState = { part, start: performance.now(), dur: 380 };
        }
        return;
      }

      if (g.mode === "hit" || g.mode === "dig") {
        const now = performance.now();
        if (isDrag && now - this.lastSweepAt < 230) return;
        this.lastSweepAt = now;
        const needed = g.hits || 2;
        const cur = (this.partProgress.get(uKey) || 0) + 1;
        if (cur < needed) {
          this.partProgress.set(uKey, cur);
          const sub = this.bp.stages[part.stageIndex].substeps[part.subIdx];
          soundFX.play(sub.sound);
          if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(8); } catch {}
          this.engine.spawnParticles(part.pos, 5, sub.fxColor, { speed: 1.8, upBias: 1.7, size: 0.08 });
          const sp = this.engine.worldToScreen(part.pos);
          if (sp) {
            const label = g.mode === "dig" ? "表土はぎ!" : `${cur}/${needed}`;
            this.ui.spawnFloat(label, sp.x, sp.y - 16, "#ffe066");
          }
          return;
        }
        this.partProgress.delete(uKey);
        this.masterPts += 1;
        this.placePart(part);
        return;
      }

      // Careful sweep mode (rate-limited so it feels rhythmic, never instant erase)
      const now = performance.now();
      if (isDrag && now - this.lastSweepAt < 145) return;
      this.lastSweepAt = now;
      this.placePart(part);
    }

    resolveTimingHit() {
      const ts = this.timingState;
      if (!ts) return;
      const pct = ts.phase * 100;
      const part = ts.part;
      const sp = this.engine.worldToScreen(part.pos);

      if (pct >= 42 && pct <= 58) {
        // PERFECT MASTER HIT!
        this.timingState = null;
        this.ui.showTimingPanel(false);
        this.quality = M3.clamp(this.quality + 0.6, 0, 100);
        this.masterPts += 8;
        this.satisfaction += 2;
        soundFX.play("sub_complete");
        if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate([12, 30, 18]); } catch {}
        this.engine.spawnParticles(part.pos, 14, "#ffd166", { rainbow: true, speed: 3.4, upBias: 2.8, size: 0.10 });
        if (sp) this.ui.spawnFloat("✨ 匠！極上!", sp.x, sp.y - 20, "#ffd166");
        this.placePart(part);
      } else if (pct >= 30 && pct <= 70) {
        // GOOD PASS!
        this.timingState = null;
        this.ui.showTimingPanel(false);
        this.masterPts += 3;
        soundFX.play("pop");
        if (sp) this.ui.spawnFloat("👍 合格！", sp.x, sp.y - 16, "#7ef2b8");
        this.placePart(part);
      } else {
        // Retry gently!
        soundFX.play("strip");
        if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(25); } catch {}
        if (sp) this.ui.spawnFloat("もう一回!", sp.x, sp.y - 16, "#ff9977");
      }
    }

    _onCraftDone(bonusPts, label) {
      const part = this.craftPart;
      this.craftPart = null;
      if (!part || this.built.has(part.id)) return;
      const g = GUIDE_DATA.getSubGuide(part.stageIndex, part.subIdx);
      const batchSize = g.batch || 1;
      this.masterPts += bonusPts || 5;
      this.quality = M3.clamp(this.quality + 0.35, 0, 100);
      this.satisfaction += 1;
      const sp = this.engine.worldToScreen(part.pos);
      if (sp) this.ui.spawnFloat(label, sp.x, sp.y - 20, "#ffd166");

      // Place clicked part + nearest unbuilt parts up to batchSize for brisk, joyful pacing!
      const sub = this.bp.stages[part.stageIndex].substeps[part.subIdx];
      const rem = sub.partIds
        .map((id) => this.bp.partMap[id])
        .filter((p) => !this.built.has(p.id) && p.id !== part.id)
        .sort((a, b) => M3.dist(a.pos, part.pos) - M3.dist(b.pos, part.pos));

      this.placePart(part);
      let extra = batchSize - 1;
      const seenGroups = new Set([part.groupId || part.id]);
      for (const np of rem) {
        if (extra <= 0 || this.stageIdx !== part.stageIndex || this.subIdx !== part.subIdx) break;
        const gk = np.groupId || np.id;
        if (seenGroups.has(gk) || this.built.has(np.id)) continue;
        seenGroups.add(gk);
        extra--;
        this.placePart(np, true);
      }
    }

    cancelTiming() {
      this.timingState = null;
      this.ui.showTimingPanel(false);
    }

    refreshUI() {
      this.cost = this.computeDiagnostics().totalDone;
      this.ui.updateHUD(this.getUiState());
    }

    // Live architectural performance & itemized cost estimate
    computeDiagnostics() {
      const roof = this.bp.getStyleItem(this.styles, "roof");
      const insul = this.bp.getStyleItem(this.styles, "insul");
      const sash = this.bp.getStyleItem(this.styles, "sash");
      const ventBonus = this.plan.vent === "type1" ? -0.04 : 0;
      const ua = M3.clamp(insul.uaBase + (sash.uw - 1.35) * 0.14 + ventBonus, 0.22, 0.72);
      const insulGrade = ua <= 0.26 ? 7 : ua <= 0.46 ? 6 : 5;
      const zehTag = insulGrade === 7 ? "G3最高等級" : insulGrade === 6 ? "HEAT20 G2" : "ZEH水準";
      const cVal = insul.id === "insul_neoma" ? "0.4" : (insul.id === "insul_urethane" ? "0.6" : "1.2");

      const damperBonus = this.plan.seismic === "damper" ? 18 : 0;
      const seismicMargin = Math.round(138 - (roof.weight || 0.5) * 28 + damperBonus);
      const seismicLabel = this.plan.seismic === "damper" ? "耐震3＋制震" : roof.name;
      const floorHeatLabel = { none: "なし", electric: "電気PTC", hotwater: "温水式" }[this.plan.floorHeat || "none"];
      const ventLabel = this.plan.vent === "type1" ? "第1種全熱" : "第3種換気";

      const lot = this.town ? this.town.getLot(this.selectedLotId) : { id: "C3", zoneName: "第一種住居", covLimit: 60, farLimit: 200, lotM2: 120.0 };
      const fp = this.bp.footprintM2 || 39.7;
      const cov = Math.round((fp / lot.lotM2) * 1000) / 10;
      const far = Math.round(((fp * (this.plan.floors || 2)) / lot.lotM2) * 1000) / 10;
      const lawChecks = [
        { title: "建ぺい率 / 容積率（法52・53条）", detail: `区画${lot.id} (${lot.zoneName})：${cov}%/上限${lot.covLimit}%・${far}%/上限${lot.farLimit}%`, status: cov <= lot.covLimit && far <= lot.farLimit ? "✓ 適合" : "⚠ 要確認" },
        { title: "24時間換気設備（法28条の2）", detail: `${ventLabel}（換気回数 0.5回/h以上確保）`, status: "✓ 適合" },
        { title: "採光有効面積（法28条）", detail: "南面大開口サッシ等により居室床の1/7以上", status: "✓ 適合" },
        { title: "階段寸法（施行令23条）", detail: this.plan.floors === 1 ? "平屋建（階段該当なし）" : "蹴上219mm(≤230)・踏面250mm(≥150)", status: "✓ 適合" },
        { title: "構造規定（法20条）", detail: this.plan.floors === 3 ? "3階建：許容応力度計算（構造計算）対象" : "壁量計算＋N75剛床＋直下率確認済", status: "✓ 適合" },
        { title: "省エネ基準（建築物省エネ法）", detail: `UA値 ${ua.toFixed(2)} / 断熱等級 ${insulGrade}（2025義務化基準超過）`, status: "✓ 適合" },
      ];
      const sunY = Math.max(0, this.engine.getAtmosphere().sunDir[1]);
      const pvKw = roof.hasSolar ? roof.solarKw * M3.clamp(sunY * 1.15, 0, 1) * (1 - this.engine.getAtmosphere().night * 0.95) : 0;
      const pvSavings = roof.hasSolar ? Math.round(roof.solarKw * 1080 * 32) : 0;

      const tradeBuckets = [
        { name: "1. 仮設・土工・ベタ基礎", stages: [0, 1, 2, 3, 4, 5, 6] },
        { name: "2. 木工事・構造軸組", stages: [7, 8] },
        { name: "3. サッシ・防水・屋根・外壁", stages: [9, 10] },
        { name: "4. 電気配線・断熱・ボード", stages: [11] },
        { name: "5. 内装・階段・キッチン・家具", stages: [12] },
        { name: "6. 外構・設備・植栽", stages: [13] },
      ];
      let totalDone = 0, totalPlan = 0;
      const trades = tradeBuckets.map((tb) => {
        let done = 0, plan = 0;
        for (const sIdx of tb.stages) {
          for (const sub of this.bp.stages[sIdx].substeps) {
            const units = new Set(sub.partIds.map((id) => this.bp.partMap[id].groupId || id));
            const doneUnits = new Set(sub.partIds.filter((id) => this.built.has(id)).map((id) => this.bp.partMap[id].groupId || id));
            plan += units.size * sub.costPer;
            done += doneUnits.size * sub.costPer;
          }
        }
        totalDone += done; totalPlan += plan;
        return { name: tb.name, done, plan };
      });
      // Extra costs for custom equipment specs (floor heating / Type-1 vent / seismic damper / carport / garden / custom interiors)
      const optPlanCost =
        (this.plan.floorHeat === "hotwater" ? 850000 : (this.plan.floorHeat === "electric" ? 550000 : 0)) +
        (this.plan.vent === "type1" ? 950000 : 0) +
        (this.plan.seismic === "damper" ? 680000 : 0) +
        (this.plan.carport === "wide" ? 780000 : (this.plan.carport === "single" ? 360000 : 0)) +
        (this.plan.garden === "deck" ? 450000 : (this.plan.garden === "zen" ? 380000 : (this.plan.garden === "terrace" ? 420000 : 0))) +
        ({ wamodern: 480000, cafe_loft: 380000, theater_luxe: 680000 }[this.plan.interior] || 0) +
        (this.plan.floors >= 2 ? ({ suite: 520000, gym_hobby: 640000, atelier: 320000 }[this.plan.room2f] || 0) : 0) +
        (this.plan.floors >= 2 && this.plan.voidStyle === "atrium" ? 420000 : 0);
      if (optPlanCost > 0) {
        trades.push({ name: "7. 特注仕様（床暖/換気/制震/CP）", done: optPlanCost, plan: optPlanCost });
        totalDone += optPlanCost; totalPlan += optPlanCost;
      }
      const decorCost = this.placedDecor.reduce((acc, d) => {
        const meta = this.bp.decorCatalog.find((c) => c.id === d.kind);
        return acc + (meta ? meta.price : 0);
      }, 0);
      if (decorCost > 0) {
        trades.push({ name: "8. 追加家具・デコレーション", done: decorCost, plan: decorCost });
        totalDone += decorCost; totalPlan += decorCost;
      }
      if (this.eventCost > 0) {
        trades.push({ name: "9. 式典・検査・諸経費", done: this.eventCost, plan: this.eventCost });
        totalDone += this.eventCost; totalPlan += this.eventCost;
      }

      return {
        ua, insulGrade, zehTag, cVal, seismicMargin, seismicLabel, roofName: roof.name,
        floorHeatLabel, ventLabel, lawChecks, cov, far,
        hasSolar: !!roof.hasSolar, pvKw, pvSavings,
        floorAreaM2: this.bp.floorAreaM2 || 79.5,
        tsubo: this.bp.tsubo || 24.0,
        floors: this.plan.floors || 2,
        trades, totalDone, totalPlan,
        thermalMode: this.thermalMode, showGrid: this.showGrid,
      };
    }

    getActiveSub() {
      if (this.allDone) return null;
      return this.bp.stages[this.stageIdx].substeps[this.subIdx];
    }

    getRemainingParts() {
      const sub = this.getActiveSub();
      if (!sub) return [];
      return sub.partIds.filter((id) => !this.built.has(id)).map((id) => this.bp.partMap[id]);
    }

    isSubCompleted(sIdx, subIdx) {
      if (this.allDone) return true;
      if (this.stageIdx > sIdx) return true;
      if (this.stageIdx === sIdx && this.subIdx > subIdx) return true;
      return this.bp.stages[sIdx].substeps[subIdx].partIds.every((id) => this.built.has(id));
    }

    focusRemaining() {
      const rem = this.getRemainingParts();
      if (!rem.length) return;
      this.beaconTimer = 3.5;
      let sx = 0, sy = 0, sz = 0;
      for (const p of rem) { sx += p.pos[0]; sy += p.pos[1]; sz += p.pos[2]; }
      this.engine.cam.tTarget = [sx / rem.length, sy / rem.length, sz / rem.length];
      soundFX.unlock(); soundFX.play("pop");
    }

    autoFinishSubstep() {
      if (this.allDone) return;
      soundFX.unlock();
      const rem = this.getRemainingParts();
      if (!rem.length) return;
      this.quality = Math.max(72, this.quality - 1.4);
      rem.forEach((p, idx) => {
        setTimeout(() => { if (!this.built.has(p.id)) this.placePart(p, true); }, Math.min(idx * 22, 460));
      });
    }

    placePart(part, silent = false) {
      if (this.built.has(part.id)) return;
      const sub = this.bp.stages[part.stageIndex].substeps[part.subIdx];
      let targets = part.groupId
        ? sub.partIds.map((id) => this.bp.partMap[id]).filter((p) => p.groupId === part.groupId && !this.built.has(p.id))
        : [part];

      // Wide brush sweeps neighboring unbuilt active parts inside 1.25m radius!
      if (!silent && this.wideBrush && !part.groupId) {
        const extra = sub.partIds
          .map((id) => this.bp.partMap[id])
          .filter((p) => !this.built.has(p.id) && p.id !== part.id && M3.dist(p.pos, part.pos) < 1.35);
        targets = targets.concat(extra);
      }

      const addedGroups = new Set();
      for (const bpItem of targets) {
        this.built.add(bpItem.id);
        this.animStart.set(bpItem.id, this.engine.elapsed);
        addedGroups.add(bpItem.groupId || bpItem.id);
      }
      this.cost += sub.costPer * addedGroups.size;

      if (!silent || Math.random() < 0.35) soundFX.play(sub.sound);
      if (!silent && this.ptr.isTouch && navigator.vibrate) {
        try { navigator.vibrate(10); } catch {}
      }
      this.engine.spawnParticles(part.pos, part.digCell !== null ? 9 : 7, sub.fxColor, {
        speed: part.digCell !== null ? 3.2 : 2.2,
        upBias: part.digCell !== null ? 2.8 : 1.9,
        size: part.digCell !== null ? 0.11 : 0.08,
      });

      const sp = this.engine.worldToScreen(part.pos);
      if (sp && (!silent || Math.random() < 0.25)) {
        this.ui.spawnFloat(sub.popLabel, sp.x, sp.y - 12, sub.color === "#f0b429" ? "#ffe999" : "#ffffff");
      }

      const leftIds = sub.partIds.filter((id) => !this.built.has(id));
      if (!leftIds.length) {
        this._advanceSubstep();
      } else {
        if (this.viewMode === "f1" && leftIds.every((id) => this.bp.partMap[id].layer === "f2_int")) {
          this.setView("f2");
        }
        this.saveGame();
        this.refreshUI();
      }
    }

    _advanceSubstep() {
      this.hoveredPart = null;
      this.ui.showTooltip(null);
      this.craftPart = null;
      this.craft.close(false);
      const doneStageIdx = this.stageIdx;
      const doneSubIdx = this.subIdx;
      const stage = this.bp.stages[this.stageIdx];
      const nextSub = this.subIdx + 1;
      if (nextSub < stage.substeps.length) {
        this.subIdx = nextSub;
        const nsub = stage.substeps[nextSub];
        this.days += stage.days / stage.substeps.length;
        soundFX.play("sub_complete");
        if (nsub.autoView) this.setView(nsub.autoView);
        const g = GUIDE_DATA.getSubGuide(this.stageIdx, nextSub);
        this.ui.showBanner(`工程 ${this.stageIdx + 1} 進行中`, `次：${nsub.name}`, g.badge + "｜" + g.action, 2500);
        this._queueEvents(doneStageIdx, doneSubIdx, "after");
        this._queueEvents(this.stageIdx, this.subIdx, "before");
      } else {
        const nextStage = this.stageIdx + 1;
        this.days += 1.5;
        if (this.stageIdx === 7) {
          this.engine.spawnParticles([0, 7.2, 0], 45, "#ffd166", { rainbow: true, speed: 6.5, upBias: 4.5, gravity: 4.5, life: 1.6, size: 0.12 });
          soundFX.play("grand_complete");
        } else if (nextStage >= this.bp.stages.length) {
          this.engine.spawnParticles([0, 6.2, 1.5], 60, "#ffd166", { rainbow: true, speed: 7.5, upBias: 5.0, gravity: 4.2, life: 2.0, size: 0.13 });
          soundFX.play("grand_complete");
        } else {
          soundFX.play("stage_complete");
        }
        if (nextStage >= this.bp.stages.length) {
          this.allDone = true;
          this.showScaffolding = false;
          if (this.town && window.PLAN_META) {
            const code = window.PLAN_META.encodePlanCode(this.plan, this.styles);
            this.town.savePlot(this.selectedLotId, { owner: this.town.nick, title: this.houseTitle, code, status: "done" });
          }
          this.viewMode = "full";
          this.engine.cam.tYaw = 0.62; this.engine.cam.tPitch = 0.42;
          this.engine.cam.tDist = 18.8; this.engine.cam.tTarget = [0, 2.3, 0.4];
          this.saveGame();
          this.refreshUI();
          this._queueEvents(doneStageIdx, doneSubIdx, "after");
          if (!this.eventOpen) {
            setTimeout(() => this.ui.openComplete(this.quality, this.days, this.cost), 900);
          }
          return;
        }
        this.ui.showBanner(`工程 ${this.stageIdx + 1} 完了！`, stage.title, stage.completeNote, 2600);
        this.stageIdx = nextStage;
        this.subIdx = 0;
        const ns = this.bp.stages[nextStage];
        if (ns.preferredView) this.viewMode = ns.preferredView;
        if (ns.index === 13) this.showScaffolding = false;
        this.resetCamera(true);
        this._queueEvents(doneStageIdx, doneSubIdx, "after");
        this._queueEvents(this.stageIdx, this.subIdx, "before");
      }
      this.saveGame();
      this.refreshUI();
    }

    exportScreenshot() {
      const a = document.createElement("a");
      a.download = `takumi-house-${Date.now()}.png`;
      a.href = this.canvas.toDataURL("image/png");
      a.click();
      this.ui.showBanner("撮影完了", "スクリーンショットを保存しました", "PNG画像をダウンロードしました", 1800);
    }

    // ---- Input Binding (Desktop Mouse + Full Smartphone Multi-Touch!) ----
    _bindInput() {
      const canvas = this.canvas;
      canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      const getPinchMetrics = () => {
        const pts = Array.from(this.activePointers.values());
        if (pts.length < 2) return null;
        const a = pts[0], b = pts[1];
        return {
          dist: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)),
          midX: (a.x + b.x) * 0.5,
          midY: (a.y + b.y) * 0.5,
        };
      };

      canvas.addEventListener("pointerdown", (e) => {
        if (this.inTitle || this.inPlanning) return;
        soundFX.unlock();
        try { canvas.setPointerCapture(e.pointerId); } catch {}
        const isTouch = e.pointerType === "touch";
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
        this.ptr.isTouch = isTouch;

        // 2+ fingers => enter smooth pinch-zoom + 2-finger pan mode immediately!
        if (this.activePointers.size >= 2) {
          this.ptr.mode = "pinch";
          this.pinchState = getPinchMetrics();
          this.autoOrbit = false;
          this.ui.showTooltip(null);
          return;
        }

        this.ptr.down = true;
        this.ptr.x = e.clientX; this.ptr.y = e.clientY;
        this.ptr.lastX = e.clientX; this.ptr.lastY = e.clientY;
        this.ptr.moved = 0;

        if (e.button === 2 || e.button === 1 || e.shiftKey) {
          this.ptr.mode = e.shiftKey ? "pan" : "orbit";
          canvas.classList.add("orbiting");
          return;
        }

        if (this.fpvMode) {
          this.ptr.mode = "fpv_look";
          canvas.classList.add("orbiting");
          return;
        }
        if (!this.tourMode && this.activeTool === "build" && !this.allDone && !this.eventOpen) {
          const hit = this.pickActivePart(e.clientX, e.clientY, isTouch ? 0.24 : 0);
          if (hit) {
            const g = GUIDE_DATA.getSubGuide(hit.stageIndex, hit.subIdx);
            if (["hit", "timing", "hold", "screw", "trowel", "cut", "level", "wire", "compact", "crane"].includes(g.mode)) {
              // Tap/hold/workbench builds deliberately; dragging rotates camera instead of blind-sweeping!
              this.ptr.mode = "tap_or_orbit";
              this.ptr.pendingBuildPart = hit;
              if (g.mode === "hold") this._interactBuildPart(hit, false);
              return;
            }
            this.ptr.mode = "build";
            this._interactBuildPart(hit, false);
            return;
          }
        }
        if (this.tourMode || this.activeTool === "build") {
          this.ptr.mode = "orbit";
          canvas.classList.add("orbiting");
          return;
        }
        // For measure / inspect / paint / decor, differentiate tap vs drag-orbit on pointerup
        this.ptr.mode = "tap_or_orbit";
      });

      canvas.addEventListener("pointermove", (e) => {
        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
        }
        const isTouch = e.pointerType === "touch";
        this.ptr.x = e.clientX; this.ptr.y = e.clientY;
        const dx = e.clientX - this.ptr.lastX;
        const dy = e.clientY - this.ptr.lastY;
        this.ptr.lastX = e.clientX; this.ptr.lastY = e.clientY;
        if (this.inTitle || this.inPlanning) return;

        // Multi-touch pinch zoom + 2-finger pan
        if (this.ptr.mode === "pinch" && this.activePointers.size >= 2) {
          const m = getPinchMetrics();
          if (m && this.pinchState) {
            const ratio = this.pinchState.dist / m.dist;
            this.engine.cam.tDist = M3.clamp(this.engine.cam.tDist * ratio, 6.2, 54.0);
            const mdx = m.midX - this.pinchState.midX;
            const mdy = m.midY - this.pinchState.midY;
            const c = this.engine.cam;
            const s = c.dist * 0.0014;
            const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
            c.tTarget[0] -= rx * mdx * s;
            c.tTarget[2] -= rz * mdx * s;
            c.tTarget[1] = M3.clamp(c.tTarget[1] + mdy * s, -0.5, 7.0);
            this.pinchState = m;
          }
          return;
        }

        if (this.ptr.down) {
          const tapThresh = isTouch ? 12 : 6;
          this.ptr.moved += Math.hypot(dx, dy);
          if (this.ptr.mode === "tap_or_orbit" && this.ptr.moved > tapThresh) {
            this.holdState = null;
            this.ui.showActionRing(null, 0, "");
            this.ptr.pendingBuildPart = null;
            this.ptr.mode = "orbit";
            canvas.classList.add("orbiting");
          }
          if (this.ptr.mode === "fpv_look" && this.engine.fpv && this.engine.fpv.active) {
            this.engine.fpv.tYaw -= dx * 0.0052;
            this.engine.fpv.tPitch = M3.clamp(this.engine.fpv.tPitch - dy * 0.0046, -0.78, 0.92);
            return;
          }
          if (this.ptr.mode === "orbit") {
            this.autoOrbit = false;
            this.engine.cam.tYaw -= dx * 0.0072;
            this.engine.cam.tPitch = M3.clamp(this.engine.cam.tPitch + dy * 0.0066, 0.14, 1.38);
            this.ui.showTooltip(null);
            return;
          }
          if (this.ptr.mode === "pan") {
            const c = this.engine.cam;
            const s = c.dist * 0.0014;
            const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
            c.tTarget[0] -= rx * dx * s;
            c.tTarget[2] -= rz * dx * s;
            c.tTarget[1] = M3.clamp(c.tTarget[1] + dy * s, -0.5, 7.0);
            return;
          }
          if (this.ptr.mode === "build") {
            const hit = this.pickActivePart(e.clientX, e.clientY, isTouch ? 0.24 : 0);
            if (hit) this._interactBuildPart(hit, true);
            this.hoveredPart = hit;
            return;
          }
        }

        // Skip sticky hover tooltip for touch fingers or during 3D tour / FPV walk
        if (isTouch || this.tourMode || this.fpvMode) return;

        // Hover feedback per tool (mouse/pen)
        if (this.activeTool === "build") {
          const hit = this.allDone ? null : this.pickActivePart(e.clientX, e.clientY);
          this.hoveredPart = hit;
          if (hit) {
            this.ui.showTooltip(hit, e.clientX, e.clientY, this.bp.stages[hit.stageIndex].substeps[hit.subIdx].name);
            canvas.style.cursor = "pointer";
          } else {
            this.ui.showTooltip(null);
            canvas.style.cursor = "grab";
          }
        } else if (this.activeTool === "inspect" || this.activeTool === "paint") {
          const hit = this.pickBuiltPart(e.clientX, e.clientY);
          this.hoveredPart = hit ? hit.part : null;
          if (hit) {
            const hint = this.activeTool === "inspect"
              ? "クリックで詳細仕様・実寸を表示"
              : (hit.part.styleKey ? "クリックで次の実在素材へ切替" : "この部材は塗装非対応");
            this.ui.showTooltip(hit.part, e.clientX, e.clientY, this.activeTool === "inspect" ? "検査ルーペ" : "仕上げ塗装", hint);
            canvas.style.cursor = "pointer";
          } else {
            this.ui.showTooltip(null);
            canvas.style.cursor = "crosshair";
          }
        } else if (this.activeTool === "decor") {
          this.decorHoverPos = this.pickPlacementSurface(e.clientX, e.clientY);
          this.ui.showTooltip(null);
          canvas.style.cursor = "crosshair";
        } else {
          this.hoveredPart = null;
          this.ui.showTooltip(null);
          canvas.style.cursor = "crosshair";
        }
      });

      const endPtr = (e) => {
        const isTouch = e.pointerType === "touch";
        const tapThresh = isTouch ? 12 : 6;
        const wasSingle = this.activePointers.size <= 1;
        this.activePointers.delete(e.pointerId);

        if (this.activePointers.size < 2) {
          this.pinchState = null;
          if (this.ptr.mode === "pinch" && this.activePointers.size === 1) {
            const rem = this.activePointers.values().next().value;
            this.ptr.lastX = rem.x; this.ptr.lastY = rem.y;
            this.ptr.mode = "orbit";
            return;
          }
        }

        if (wasSingle && !this.tourMode && !this.fpvMode && this.ptr.mode === "tap_or_orbit" && this.ptr.moved <= tapThresh) {
          if (this.activeTool === "build" && this.ptr.pendingBuildPart) {
            const g = GUIDE_DATA.getSubGuide(this.ptr.pendingBuildPart.stageIndex, this.ptr.pendingBuildPart.subIdx);
            if (g.mode !== "hold") this._interactBuildPart(this.ptr.pendingBuildPart, false);
          } else {
            this._handleToolTap(e.clientX, e.clientY, isTouch ? 0.14 : 0);
          }
        }
        if (this.activePointers.size === 0) {
          this.holdState = null;
          this.ptr.pendingBuildPart = null;
          this.ui.showActionRing(null, 0, "");
          this.ptr.down = false;
          this.ptr.mode = null;
          canvas.classList.remove("orbiting");
        }
      };
      canvas.addEventListener("pointerup", endPtr);
      canvas.addEventListener("pointercancel", (e) => {
        this.activePointers.delete(e.pointerId);
        if (this.activePointers.size === 0) {
          this.pinchState = null;
          this.ptr.down = false;
          this.ptr.mode = null;
          canvas.classList.remove("orbiting");
        }
      });

      canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.1 : 0.91;
        this.engine.cam.tDist = M3.clamp(this.engine.cam.tDist * factor, 6.2, 54.0);
      }, { passive: false });

      window.addEventListener("keydown", (e) => {
        const k = e.key.toLowerCase();
        this.keys.add(k);
        if (k === "r" && this.activeTool === "decor") {
          soundFX.unlock(); soundFX.play("rotate");
          this.decorRot += Math.PI * 0.25;
        }
      });
      window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    }

    _handleToolTap(clientX, clientY, extraPad = 0) {
      if (this.activeTool === "inspect") {
        const hit = this.pickBuiltPart(clientX, clientY, extraPad);
        if (hit) {
          this.inspectedPart = hit.part;
          soundFX.play("inspect");
          if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(8); } catch {}
          this.ui.showInspector(hit.part, this.styles);
        } else {
          this.inspectedPart = null;
          this.ui.showInspector(null);
        }
      } else if (this.activeTool === "paint") {
        const hit = this.pickBuiltPart(clientX, clientY, extraPad);
        if (hit && hit.part.styleKey) {
          const opt = this.bp.styleOptions[hit.part.styleKey];
          const curIdx = opt.items.findIndex((i) => i.id === this.styles[hit.part.styleKey]);
          const next = opt.items[(curIdx + 1) % opt.items.length];
          this.styles[hit.part.styleKey] = next.id;
          soundFX.play("paint");
          if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(12); } catch {}
          this.engine.spawnParticles(hit.point, 10, next.color, { speed: 2.2, upBias: 1.5, size: 0.08 });
          this.ui.spawnFloat(`🎨 ${next.name}`, clientX, clientY - 12, "#fff");
          this.saveGame();
          this.refreshUI();
        }
      } else if (this.activeTool === "measure") {
        const pt = this.pickWorldPoint(clientX, clientY, extraPad);
        if (!pt) return;
        soundFX.play("measure");
        if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(8); } catch {}
        if (!this.measurePending) {
          this.measurePending = pt;
        } else {
          const d = M3.dist(this.measurePending, pt);
          const mm = Math.round(d * 1000);
          const label = `${mm.toLocaleString("ja-JP")} mm` + (mm >= 1700 ? ` (${(d / 1.82).toFixed(1)}間)` : "");
          this.measures.push({ a: this.measurePending, b: pt, label });
          if (this.measures.length > 8) this.measures.shift();
          this.measurePending = null;
        }
        this.refreshUI();
      } else if (this.activeTool === "decor") {
        const pos = this.pickPlacementSurface(clientX, clientY);
        if (!pos) return;
        const meta = this.bp.decorCatalog.find((c) => c.id === this.selectedDecor);
        this.placedDecor.push({ id: `d_${this.decorSeq++}`, kind: this.selectedDecor, pos, rot: this.decorRot });
        this.cost += meta ? meta.price : 15000;
        soundFX.play("place_decor");
        if (this.ptr.isTouch && navigator.vibrate) try { navigator.vibrate(14); } catch {}
        this.engine.spawnParticles(pos, 8, "#f0e2c6", { speed: 1.8, upBias: 1.5, size: 0.07 });
        this.ui.spawnFloat(`${meta.icon} ${meta.name}`, clientX, clientY - 14, "#fff");
        this.saveGame();
        this.refreshUI();
      }
    }

    pickActivePart(clientX, clientY, extraPad = 0) {
      const rem = this.getRemainingParts();
      if (!rem.length) return null;
      const { ro, rd } = this.engine.screenToRay(clientX, clientY);
      let best = null, bestT = Infinity;
      for (const p of rem) {
        const hitPos = p.digCell !== null ? [p.pos[0], -0.29, p.pos[2]] : p.pos;
        const t = M3.rayOBB(ro, rd, hitPos, p.size, p.rot, p.pad + extraPad);
        if (t !== null && t < bestT) { bestT = t; best = p; }
      }
      return best;
    }

    pickBuiltPart(clientX, clientY, extraPad = 0) {
      const { ro, rd } = this.engine.screenToRay(clientX, clientY);
      let best = null, bestT = Infinity;
      for (const p of this.bp.parts) {
        if (!this.built.has(p.id) || p.digCell !== null) continue;
        const vis = this._layerVis(p);
        if (!vis.visible || vis.alphaMul < 0.25) continue;
        const t = M3.rayOBB(ro, rd, p.pos, p.size, p.rot, 0.02 + extraPad);
        if (t !== null && t < bestT) { bestT = t; best = p; }
      }
      if (!best) return null;
      return { part: best, t: bestT, point: M3.add(ro, M3.scale(rd, bestT)) };
    }

    pickWorldPoint(clientX, clientY, extraPad = 0) {
      const hit = this.pickBuiltPart(clientX, clientY, extraPad);
      if (hit) {
        // Snap gently to 10mm for clean architectural measurements
        return hit.point.map((v) => Math.round(v * 100) / 100);
      }
      const { ro, rd } = this.engine.screenToRay(clientX, clientY);
      if (Math.abs(rd[1]) < 1e-4) return null;
      const t = -ro[1] / rd[1];
      if (t < 0) return null;
      const pt = M3.add(ro, M3.scale(rd, t));
      return [Math.round(pt[0] * 100) / 100, 0, Math.round(pt[2] * 100) / 100];
    }

    pickPlacementSurface(clientX, clientY) {
      const { ro, rd } = this.engine.screenToRay(clientX, clientY);
      if (Math.abs(rd[1]) < 1e-4) return null;
      // Pick height matching current cutaway view!
      let planeY = 0.0;
      if (this.viewMode === "f2") planeY = this.bp.Y_2F_FIN;
      else if (this.viewMode === "f1") planeY = this.bp.Y_1F_FIN;
      const t = (planeY - ro[1]) / rd[1];
      if (t < 0) return null;
      const p = M3.add(ro, M3.scale(rd, t));
      if (Math.abs(p[0]) > 7.5 || Math.abs(p[2]) > 6.5) return null;
      // Elevate onto wood deck if placing over deck in full view
      if (this.viewMode === "full" && p[0] > -0.3 && p[0] < 3.6 && p[2] > 2.75 && p[2] < 4.55) {
        return [p[0], 0.48, p[2]];
      }
      return [p[0], planeY, p[2]];
    }

    // ---- Scene Visibility & Cutaway Rules ----
    _layerVis(part) {
      const v = this.viewMode;
      const l = part.layer;

      if (part.hiddenBySub) {
        if (this.tourMode) return { visible: false, alphaMul: 0 };
        if (part.hiddenBySub.stageIndex === 6 && part.hiddenBySub.subIdx === 0) {
          if (this.stageIdx >= 6 || this.allDone) return { visible: false, alphaMul: 0 };
        } else if (this.isSubCompleted(part.hiddenBySub.stageIndex, part.hiddenBySub.subIdx)) {
          return { visible: false, alphaMul: 0 };
        }
      }

      if (v === "full" || v === "street") return { visible: true, alphaMul: 1 };
      if (v === "no_roof") {
        if (l === "roof" || l === "roof_frame") return { visible: false, alphaMul: 0 };
        return { visible: true, alphaMul: 1 };
      }
      if (v === "f3") {
        if (l === "roof" || l === "roof_frame") return { visible: false, alphaMul: 0 };
        if (l === "f3_wall" && (part.pos[2] > 2.2 || part.pos[0] > 3.1)) return { visible: true, alphaMul: 0.14 };
        if (part.groupId === "ext_downspouts") return { visible: false, alphaMul: 0 };
        return { visible: true, alphaMul: 1 };
      }
      if (v === "f2") {
        if (l === "roof" || l === "roof_frame" || l === "f3_frame" || l === "f3_wall" || l === "f3_int") return { visible: false, alphaMul: 0 };
        if (l === "f2_wall" && (part.pos[2] > 2.2 || part.pos[0] > 3.1)) return { visible: true, alphaMul: 0.14 };
        if (l === "f2_int" && part.pos[1] > 5.4 && part.tex === "white" && part.color === "#facc15" && (this.stageIdx >= 12 || this.allDone)) return { visible: false, alphaMul: 0 };
        if (part.groupId === "ext_downspouts") return { visible: false, alphaMul: 0 };
        return { visible: true, alphaMul: 1 };
      }
      if (v === "f1") {
        if (l === "roof" || l === "roof_frame" || l === "f2_frame" || l === "f2_wall" || l === "f2_int" || l === "f3_frame" || l === "f3_wall" || l === "f3_int") return { visible: false, alphaMul: 0 };
        if (l === "f1_wall" && (part.pos[2] > 2.2 || part.pos[0] > 3.1)) return { visible: true, alphaMul: 0.12 };
        if (l === "f1_int" && part.pos[1] > 2.8 && (this.stageIdx >= 12 || this.allDone)) return { visible: false, alphaMul: 0 };
        if (part.groupId === "ext_downspouts") return { visible: false, alphaMul: 0 };
        return { visible: true, alphaMul: 1 };
      }
      if (v === "frame") {
        if (l === "roof" || l === "f1_wall" || l === "f2_wall" || l === "f1_int" || l === "f2_int") return { visible: false, alphaMul: 0 };
        return { visible: true, alphaMul: 1 };
      }
      if (v === "foundation") {
        if (l === "rebar" || l === "pipe" || l === "form") return { visible: true, alphaMul: 1 };
        if (l === "found") return { visible: true, alphaMul: part.pos[1] < -0.15 ? 0.34 : 0.68 };
        if (l === "f1_frame" && part.pos[1] < 0.7) return { visible: true, alphaMul: 0.25 };
        return { visible: false, alphaMul: 0 };
      }
      if (v === "xray") {
        if (l === "rebar" || l === "pipe") return { visible: true, alphaMul: 1 };
        return { visible: true, alphaMul: 0.22 };
      }
      return { visible: true, alphaMul: 1 };
    }

    // ---- Draw Extra Placed Real-World Decor Items ----
    _emitDecorItem(eng, d, isGhost = false, nightGlow = 0) {
      const [x, y, z] = d.pos;
      const ry = d.rot || 0;
      const push = (o) => {
        const lx = o.off[0], ly = o.off[1], lz = o.off[2];
        const rx = lx * Math.cos(ry) + lz * Math.sin(ry);
        const rz = -lx * Math.sin(ry) + lz * Math.cos(ry);
        eng.pushDraw({
          shape: o.shape || "box",
          pos: [x + rx, y + ly, z + rz],
          size: o.size,
          rot: [o.rot ? o.rot[0] : 0, ry + (o.rot ? o.rot[1] : 0), o.rot ? o.rot[2] : 0],
          tex: o.tex || "white",
          colorRgb: isGhost ? [0.25, 0.78, 1.0] : M3.hexToRgb(o.color || "#ffffff"),
          alpha: isGhost ? 0.55 : (o.alpha ?? 1),
          emissive: isGhost ? [0.1, 0.35, 0.55] : (o.emissive || null),
          spec: o.spec ?? 0.12,
          isGhost, noShadow: isGhost, unlit: isGhost,
        });
      };

      switch (d.kind) {
        case "plant":
          push({ shape: "cylinder", off: [0, 0.22, 0], size: [0.32, 0.44, 0.32], color: "#ebe6dc" });
          push({ shape: "cylinder", off: [0, 0.68, 0], size: [0.06, 0.56, 0.06], tex: "wood_dark" });
          push({ shape: "sphere", off: [0, 1.08, 0], size: [0.68, 0.60, 0.68], tex: "grass", color: "#5e9e4c" });
          break;
        case "floor_lamp":
          push({ shape: "cylinder", off: [0, 0.04, 0], size: [0.32, 0.05, 0.32], color: "#3d3c3a" });
          push({ shape: "cylinder", off: [0, 0.78, 0], size: [0.04, 1.48, 0.04], color: "#c29d52", spec: 0.7 });
          push({ shape: "cylinder", off: [0, 1.52, 0], size: [0.38, 0.28, 0.38], color: "#fff1cc", emissive: M3.scale([1.0, 0.78, 0.38], 0.25 + nightGlow * 0.75) });
          if (!isGhost && nightGlow > 0.2) eng.pushLight([x, y + 1.45, z], M3.scale([1.0, 0.78, 0.42], nightGlow * 0.55));
          break;
        case "parasol":
          push({ shape: "cylinder", off: [0, 0.06, 0], size: [0.46, 0.12, 0.46], color: "#4a4e54" });
          push({ shape: "cylinder", off: [0, 1.22, 0], size: [0.06, 2.32, 0.06], tex: "wood_dark" });
          push({ shape: "cone", off: [0, 2.32, 0], size: [2.25, 0.52, 2.25], color: "#ebe3d5" });
          break;
        case "bbq":
          push({ off: [0, 0.42, 0], size: [0.85, 0.80, 0.52], color: "#34383d", spec: 0.35 });
          push({ off: [0, 0.86, 0], size: [0.82, 0.12, 0.50], color: "#1d2024", spec: 0.5 });
          push({ shape: "cylinder", off: [0, 0.96, -0.05], rot: [0, 0, Math.PI * 0.5], size: [0.42, 0.62, 0.42], color: "#b64230", spec: 0.4 });
          break;
        case "planter":
          push({ off: [0, 0.24, 0], size: [1.15, 0.48, 0.46], tex: "wood_cedar" });
          push({ off: [0, 0.44, 0], size: [1.05, 0.12, 0.36], tex: "soil_top" });
          for (const fx of [-0.36, 0, 0.36]) {
            push({ shape: "sphere", off: [fx, 0.58, 0], size: [0.28, 0.24, 0.28], color: fx === 0 ? "#f2a2b6" : "#f7d469" });
          }
          break;
        case "bicycle":
          push({ shape: "cylinder", off: [-0.46, 0.30, 0], rot: [Math.PI * 0.5, 0, 0], size: [0.58, 0.06, 0.58], color: "#222428" });
          push({ shape: "cylinder", off: [0.46, 0.30, 0], rot: [Math.PI * 0.5, 0, 0], size: [0.58, 0.06, 0.58], color: "#222428" });
          push({ off: [0, 0.56, 0], size: [0.88, 0.06, 0.06], color: "#3d6b82", spec: 0.4 });
          push({ off: [0.36, 0.78, 0], size: [0.06, 0.44, 0.42], color: "#cfd6dc" });
          push({ off: [-0.22, 0.74, 0], size: [0.22, 0.08, 0.16], color: "#7d4f2e" });
          break;
        case "stool_set":
          push({ shape: "cylinder", off: [0, 0.42, 0], size: [0.36, 0.06, 0.36], tex: "wood_hinoki" });
          for (const [lx, lz] of [[-0.1, -0.1], [0.1, -0.1], [0, 0.12]]) {
            push({ shape: "cylinder", off: [lx, 0.20, lz], size: [0.045, 0.40, 0.045], tex: "wood_hinoki" });
          }
          break;
        case "cushion":
          push({ shape: "cylinder", off: [0, 0.14, 0], size: [0.58, 0.26, 0.58], color: "#d49a6a" });
          push({ shape: "cylinder", off: [0.18, 0.28, -0.1], size: [0.36, 0.12, 0.36], color: "#ece4d4" });
          break;
      }
    }

    // ---- Solar PV Array adapting automatically to Gable / Shed / Flat Rooftop! ----
    _emitSolarPanels(eng) {
      const roofStyle = this.bp.getStyleItem(this.styles, "roof");
      if (!roofStyle.hasSolar || ["foundation","frame","f1","f2","f3","no_roof"].includes(this.viewMode)) return;
      const roofBuilt = !this.inPlanning && (this.tourMode || this.bp.stages[10].substeps[0].partIds.some((id) => this.built.has(id)));
      if (!roofBuilt) return;
      const rt = this.plan.roofType || "gable";
      const rBase = this.bp.roofBaseY || 6.06;
      const alpha = this.viewMode === "xray" ? 0.28 : 1.0;

      if (rt === "gable") {
        const slopeAngle = Math.atan(0.42);
        const slopeRun = this.bp.HD + 0.62;
        const baseY = rBase + this.bp.HD * 0.42 - (slopeRun * 0.5) * 0.42 + 0.26;
        for (const row of [-0.72, 0.72]) {
          for (const col of [-2.4, -0.8, 0.8, 2.4]) {
            eng.pushDraw({ pos: [col, baseY - row * 0.42, slopeRun * 0.5 + row], size: [1.44, 0.045, 1.24], rot: [slopeAngle, 0, 0], tex: "solar_panel", uvTile: 1.4, worldUV: false, spec: 0.85, alpha });
          }
        }
      } else if (rt === "shed") {
        const run = this.bp.HD * 2 + 1.24;
        const rise = 1.65;
        const ang = -Math.atan2(rise, run);
        const cy = rBase + rise * 0.5 + 0.30;
        for (const row of [-1.2, 0.35, 1.85]) {
          for (const col of [-2.2, -0.7, 0.8, 2.3]) {
            eng.pushDraw({ pos: [col, cy + (row / run) * rise, row], size: [1.34, 0.045, 1.15], rot: [ang, 0, 0], tex: "solar_panel", uvTile: 1.4, worldUV: false, spec: 0.85, alpha });
          }
        }
      } else {
        // Flat rooftop: neat angled rack above pergola beams!
        for (const col of [0.55, 1.95]) {
          eng.pushDraw({ pos: [col, rBase + 2.66, -0.7], size: [1.22, 0.045, 1.45], rot: [0.30, 0, 0], tex: "solar_panel", uvTile: 1.4, worldUV: false, spec: 0.85, alpha });
        }
      }
    }

    // ---- Surrounding World, Excavation Pit & Site Props ----
    _emitEnvironment(eng) {
      const bp = this.bp;
      const t = eng.elapsed;
      const night = eng.getAtmosphere().night;
      const pitHW = bp.PIT_HW, pitHD = bp.PIT_HD;

      const skirtH = 0.65, apronY = -skirtH * 0.5, ext = 52;
      const ax = bp.annexBox;
      if (!ax) {
        for (const a of [
          { pos: [0, apronY, -(pitHD + ext * 0.5)], size: [ext * 2, skirtH, ext] },
          { pos: [0, apronY, (pitHD + 6.2) * 0.5], size: [ext * 2, skirtH, 6.2 - pitHD] },
          { pos: [-(pitHW + ext * 0.5), apronY, 0], size: [ext, skirtH, pitHD * 2] },
          { pos: [(pitHW + ext * 0.5), apronY, 0], size: [ext, skirtH, pitHD * 2] },
        ]) {
          eng.pushDraw({ pos: a.pos, size: a.size, tex: "grass", uvTile: 3.4, colorRgb: [0.95, 0.98, 0.92], spec: 0.02 });
        }
      } else {
        // L-shaped ground cutout framing main pit + NE annex pit cleanly!
        for (const a of [
          { pos: [0, apronY, -(pitHD + ext * 0.5) + (ax.z0 + pitHD)], size: [ext * 2, skirtH, ext] },
          { pos: [0, apronY, (pitHD + 6.2) * 0.5], size: [ext * 2, skirtH, 6.2 - pitHD] },
          { pos: [-(pitHW + ext * 0.5), apronY, 0], size: [ext, skirtH, pitHD * 2] },
          { pos: [(pitHW + ext * 0.5), apronY, 0], size: [ext, skirtH, pitHD * 2] },
          // Fill NW pocket next to annex wing
          { pos: [(-pitHW + ax.x0) * 0.5, apronY, (ax.z0 - pitHD) * 0.5], size: [ax.x0 + pitHW, skirtH, -pitHD - ax.z0] },
          // Fill narrow strip east of annex if any
          { pos: [(ax.x1 + pitHW) * 0.5, apronY, (ax.z0 - pitHD) * 0.5], size: [Math.max(0.05, pitHW - ax.x1), skirtH, -pitHD - ax.z0] },
        ]) {
          eng.pushDraw({ pos: a.pos, size: a.size, tex: "grass", uvTile: 3.4, colorRgb: [0.95, 0.98, 0.92], spec: 0.02 });
        }
        eng.pushDraw({ pos: [(ax.x0 + ax.x1) * 0.5, bp.Y_DIG - 0.08, (ax.z0 + ax.z1) * 0.5], size: [ax.x1 - ax.x0 + 0.04, 0.16, ax.z1 - ax.z0 + 0.04], tex: "soil_sub", uvTile: 1.4, spec: 0.02 });
      }
      eng.pushDraw({ pos: [0, bp.Y_DIG - 0.08, 0], size: [pitHW * 2 + 0.04, 0.16, pitHD * 2 + 0.04], tex: "soil_sub", uvTile: 1.6, spec: 0.02 });
      const pwH = -bp.Y_DIG + 0.02, pwY = bp.Y_DIG * 0.5;
      for (const pw of [
        { pos: [0, pwY, -pitHD - 0.036], size: [pitHW * 2, pwH, 0.08] },
        { pos: [0, pwY, pitHD + 0.036], size: [pitHW * 2, pwH, 0.08] },
        { pos: [-pitHW - 0.036, pwY, 0], size: [0.08, pwH, pitHD * 2] },
        { pos: [pitHW + 0.036, pwY, 0], size: [0.08, pwH, pitHD * 2] },
      ]) {
        eng.pushDraw({ pos: pw.pos, size: pw.size, tex: "soil_sub", uvTile: 1.2, spec: 0.01 });
      }

      // Parking concrete pad (adapts cleanly to single/wide carport inside fence & curb!) + front road + curb
      const isWideCp = this.plan.carport === "wide";
      const padX = isWideCp ? 4.95 : 4.55;
      const padW = isWideCp ? 4.45 : 2.75;
      eng.pushDraw({ pos: [padX, 0.012, 4.10], size: [padW, 0.024, 3.95], tex: "concrete_dry", uvTile: 1.4, colorRgb: [0.92, 0.91, 0.88] });
      eng.pushDraw({ pos: [0, -0.04, 8.6], size: [108, 0.12, 4.8], tex: "road", uvTile: 2.2, spec: 0.04 });
      eng.pushDraw({ pos: [0, 0.04, 6.22], size: [108, 0.12, 0.22], tex: "concrete_dry", uvTile: 1.5 });
      eng.pushDraw({ pos: [0, 0.025, 6.62], size: [108, 0.02, 0.12], tex: "white", colorRgb: [0.92, 0.92, 0.90] });
      eng.pushDraw({ pos: [0, -0.35, 32], size: [108, 0.65, 42], tex: "grass", uvTile: 4.5, colorRgb: [0.86, 0.91, 0.82] });

      // Optional Architectural Grid Lines (通り芯 X1-X5 / Y1-Y4)
      if (this.showGrid) {
        const yG = 0.03;
        for (const x of [-4 * bp.M, -2 * bp.M, 0, 2 * bp.M, 4 * bp.M]) {
          eng.pushDraw({ pos: [x, yG, 0], size: [0.025, 0.015, 10.6], tex: "white", colorRgb: [0.18, 0.36, 0.62], unlit: true, noShadow: true });
        }
        for (const z of [-3 * bp.M, -bp.M, bp.M, 3 * bp.M]) {
          eng.pushDraw({ pos: [0, yG, z], size: [12.6, 0.015, 0.025], tex: "white", colorRgb: [0.18, 0.36, 0.62], unlit: true, noShadow: true });
        }
      }

      // Background swaying trees
      const sway = Math.sin(t * 1.15) * 0.04;
      for (const [tx, tz, sc, kind] of [
        [-8.6, -5.8, 1.35, "cedar"], [-6.4, -7.2, 1.15, "round"], [7.2, -6.6, 1.4, "cedar"],
        [9.4, -3.5, 1.15, "round"], [-9.8, 1.4, 1.05, "round"], [9.8, 3.2, 1.25, "cedar"],
      ]) {
        eng.pushDraw({ shape: "cylinder", pos: [tx, 0.95 * sc, tz], size: [0.28 * sc, 1.9 * sc, 0.28 * sc], tex: "wood_dark" });
        if (kind === "cedar") {
          eng.pushDraw({ shape: "cone", pos: [tx, 2.35 * sc, tz], rot: [sway, 0, sway * 0.7], size: [1.85 * sc, 2.3 * sc, 1.85 * sc], tex: "grass", colorRgb: [0.46, 0.68, 0.44] });
          eng.pushDraw({ shape: "cone", pos: [tx, 3.35 * sc, tz], rot: [sway * 1.2, 0, sway], size: [1.35 * sc, 1.8 * sc, 1.35 * sc], tex: "grass", colorRgb: [0.54, 0.76, 0.48] });
        } else {
          eng.pushDraw({ shape: "sphere", pos: [tx, 2.35 * sc, tz], rot: [0, 0, sway], size: [2.1 * sc, 1.75 * sc, 2.0 * sc], tex: "grass", colorRgb: [0.62, 0.84, 0.50] });
        }
      }

      // Drifting clouds
      for (let i = 0; i < 4; i++) {
        const cx = ((t * 0.35 + i * 11.5) % 44) - 22;
        const cr = night > 0.5 ? [0.28, 0.33, 0.46] : [0.98, 0.98, 0.99];
        eng.pushDraw({ shape: "sphere", pos: [cx, 12.2 + (i % 2) * 1.4, -14 - i * 2.5], size: [3.6, 1.1, 1.8], tex: "white", colorRgb: cr, unlit: true, noShadow: true });
        eng.pushDraw({ shape: "sphere", pos: [cx + 1.5, 12.05 + (i % 2) * 1.4, -13.8 - i * 2.5], size: [2.2, 0.9, 1.5], tex: "white", colorRgb: cr, unlit: true, noShadow: true });
      }

      // Dynamic Construction Props vs Finished Parked Car
      if (!this.allDone && !this.tourMode && this.stageIdx <= 12) {
        eng.pushDraw({ pos: [6.0, 0.02, -0.5], size: [2.3, 0.03, 1.6], tex: "white", colorRgb: [0.22, 0.48, 0.78] });
        eng.pushDraw({ pos: [6.0, 0.22, -0.5], size: [2.0, 0.36, 0.9], tex: "wood_hinoki" });
        eng.pushDraw({ pos: [-5.1, 0.65, 5.2], size: [0.08, 1.3, 0.08], tex: "wood_dark" });
        eng.pushDraw({ pos: [-5.1, 1.15, 5.26], size: [0.95, 0.65, 0.06], tex: "white", colorRgb: [0.96, 0.95, 0.91] });
        eng.pushDraw({ pos: [-5.1, 1.35, 5.30], size: [0.85, 0.14, 0.02], tex: "white", colorRgb: [0.16, 0.42, 0.68] });
        for (const [cx, cz] of [[-4.4, 5.5], [4.6, 5.5]]) {
          eng.pushDraw({ shape: "cone", pos: [cx, 0.28, cz], size: [0.34, 0.56, 0.34], tex: "white", colorRgb: [0.94, 0.40, 0.14] });
        }
        if (this.stageIdx <= 5 && !this.inPlanning) {
          const ex = -6.0, ez = 2.6;
          const digBob = this.stageIdx === 1 ? Math.sin(t * 2.8) * 0.16 : 0;
          eng.pushDraw({ pos: [ex, 0.20, ez - 0.35], size: [1.35, 0.36, 0.26], tex: "white", colorRgb: [0.22, 0.23, 0.25] });
          eng.pushDraw({ pos: [ex, 0.20, ez + 0.35], size: [1.35, 0.36, 0.26], tex: "white", colorRgb: [0.22, 0.23, 0.25] });
          eng.pushDraw({ pos: [ex, 0.58, ez], size: [1.1, 0.46, 0.95], tex: "white", colorRgb: [0.95, 0.72, 0.12], spec: 0.3 });
          eng.pushDraw({ pos: [ex - 0.1, 1.08, ez], size: [0.68, 0.68, 0.72], tex: "white", colorRgb: [0.95, 0.72, 0.12], spec: 0.3 });
          eng.pushDraw({ pos: [ex + 0.9, 1.05 + digBob * 0.5, ez], size: [1.35, 0.16, 0.18], rot: [0, 0, 0.55 + digBob], tex: "white", colorRgb: [0.92, 0.68, 0.10] });
          eng.pushDraw({ pos: [ex + 1.55, 0.78 + digBob, ez], size: [0.16, 0.95, 0.16], rot: [0, 0, 0.35 - digBob * 0.5], tex: "white", colorRgb: [0.85, 0.62, 0.10] });
          eng.pushDraw({ pos: [ex + 1.72, 0.25 + Math.max(0, digBob), ez], size: [0.42, 0.30, 0.46], tex: "white", colorRgb: [0.30, 0.32, 0.34] });
        }
        // LIVE 3D Mobile Truck Crane (ラフタークレーン) during Stage 8 Framing (建方)!
        if (this.stageIdx === 7 && !this.inPlanning) {
          const rx = -5.8, rz = 4.6;
          const boomAng = 0.58 + this.craneYaw * 0.25;
          const boomLen = this.plan.floors === 3 ? 11.4 : 8.6;
          // Outriggers & carrier body
          eng.pushDraw({ pos: [rx, 0.55, rz], size: [2.1, 0.52, 1.35], tex: "white", colorRgb: [0.92, 0.68, 0.10], spec: 0.35 });
          for (const oz of [-1.05, 1.05]) {
            eng.pushDraw({ pos: [rx, 0.25, rz + oz], size: [0.22, 0.50, 0.22], tex: "white", colorRgb: [0.26, 0.28, 0.32] });
          }
          // Rotating cab
          eng.pushDraw({ pos: [rx - 0.1, 1.15, rz], size: [1.1, 0.78, 0.95], rot: [0, this.craneYaw, 0], tex: "white", colorRgb: [0.95, 0.74, 0.12], spec: 0.35 });
          // Telescopic angled steel boom reaching over the house!
          const rotY = this.craneYaw * 0.5;
          const tipX = rx + Math.cos(rotY) * Math.cos(boomAng) * boomLen;
          const tipY = 1.45 + Math.sin(boomAng) * boomLen;
          const tipZ = rz - Math.sin(rotY) * Math.cos(boomAng) * boomLen;
          eng.pushDraw({ pos: [(rx + tipX) * 0.5, (1.45 + tipY) * 0.5, (rz + tipZ) * 0.5], size: [boomLen, 0.36, 0.32], rot: [0, rotY, boomAng], tex: "white", colorRgb: [0.95, 0.72, 0.10], spec: 0.4 });
          // Cable + hook hanging live from boom tip
          const drop = 1.4 + this.craneDrop * 3.8;
          eng.pushDraw({ pos: [tipX, tipY - drop * 0.5, tipZ], size: [0.045, drop, 0.045], tex: "white", colorRgb: [0.85, 0.88, 0.92] });
          eng.pushDraw({ pos: [tipX, tipY - drop, tipZ], size: [0.28, 0.28, 0.28], tex: "white", colorRgb: [0.22, 0.24, 0.28] });
        }
      } else if (this.viewMode !== "foundation" && this.viewMode !== "xray") {
        const isWideCp = this.plan.carport === "wide";
        const cx = isWideCp ? 4.05 : 4.55, cz = 4.25;
        eng.pushDraw({ pos: [cx, 0.42, cz], size: [1.55, 0.48, 2.75], tex: "white", colorRgb: [0.86, 0.89, 0.86], spec: 0.55 });
        eng.pushDraw({ pos: [cx, 0.86, cz - 0.15], size: [1.36, 0.44, 1.55], tex: "white", colorRgb: [0.90, 0.92, 0.90], spec: 0.55 });
        for (const [wx, wz] of [[cx - 0.72, cz - 0.88], [cx + 0.72, cz - 0.88], [cx - 0.72, cz + 0.88], [cx + 0.72, cz + 0.88]]) {
          eng.pushDraw({ shape: "cylinder", pos: [wx, 0.26, wz], rot: [0, 0, Math.PI * 0.5], size: [0.52, 0.18, 0.52], tex: "white", colorRgb: [0.18, 0.19, 0.21] });
        }
        if (night > 0.3) {
          eng.pushDraw({ pos: [cx - 0.52, 0.46, cz + 1.38], size: [0.22, 0.10, 0.04], tex: "white", colorRgb: [1, 0.96, 0.8], emissive: [1, 0.9, 0.6], unlit: true });
          eng.pushDraw({ pos: [cx + 0.52, 0.46, cz + 1.38], size: [0.22, 0.10, 0.04], tex: "white", colorRgb: [1, 0.96, 0.8], emissive: [1, 0.9, 0.6], unlit: true });
        }
      }

      // Scaffolding adapts cleanly to 1F / 2F / 3F height and clears balcony!
      if (this.showScaffolding && !this.inPlanning && !this.tourMode && !this.allDone && this.stageIdx >= 7 && this.stageIdx <= 12 && (this.viewMode === "full" || this.viewMode === "no_roof")) {
        const sx = bp.HW + 1.32, sz = bp.HD + 1.34;
        const scH = this.plan.floors === 3 ? 10.1 : (this.plan.floors === 1 ? 4.8 : 7.4);
        for (const [px, pz] of [[-sx,-sz],[0,-sz],[sx,-sz],[-sx,sz],[0,sz],[sx,sz],[-sx,0],[sx,0]]) {
          eng.pushDraw({ shape: "cylinder", pos: [px, scH * 0.5, pz], size: [0.06, scH, 0.06], tex: "white", colorRgb: [0.72, 0.76, 0.80], spec: 0.4 });
        }
        const walkYs = this.plan.floors === 3 ? [2.1, 4.1, 6.1, 8.7] : (this.plan.floors === 1 ? [2.1, 3.6] : [2.1, 4.1, 6.0]);
        for (const hy of walkYs) {
          eng.pushDraw({ pos: [0, hy, -sz], size: [sx * 2, 0.055, 0.34], tex: "white", colorRgb: [0.58, 0.63, 0.68], spec: 0.3 });
          eng.pushDraw({ pos: [0, hy, sz], size: [sx * 2, 0.055, 0.34], tex: "white", colorRgb: [0.58, 0.63, 0.68], spec: 0.3 });
          eng.pushDraw({ pos: [-sx, hy, 0], size: [0.34, 0.055, sz * 2], tex: "white", colorRgb: [0.58, 0.63, 0.68], spec: 0.3 });
          eng.pushDraw({ pos: [sx, hy, 0], size: [0.34, 0.055, sz * 2], tex: "white", colorRgb: [0.58, 0.63, 0.68], spec: 0.3 });
        }
      }

      // Live 3D Neighbor Houses from "みんなの街" (visible during outdoor views, completion & tour!)
      if (!this.inPlanning && this.town && (this.viewMode === "full" || this.viewMode === "street" || this.viewMode === "no_roof")) {
        this._emitNeighborHouses(eng, night);
      }
    }

    _hexToRgb01(hex) {
      if (!hex || hex[0] !== "#" || hex.length !== 7) return [0.9, 0.88, 0.84];
      return [
        parseInt(hex.slice(1, 3), 16) / 255,
        parseInt(hex.slice(3, 5), 16) / 255,
        parseInt(hex.slice(5, 7), 16) / 255,
      ];
    }

    _emitNeighborHouses(eng, night) {
      const neighbors = this.town.getNeighborPlots(this.selectedLotId, 8);
      for (const nb of neighbors) {
        const x = nb.wx, z = nb.wz;
        const pl = nb.decoded.plan;
        const st = nb.decoded.styles;
        const floors = pl.floors || 2;
        const w = 6.2, d = 4.9, h = 0.45 + floors * 2.55;
        const siding = this.bp.getStyleItem(st, "siding");
        const roof = this.bp.getStyleItem(st, "roof");
        const tree = this.bp.getStyleItem(st, "tree");
        const wallRgb = this._hexToRgb01(siding.color);
        const roofRgb = this._hexToRgb01(roof.color);
        const isBuilding = nb.rec.status === "building";

        // Grass pad / concrete lot apron
        eng.pushDraw({ pos: [x, 0.01, z], size: [9.2, 0.04, 7.6], tex: "grass", uvTile: 2.0, colorRgb: [0.88, 0.94, 0.84] });
        // Concrete foundation base
        eng.pushDraw({ pos: [x, 0.22, z], size: [w + 0.16, 0.44, d + 0.16], tex: "concrete_dry", uvTile: 1.5 });

        if (isBuilding) {
          // Under-construction timber framing + yellow safety scaffold + wrap-around blue safety mesh!
          eng.pushDraw({ pos: [x, 0.44 + h * 0.45, z], size: [w * 0.94, h * 0.9, d * 0.94], tex: "wood_hinoki", colorRgb: [0.95, 0.86, 0.68], uvTile: 1.4 });
          for (const sz of [-1, 1]) {
            eng.pushDraw({ pos: [x, 0.44 + h * 0.48, z + sz * (d * 0.56)], size: [w + 0.6, h * 0.82, 0.08], tex: "white", colorRgb: [0.28, 0.54, 0.86], alpha: 0.68 });
          }
          for (const sx of [-1, 1]) {
            eng.pushDraw({ pos: [x + sx * (w * 0.56), 0.44 + h * 0.48, z], size: [0.08, h * 0.82, d + 0.6], tex: "white", colorRgb: [0.28, 0.54, 0.86], alpha: 0.68 });
          }
          eng.pushDraw({ pos: [x, 0.44 + h * 0.92, z], size: [w + 0.7, 0.10, d + 0.7], tex: "white", colorRgb: [0.88, 0.72, 0.18] });
          continue;
        }

        // Main house mass matching player's actual siding color & floor count!
        eng.pushDraw({ pos: [x, 0.44 + h * 0.5, z], size: [w, h, d], tex: "white", colorRgb: wallRgb, spec: 0.08 });
        // L-shape / reverse L-shape annex wing
        if (pl.shape === "l_shape" || pl.shape === "l_west") {
          const ax = x + (pl.shape === "l_west" ? -w * 0.28 : w * 0.28);
          eng.pushDraw({ pos: [ax, 0.44 + h * 0.48, z - d * 0.62], size: [2.4, h * 0.96, 1.8], tex: "white", colorRgb: wallRgb, spec: 0.08 });
          eng.pushDraw({ pos: [ax, 0.44 + h * 0.96 + 0.1, z - d * 0.62], size: [2.6, 0.2, 2.0], tex: "white", colorRgb: roofRgb });
        }
        // Roof matching exact roofType (gable / shed / flat rooftop!)
        const rTop = 0.44 + h;
        if (pl.roofType === "gable") {
          eng.pushDraw({ pos: [x, rTop + 0.55, z + d * 0.26], size: [w + 0.85, 0.22, d * 0.68], rot: [0.36, 0, 0], tex: "white", colorRgb: roofRgb, spec: 0.22 });
          eng.pushDraw({ pos: [x, rTop + 0.55, z - d * 0.26], size: [w + 0.85, 0.22, d * 0.68], rot: [-0.36, 0, 0], tex: "white", colorRgb: roofRgb, spec: 0.22 });
          if (roof.hasSolar) {
            eng.pushDraw({ pos: [x, rTop + 0.72, z + d * 0.26], size: [w * 0.65, 0.06, d * 0.40], rot: [0.36, 0, 0], tex: "solar_panel", spec: 0.85 });
          }
        } else if (pl.roofType === "shed") {
          eng.pushDraw({ pos: [x, rTop + 0.75, z], size: [w + 0.9, 0.22, d + 1.0], rot: [-0.26, 0, 0], tex: "white", colorRgb: roofRgb, spec: 0.22 });
        } else {
          // Flat rooftop terrace parapet + penthouse!
          eng.pushDraw({ pos: [x, rTop + 0.42, z], size: [w + 0.16, 0.84, d + 0.16], tex: "white", colorRgb: wallRgb });
          eng.pushDraw({ pos: [x, rTop + 0.86, z], size: [w + 0.28, 0.10, d + 0.28], tex: "white", colorRgb: [0.22, 0.24, 0.28] });
          eng.pushDraw({ pos: [x - w * 0.24, rTop + 1.35, z - d * 0.18], size: [1.6, 1.3, 1.7], tex: "white", colorRgb: wallRgb });
        }
        // Glowing warm windows at dusk/night!
        const winGlow = night > 0.25 ? [0.95, 0.78, 0.42] : [0.48, 0.66, 0.80];
        const winEm = night > 0.25 ? [0.95, 0.72, 0.32] : undefined;
        for (let f = 0; f < floors; f++) {
          const wy = 1.65 + f * 2.55;
          for (const wx of [-1.45, 1.25]) {
            eng.pushDraw({ pos: [x + wx, wy, z + d * 0.5 + 0.04], size: [1.35, 1.05, 0.06], tex: "white", colorRgb: winGlow, emissive: winEm, unlit: night > 0.3 });
          }
          eng.pushDraw({ pos: [x, wy, z - d * 0.5 - 0.04], size: [1.8, 0.95, 0.06], tex: "white", colorRgb: winGlow, emissive: winEm, unlit: night > 0.3 });
        }
        // Entrance door & neighbor symbol tree!
        eng.pushDraw({ pos: [x - w * 0.34, 1.35, z + d * 0.5 + 0.05], size: [0.85, 1.9, 0.08], tex: "wood_dark" });
        const trRgb = this._hexToRgb01(tree.color);
        eng.pushDraw({ shape: "cylinder", pos: [x + w * 0.64, 0.9, z + d * 0.35], size: [0.22, 1.8, 0.22], tex: "wood_dark" });
        eng.pushDraw({ shape: "sphere", pos: [x + w * 0.64, 2.3, z + d * 0.35], size: [1.65, 1.5, 1.65], tex: "white", colorRgb: trRgb });
      }
    }

    // ---- Main Loop ----
    loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      const eng = this.engine;

      if (this.fpvMode && this.engine.fpv && this.engine.fpv.active) {
        const fwd = (this.fpvMove.fwd || this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0) -
                    (this.fpvMove.back || this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0);
        const side = (this.fpvMove.right || this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) -
                     (this.fpvMove.left || this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
        if (fwd !== 0 || side !== 0) {
          const f = this.engine.fpv;
          const speed = 2.8 * dt;
          const len = Math.hypot(fwd, side) || 1;
          const nf = fwd / len, ns = side / len;
          const sx = Math.sin(f.yaw), sz = Math.cos(f.yaw);
          const rx = -sz, rz = sx; // right vector = forward x up
          const outside = this.fpvSpot === "porch";
          const isL = this.plan.shape === "l_shape" || this.plan.shape === "l_west";
          const ax0 = (this.plan.shape === "l_west" ? -4 : 1) * this.bp.M + 0.35;
          const ax1 = (this.plan.shape === "l_west" ? -1 : 4) * this.bp.M - 0.35;
          const inAnnexBand = isL && f.x >= ax0 && f.x <= ax1;
          const limX = outside ? 6.4 : 3.25;
          const minZ = outside ? -4.2 : (inAnnexBand ? -4.15 : -2.25);
          const maxZ = outside ? 7.8 : (this.fpvSpot === "f1" ? 4.4 : 2.35);
          f.x = M3.clamp(f.x + (sx * nf + rx * ns) * speed, -limX, limX);
          f.z = M3.clamp(f.z + (sz * nf + rz * ns) * speed, minZ, maxZ);
        }
      } else {
        if (this.inTitle || this.inPlanning || this.autoOrbit) eng.cam.tYaw += dt * (this.inTitle ? 0.14 : (this.inPlanning ? 0.18 : 0.24));
        if (this.keys.has("q") || this.keys.has("arrowleft")) eng.cam.tYaw -= dt * 1.4;
        if (this.keys.has("e") || this.keys.has("arrowright")) eng.cam.tYaw += dt * 1.4;
        if (this.keys.has("arrowup")) eng.cam.tPitch = M3.clamp(eng.cam.tPitch + dt * 0.9, 0.14, 1.38);
        if (this.keys.has("arrowdown")) eng.cam.tPitch = M3.clamp(eng.cam.tPitch - dt * 0.9, 0.14, 1.38);
      }

      eng.beginFrame();
      this._emitEnvironment(eng);

      const atmo = eng.getAtmosphere();
      const nightGlow = M3.smoothstep(0.15, 0.85, atmo.night);
      const activeSub = (this.inTitle || this.inPlanning || this.tourMode || this.fpvMode) ? null : this.getActiveSub();
      const activeSet = new Set(activeSub ? activeSub.partIds : []);
      const pulse = 0.5 + 0.5 * Math.sin(eng.elapsed * 4.2);

      for (const part of this.bp.parts) {
        // During Pre-Construction Planning Studio, never reveal the finished 3D house!
        // During Tour Mode, display 100% completed neighbor house cleanly without touching saved progress!
        const isBuilt = this.inPlanning
          ? false
          : (this.tourMode ? (part.digCell === null && !part.hiddenBySub) : this.built.has(part.id));
        if (part.digCell !== null) {
          if (!this.tourMode && !isBuilt) {
            const isActive = activeSet.has(part.id);
            const isHover = this.hoveredPart && this.hoveredPart.id === part.id;
            const prog = this.partProgress.get(part.id) || 0;
            // 2-pass excavation: Pass 1 strips topsoil revealing reddish subsoil half-depth!
            const h = prog >= 1 ? part.size[1] * 0.48 : part.size[1];
            const py = -0.58 + h * 0.5;
            eng.pushDraw({
              shape: "box", pos: [part.pos[0], py, part.pos[2]], size: [part.size[0], h, part.size[2]],
              tex: prog >= 1 ? "soil_sub" : "soil_top",
              colorRgb: isHover ? [1.2, 1.0, 0.65] : (isActive ? [0.95 + pulse * 0.12, 0.86, 0.72] : [0.82, 0.72, 0.58]),
              uvTile: 1.1, spec: 0.02,
            });
          }
          continue;
        }

        if (isBuilt) {
          const vis = this._layerVis(part);
          if (!vis.visible) continue;

          let tex = part.tex, colorHex = part.color, spec = part.spec;
          if (part.replaceBy && (this.tourMode || this.isSubCompleted(part.replaceBy.stageIndex, part.replaceBy.subIdx))) {
            if (part.replaceBy.tex) tex = part.replaceBy.tex;
            if (part.replaceBy.spec !== undefined) spec = part.replaceBy.spec;
          }
          if (part.styleKey) {
            const si = this.bp.getStyleItem(this.styles, part.styleKey);
            if (part.styleKey === "roof") {
              if (part.stylePart === "cap") colorHex = si.color;
              else { tex = si.tex; colorHex = si.tint || "#ffffff"; spec = si.spec; }
            } else if (part.styleKey === "siding") {
              tex = si.tex; colorHex = si.tint || "#ffffff"; spec = si.spec;
            } else if (part.styleKey === "sash") {
              colorHex = si.color;
            } else if (part.styleKey === "floor" || part.styleKey === "wall" || part.styleKey === "insul") {
              tex = si.tex; colorHex = "#ffffff";
            } else if (part.styleKey === "decor") {
              colorHex = si[part.stylePart] || si.color;
            } else if (part.styleKey === "tree") {
              colorHex = part.stylePart === "alt" ? si.alt : si.color;
            }
          }

          let pos = part.pos, size = part.size;
          const st = this.animStart.get(part.id);
          if (st !== undefined) {
            const dtAnim = eng.elapsed - st;
            if (dtAnim < 0.34) {
              const p = dtAnim / 0.34;
              pos = [part.pos[0], part.pos[1] + (1 - M3.easeOutBack(p)) * part.dropFrom, part.pos[2]];
              const sc = 0.85 + 0.15 * M3.easeOutCubic(p);
              size = [part.size[0] * sc, part.size[1] * sc, part.size[2] * sc];
            } else this.animStart.delete(part.id);
          }

          let colorRgb = M3.hexToRgb(colorHex);
          let emissive = null;

          // Thermal heatmap diagnostic overlay!
          if (this.thermalMode) {
            const insulGrade = this.computeDiagnostics().insulGrade;
            if (part.layer === "roof") colorRgb = insulGrade === 7 ? [0.18, 0.42, 0.86] : [0.22, 0.72, 0.65];
            else if (part.layer === "f1_wall" || part.layer === "f2_wall") {
              colorRgb = part.alpha < 0.9 ? [0.95, 0.48, 0.22] : (insulGrade >= 6 ? [0.22, 0.62, 0.82] : [0.46, 0.78, 0.42]);
            }
            emissive = M3.scale(colorRgb, 0.18);
          } else if (part.emissiveDay || part.emissiveNight) {
            emissive = M3.lerpRgb(part.emissiveDay || [0, 0, 0], part.emissiveNight || [0, 0, 0], nightGlow);
            if (part.isLight && nightGlow > 0.15) {
              eng.pushLight(part.pos, M3.scale([1.0, 0.76, 0.42], nightGlow * 0.72));
            }
          } else if (this.viewMode === "foundation" && part.layer === "rebar") {
            emissive = [0.22, 0.08, 0.04];
          }

          // Highlight hovered / inspected part when using inspect or paint tools!
          if ((this.activeTool === "inspect" || this.activeTool === "paint") &&
              ((this.hoveredPart && this.hoveredPart.id === part.id) || (this.inspectedPart && this.inspectedPart.id === part.id))) {
            emissive = [0.35, 0.28, 0.06];
          }

          eng.pushDraw({
            shape: part.shape, pos, size, rot: part.rot, tex, colorRgb,
            uvTile: part.uvTile, worldUV: part.worldUV, alpha: part.alpha * vis.alphaMul,
            spec, emissive, noShadow: part.noShadow || vis.alphaMul < 0.7, unlit: part.unlit,
          });
        } else if (this.activeTool === "build" && activeSet.has(part.id) && this.guidesOn) {
          const isHover = this.hoveredPart && (this.hoveredPart.id === part.id || (part.groupId && this.hoveredPart.groupId === part.groupId));
          const prog = this.partProgress.get(part.groupId || part.id) || 0;
          const g = GUIDE_DATA.getSubGuide(part.stageIndex, part.subIdx);
          // Progressive sinking visual for stakes / posts hammered in multiple hits!
          const sinkY = prog > 0 && part.stageIndex === 0 && part.subIdx === 0 ? -prog * 0.08 : 0;
          eng.pushDraw({
            shape: part.shape, pos: [part.pos[0], part.pos[1] + sinkY, part.pos[2]],
            size: [part.size[0] * 1.02, part.size[1] * 1.02, part.size[2] * 1.02],
            rot: part.rot, tex: "white",
            colorRgb: isHover ? [1.0, 0.85, 0.25] : (prog > 0 ? [1.0, 0.72, 0.28] : [0.28, 0.72, 1.0]),
            emissive: isHover ? [0.65, 0.48, 0.08] : (prog > 0 ? [0.48, 0.30, 0.04] : [0.10 + pulse * 0.12, 0.34 + pulse * 0.18, 0.56 + pulse * 0.18]),
            alpha: isHover ? 0.82 : (prog > 0 ? 0.66 : (0.34 + pulse * 0.16)),
            unlit: true, isGhost: true, noShadow: true,
          });
        }
      }

      this._emitSolarPanels(eng);

      // Cute calico cat visitor relaxing on the sunlit wood deck!
      if (this.hasCat && this.viewMode !== "foundation" && this.viewMode !== "xray") {
        const cx = 2.65, cy = 0.54, cz = 3.92;
        const tailWag = Math.sin(eng.elapsed * 3.2) * 0.35;
        eng.pushDraw({ shape: "box", pos: [cx, cy + 0.08, cz], size: [0.22, 0.16, 0.34], tex: "white", colorRgb: [0.96, 0.94, 0.88] });
        eng.pushDraw({ shape: "box", pos: [cx + 0.04, cy + 0.10, cz - 0.05], size: [0.15, 0.13, 0.16], tex: "white", colorRgb: [0.85, 0.48, 0.20] });
        eng.pushDraw({ shape: "sphere", pos: [cx, cy + 0.20, cz + 0.16], size: [0.19, 0.17, 0.18], tex: "white", colorRgb: [0.96, 0.94, 0.88] });
        eng.pushDraw({ shape: "cone", pos: [cx - 0.06, cy + 0.29, cz + 0.16], size: [0.06, 0.08, 0.06], tex: "white", colorRgb: [0.22, 0.18, 0.16] });
        eng.pushDraw({ shape: "cone", pos: [cx + 0.06, cy + 0.29, cz + 0.16], size: [0.06, 0.08, 0.06], tex: "white", colorRgb: [0.85, 0.48, 0.20] });
        eng.pushDraw({ shape: "cylinder", pos: [cx, cy + 0.14, cz - 0.22], rot: [0.9, tailWag, 0], size: [0.04, 0.24, 0.04], tex: "white", colorRgb: [0.24, 0.20, 0.18] });
      }

      // Rain shower event particles & seasonal drifting sakura petals / autumn leaves
      if (this.rainTimer > 0) {
        this.rainTimer -= dt;
        if (Math.random() < 0.9) {
          for (let i = 0; i < 3; i++) {
            eng.spawnParticles([(Math.random() - 0.5) * 14, 9.5, (Math.random() - 0.5) * 12], 1, "#9ccdf0", { speed: 0.4, upBias: -6.5, gravity: 14, life: 0.9, size: 0.07 });
          }
        }
      } else if ((this.allDone || this.stageIdx >= 13) && Math.random() < dt * 2.2) {
        const treeId = this.styles.tree;
        const leafCol = treeId === "tree_sakura" ? "#f9c5d5" : (treeId === "tree_maple" ? "#d95b32" : "#b8e09e");
        eng.spawnParticles([4.9 + (Math.random() - 0.5) * 2.2, 3.3, 1.8 + (Math.random() - 0.5) * 2.2], 1, leafCol, { speed: 1.4, upBias: 0.2, gravity: 0.9, life: 2.2, size: 0.08 });
      }

      // Update Hold-to-Set progress ring & Timing Precision Gauge animation
      if (this.holdState) {
        const hs = this.holdState;
        const ratio = (performance.now() - hs.start) / hs.dur;
        const sp = eng.worldToScreen(hs.part.pos);
        this.ui.showActionRing(sp, ratio, ratio >= 1 ? "OK" : `${Math.round(ratio * 100)}%`);
        if (ratio >= 1) {
          const p = hs.part;
          this.holdState = null;
          this.ui.showActionRing(null, 0, "");
          this.masterPts += 1;
          this.placePart(p);
        }
      }
      if (this.timingState) {
        const ts = this.timingState;
        ts.phase += ts.dir * ts.speed * dt;
        if (ts.phase >= 0.98) { ts.phase = 0.98; ts.dir = -1; }
        if (ts.phase <= 0.02) { ts.phase = 0.02; ts.dir = 1; }
        this.ui.showTimingPanel(true, GUIDE_DATA.getSubGuide(ts.part.stageIndex, ts.part.subIdx).badge, ts.part.label, ts.phase * 100);
      }

      // Extra placed decor items + live placement ghost
      if (this.viewMode !== "foundation" && this.viewMode !== "xray") {
        for (const d of this.placedDecor) {
          if (this.viewMode === "f1" && d.pos[1] > 2.5) continue;
          this._emitDecorItem(eng, d, false, nightGlow);
        }
        if (this.activeTool === "decor" && this.decorHoverPos) {
          this._emitDecorItem(eng, { kind: this.selectedDecor, pos: this.decorHoverPos, rot: this.decorRot }, true, 0);
        }
      }

      if (!this.built.size && this.inTitle) {
        eng.pushDraw({
          pos: [0, 0.015, 0], size: [this.bp.HW * 2, 0.02, this.bp.HD * 2],
          tex: "blueprint", uvTile: 1.8, alpha: 0.75, noShadow: true,
        });
      }

      eng.render(dt);
      this.ui.updateCompass(eng.cam.yaw);

      // Project laser dimensions + axis bubbles onto 2D overlay
      const dimLines = this.measures.map((m) => ({
        a: eng.worldToScreen(m.a), b: eng.worldToScreen(m.b), label: m.label,
      }));
      if (this.measurePending) {
        const ptA = eng.worldToScreen(this.measurePending);
        if (ptA) dimLines.push({ a: ptA, b: { x: this.ptr.x, y: this.ptr.y }, label: "計測中…" });
      }
      const axisLabels = [];
      if (this.showGrid) {
        const M = this.bp.M;
        [["X1",-4*M],["X2",-2*M],["X3",0],["X4",2*M],["X5",4*M]].forEach(([lbl, x]) => {
          axisLabels.push({ label: lbl, pt: eng.worldToScreen([x, 0.08, 5.45]) });
        });
        [["Y1",-3*M],["Y2",-M],["Y3",M],["Y4",3*M]].forEach(([lbl, z]) => {
          axisLabels.push({ label: lbl, pt: eng.worldToScreen([-6.45, 0.08, z]) });
        });
      }
      this.ui.renderOverlays(dimLines, axisLabels);

      if (this.beaconTimer > 0) this.beaconTimer -= dt;
      const rem = this.inTitle || this.inPlanning || this.tourMode || this.fpvMode || this.allDone || this.activeTool !== "build" ? [] : this.getRemainingParts();
      if (this.guidesOn && (this.beaconTimer > 0 || (rem.length > 0 && rem.length <= 3))) {
        this.ui.updateBeacons(rem.slice(0, 6).map((p) => eng.worldToScreen(p.pos)).filter(Boolean));
      } else {
        this.ui.updateBeacons([]);
      }

      requestAnimationFrame((next) => this.loop(next));
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    try {
      window.houseGame = new HouseGame();
    } catch (err) {
      console.error("Failed to start game:", err);
      const b = document.createElement("div");
      b.style.cssText = "position:fixed;inset:20px;background:#fff;padding:24px;border-radius:14px;font-family:sans-serif;z-index:999;";
      b.textContent = "WebGLの初期化に失敗しました: " + err.message;
      document.body.appendChild(b);
    }
  });
})();
