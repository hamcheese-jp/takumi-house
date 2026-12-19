// 6 Tactile Real-World Construction Mini-Workbenches (thumb-friendly for Smartphone & PC!)
// Modes: "screw" (torque dial), "trowel" (concrete smoothing & bubbles), "cut" (sawing along ink line),
//        "level" (spirit-level bubble centering), "wire" (3-core VVF terminal matching), "compact" (rammer hold)
(function () {
  class CraftWorkbench {
    constructor(panelEl, callbacks) {
      this.el = panelEl;
      this.cb = callbacks; // { onComplete(bonusPts, label), onCancel(), play(sound), vibrate(ms) }
      this.active = null;
      this.rafId = null;
      this.lastTime = 0;
    }

    isOpen() {
      return !!this.active;
    }

    open(mode, title, partName, opts = {}) {
      this.close(false);
      this.el.classList.remove("hidden");
      this.el.innerHTML = "";
      this.active = { mode, partName, opts, cleanup: null };

      const head = document.createElement("div");
      head.className = "craft-head";
      head.innerHTML = `
        <div>
          <div class="craft-title">${title}</div>
          <div class="craft-part">${partName}</div>
        </div>
        <button class="craft-cancel-btn" type="button">✕</button>
      `;
      head.querySelector("button").addEventListener("click", () => this.close(true));
      this.el.appendChild(head);

      const body = document.createElement("div");
      body.className = "craft-body";
      this.el.appendChild(body);

      switch (mode) {
        case "screw":   this._initScrew(body, opts); break;
        case "trowel":  this._initTrowel(body, opts); break;
        case "cut":     this._initCut(body, opts); break;
        case "level":   this._initLevel(body, opts); break;
        case "wire":    this._initWire(body); break;
        case "compact": this._initCompact(body); break;
        case "crane":   this._initCrane(body, opts); break;
        default:        this.close(true);
      }
    }

    close(notify = false) {
      if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
      if (this.active && this.active.cleanup) this.active.cleanup();
      this.active = null;
      this.el.classList.add("hidden");
      this.el.innerHTML = "";
      if (notify && this.cb.onCancel) this.cb.onCancel();
    }

    _finish(bonusPts, label) {
      const doneCb = this.cb.onComplete;
      this.close(false);
      if (doneCb) doneCb(bonusPts, label);
    }

    // ------------------------------------------------------------------
    // 1. SCREW / TIE-WIRE: Rotary Torque Dial (trace circle OR tap spin)
    // ------------------------------------------------------------------
    _initScrew(body, opts = {}) {
      const kind = opts.screwKind || "wrench";
      const icon = kind === "hacker" ? "∞" : (kind === "driver" ? "⊕" : "⬡");
      const subLabel = kind === "hacker" ? "結束ターン" : (kind === "driver" ? "ビス面一深度" : "締付トルク");
      const btnText = kind === "hacker" ? "↻ 右回しで結束" : (kind === "driver" ? "↻ 右回しでビス留め" : "↻ 右回しで締付");
      const doneText = kind === "hacker" ? "🌀 結束線 OK!" : (kind === "driver" ? "🌀 ビス面一 OK!" : "🔩 トルク締め OK!");
      body.innerHTML = `
        <div class="craft-hint" id="screw-hint">時計回り（右回し）に指で円をなぞって締め付けよう！</div>
        <div class="screw-wrap">
          <div class="screw-dial" id="screw-dial">
            <svg viewBox="0 0 120 120" width="118" height="118">
              <circle cx="60" cy="60" r="46" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.18)" stroke-width="10"/>
              <circle id="screw-arc" cx="60" cy="60" r="46" fill="none" stroke="#ffd166" stroke-width="10"
                      stroke-linecap="round" stroke-dasharray="289.03" stroke-dashoffset="289.03" transform="rotate(-90 60 60)"/>
            </svg>
            <div id="screw-bolt" class="screw-bolt">${icon}</div>
          </div>
          <div class="screw-side">
            <div id="screw-pct" class="craft-big-val">0%</div>
            <div class="craft-sub">${subLabel}</div>
            <button id="screw-tap" class="btn-primary craft-action-btn" type="button">${btnText}</button>
          </div>
        </div>
      `;
      const dial = body.querySelector("#screw-dial");
      const arc = body.querySelector("#screw-arc");
      const bolt = body.querySelector("#screw-bolt");
      const pctEl = body.querySelector("#screw-pct");
      const hintEl = body.querySelector("#screw-hint");

      let progress = 0; // 0..1 (~1.25 clockwise turns)
      let angleRad = 0;
      let lastAng = null;
      let dragging = false;

      const update = () => {
        const p = M3.clamp(progress, 0, 1);
        arc.setAttribute("stroke-dashoffset", String(289.03 * (1 - p)));
        arc.setAttribute("stroke", p > 0.72 ? "#4ade80" : "#ffd166");
        bolt.style.transform = `rotate(${Math.round(angleRad * 180 / Math.PI)}deg)`;
        pctEl.textContent = `${Math.round(p * 100)}%`;
        if (p >= 1) {
          this.cb.play("bolt");
          this.cb.vibrate([12, 24, 20]);
          this._finish(5, doneText);
        }
      };

      const addTurn = (deltaRad) => {
        if (deltaRad <= 0) {
          if (deltaRad < -0.08) {
            hintEl.textContent = "逆回しです！時計回り（右回し）で締まります";
            angleRad += deltaRad * 0.4;
            progress = Math.max(0, progress + deltaRad / (Math.PI * 6));
            update();
          }
          return;
        }
        hintEl.textContent = "時計回り（右回し）でギュッと締まってます！";
        angleRad += deltaRad;
        const prevStep = Math.floor(progress * 8);
        progress += deltaRad / (Math.PI * 2.5);
        if (Math.floor(progress * 8) > prevStep) {
          this.cb.play(kind === "hacker" ? "tie" : "ratchet");
          this.cb.vibrate(7);
        }
        update();
      };

      const getAng = (e) => {
        const r = dial.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height * 0.5), e.clientX - (r.left + r.width * 0.5));
      };

      dial.addEventListener("pointerdown", (e) => {
        dragging = true;
        lastAng = getAng(e);
        try { dial.setPointerCapture(e.pointerId); } catch {}
      });
      dial.addEventListener("pointermove", (e) => {
        if (!dragging || lastAng === null) return;
        const a = getAng(e);
        let d = a - lastAng;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        lastAng = a;
        // Authentic right-hand rule: clockwise tightens!
        addTurn(d);
      });
      dial.addEventListener("pointerup", () => { dragging = false; lastAng = null; });
      dial.addEventListener("pointercancel", () => { dragging = false; lastAng = null; });

      body.querySelector("#screw-tap").addEventListener("click", () => {
        addTurn(Math.PI * 0.86);
      });
    }

    // ------------------------------------------------------------------
    // 2. TROWEL: Concrete Vibrator + Plaster Float (pop bubbles & smooth!)
    // ------------------------------------------------------------------
    _initTrowel(body, opts = {}) {
      const hint = opts.trowelKind === "stem"
        ? "立ち上がり天端のレベラーをなぞって水平±1mmの鏡面に仕上げよう！"
        : "バイブ＆トンボで生コン面をなぞり、気泡（ジャンカ）を消して平らに均そう！";
      body.innerHTML = `
        <div class="craft-hint">${hint}</div>
        <canvas class="craft-canvas" id="trowel-cv" width="320" height="104"></canvas>
        <div class="craft-footer">
          <div class="craft-meter-wrap"><div id="trowel-fill" class="craft-meter-fill"></div></div>
          <span id="trowel-pct" class="craft-pct">0%</span>
        </div>
      `;
      const cv = body.querySelector("#trowel-cv");
      const ctx = cv.getContext("2d");
      const fill = body.querySelector("#trowel-fill");
      const pctEl = body.querySelector("#trowel-pct");

      // 8 horizontal columns representing uneven concrete ridges + air bubbles
      const cols = 10;
      const bumps = Array.from({ length: cols }, (_, i) => 0.55 + Math.sin(i * 1.9) * 0.35);
      const bubbles = Array.from({ length: 12 }, (_, i) => ({
        x: 24 + ((i * 53) % 272),
        y: 22 + ((i * 37) % 60),
        r: 4 + (i % 3) * 2.5,
        popped: false,
      }));
      let toolX = -40, toolY = 52;
      let dragging = false;

      const draw = () => {
        ctx.clearRect(0, 0, cv.width, cv.height);
        const cw = cv.width / cols;
        for (let i = 0; i < cols; i++) {
          const b = bumps[i];
          const v = Math.round(122 + (1 - b) * 46);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
          ctx.fillRect(i * cw, 0, cw + 1, cv.height);
          // Subtle ridge lines while bumpy
          if (b > 0.12) {
            ctx.fillStyle = `rgba(60,64,68,${b * 0.45})`;
            ctx.fillRect(i * cw + 4, 16, cw - 8, 6);
            ctx.fillRect(i * cw + 8, 52, cw - 12, 5);
            ctx.fillRect(i * cw + 3, 82, cw - 6, 4);
          } else {
            ctx.fillStyle = "rgba(255,255,255,0.18)";
            ctx.fillRect(i * cw, 0, cw + 1, 20);
          }
        }
        // Air bubbles
        for (const bb of bubbles) {
          if (bb.popped) continue;
          ctx.beginPath();
          ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(42,46,52,0.58)";
          ctx.fill();
          ctx.strokeStyle = "rgba(230,238,245,0.75)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        // Trowel blade cursor
        if (toolX > -10) {
          ctx.save();
          ctx.translate(toolX, toolY);
          ctx.fillStyle = "#e2e8f0";
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 2;
          ctx.fillRect(-18, -14, 36, 28);
          ctx.strokeRect(-18, -14, 36, 28);
          ctx.fillStyle = "#b67238";
          ctx.fillRect(-5, -8, 10, 16);
          ctx.restore();
        }
      };

      const checkDone = () => {
        const bumpLeft = bumps.reduce((a, b) => a + b, 0) / cols;
        const bubDone = bubbles.filter((b) => b.popped).length / bubbles.length;
        const score = M3.clamp((1 - bumpLeft) * 0.65 + bubDone * 0.45, 0, 1);
        fill.style.width = `${Math.round(score * 100)}%`;
        pctEl.textContent = `${Math.round(score * 100)}%`;
        if (score >= 0.88) {
          this.cb.play("pour");
          this.cb.vibrate([10, 20, 15]);
          this._finish(6, "🫗 鏡面コテ仕上げ!");
        }
      };

      const strokeAt = (e) => {
        const r = cv.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * cv.width;
        const y = ((e.clientY - r.top) / r.height) * cv.height;
        toolX = x; toolY = y;
        const idx = M3.clamp(Math.floor((x / cv.width) * cols), 0, cols - 1);
        let changed = false;
        for (const o of [idx - 1, idx, idx + 1]) {
          if (o >= 0 && o < cols && bumps[o] > 0) {
            bumps[o] = Math.max(0, bumps[o] - 0.16);
            changed = true;
          }
        }
        for (const bb of bubbles) {
          if (!bb.popped && Math.hypot(bb.x - x, bb.y - y) < 32) {
            bb.popped = true;
            this.cb.play("bubble");
            this.cb.vibrate(6);
            changed = true;
          }
        }
        if (changed && Math.random() < 0.25) this.cb.play("pour");
        draw();
        checkDone();
      };

      cv.addEventListener("pointerdown", (e) => {
        dragging = true;
        try { cv.setPointerCapture(e.pointerId); } catch {}
        strokeAt(e);
      });
      cv.addEventListener("pointermove", (e) => { if (dragging) strokeAt(e); });
      cv.addEventListener("pointerup", () => { dragging = false; });
      draw();
    }

    // ------------------------------------------------------------------
    // 3. CUT: Saw / Utility Knife along dashed ink line (墨線カット!)
    // ------------------------------------------------------------------
    _initCut(body, opts) {
      const matColor = opts.foam ? "#62b5db" : "#c9a46d";
      const toolLabel = opts.foam ? "カッターを墨線に沿ってなぞって切断しよう" : "ノコギリで墨線に沿って前後に動かして切断しよう";
      body.innerHTML = `
        <div class="craft-hint">${toolLabel}</div>
        <canvas class="craft-canvas" id="cut-cv" width="320" height="96"></canvas>
        <div class="craft-footer">
          <div class="craft-meter-wrap"><div id="cut-fill" class="craft-meter-fill"></div></div>
          <span id="cut-pct" class="craft-pct">0%</span>
        </div>
      `;
      const cv = body.querySelector("#cut-cv");
      const ctx = cv.getContext("2d");
      const fill = body.querySelector("#cut-fill");
      const pctEl = body.querySelector("#cut-pct");

      let cutProg = 0; // 0..1 left-to-right across board
      let lastX = null;
      let dragging = false;
      const chips = [];

      const draw = () => {
        ctx.clearRect(0, 0, cv.width, cv.height);
        // Wood / foam plank
        ctx.fillStyle = matColor;
        ctx.fillRect(10, 14, cv.width - 20, 68);
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 14, cv.width - 20, 68);
        // Dashed carpenter ink line (墨線)
        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(22, 48);
        ctx.lineTo(cv.width - 22, 48);
        ctx.stroke();
        ctx.restore();
        // Cut kerf slit
        const kerfEnd = 22 + (cv.width - 44) * cutProg;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(22, 48);
        ctx.lineTo(kerfEnd, 48);
        ctx.stroke();
        // Moving saw blade / knife indicator
        ctx.fillStyle = "#f1f5f9";
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2;
        ctx.fillRect(kerfEnd - 6, 8, 12, 42);
        ctx.strokeRect(kerfEnd - 6, 8, 12, 42);
        ctx.fillStyle = "#c64b33";
        ctx.fillRect(kerfEnd - 7, 4, 14, 14);
        // Sawdust chips
        for (const c of chips) {
          ctx.fillStyle = opts.foam ? "#e0f4ff" : "#efd8b2";
          ctx.fillRect(c.x, c.y, 4, 4);
        }
      };

      const doSaw = (e) => {
        const r = cv.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * cv.width;
        if (lastX === null) { lastX = x; return; }
        const dx = Math.abs(x - lastX);
        lastX = x;
        if (dx < 2) return;
        cutProg = Math.min(1, cutProg + dx / 290);
        if (Math.random() < 0.4) {
          this.cb.play("saw");
          this.cb.vibrate(6);
        }
        const kx = 22 + (cv.width - 44) * cutProg;
        chips.push({ x: kx + (Math.random() - 0.5) * 14, y: 46 + (Math.random() - 0.5) * 26 });
        if (chips.length > 28) chips.shift();
        fill.style.width = `${Math.round(cutProg * 100)}%`;
        pctEl.textContent = `${Math.round(cutProg * 100)}%`;
        draw();
        if (cutProg >= 1) {
          this.cb.play("wood");
          this.cb.vibrate([10, 20, 15]);
          this._finish(6, "🪚 スパンッ! 切断OK!");
        }
      };

      cv.addEventListener("pointerdown", (e) => {
        dragging = true; lastX = null;
        try { cv.setPointerCapture(e.pointerId); } catch {}
        doSaw(e);
      });
      cv.addEventListener("pointermove", (e) => { if (dragging) doSaw(e); });
      cv.addEventListener("pointerup", () => { dragging = false; lastX = null; });
      draw();
    }

    // ------------------------------------------------------------------
    // 4. LEVEL: Authentic Glass Spirit-Level Vial (気泡を中央にキープ!)
    // ------------------------------------------------------------------
    _initLevel(body, opts) {
      const isSlope = !!opts.slope;
      const targetLabel = isSlope ? "勾配 1/50 (20mm/m)" : "0.0° 完璧垂直";
      body.innerHTML = `
        <div class="craft-hint">スライダーを調整して${isSlope ? "排水勾配 1/50（約1.1°・20mm/m）" : "垂直 0.0°"}に0.5秒キープしよう</div>
        <div class="level-vial">
          <div class="level-line level-line-l"></div>
          <div class="level-line level-line-r"></div>
          <div id="level-bubble" class="level-bubble"></div>
        </div>
        <div class="level-readout">
          <span id="level-deg" class="craft-big-val">${isSlope ? "0 mm/m" : "+2.4°"}</span>
          <span id="level-lock" class="craft-sub">調整中…</span>
        </div>
        <input id="level-slider" class="level-slider" type="range" min="-100" max="100" value="${Math.random() > 0.5 ? 58 : -58}" />
      `;
      const bubble = body.querySelector("#level-bubble");
      const degEl = body.querySelector("#level-deg");
      const lockEl = body.querySelector("#level-lock");
      const slider = body.querySelector("#level-slider");

      const targetOffset = isSlope ? 23 : (Math.random() - 0.5) * 32; // real 1/50 slope offset!
      let holdOk = 0;
      this.lastTime = performance.now();

      const tick = (now) => {
        if (!this.active || this.active.mode !== "level") return;
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;
        const err = parseFloat(slider.value) - targetOffset;
        const wobble = Math.sin(now * 0.004) * 2.2;
        const posPct = M3.clamp(50 + (err + wobble) * 0.42, 8, 92);
        bubble.style.left = `${posPct}%`;
        if (isSlope) {
          const dropMm = Math.max(-20, Math.round(20 + err * 0.45));
          degEl.textContent = `${dropMm} mm/m (${(dropMm * 0.057).toFixed(1)}°)`;
        } else {
          degEl.textContent = `${err >= 0 ? "+" : ""}${(err * 0.05).toFixed(1)}°`;
        }
        const inZone = Math.abs(err) <= 9;
        bubble.classList.toggle("ok", inZone);
        if (inZone) {
          holdOk += dt;
          lockEl.textContent = `ロック中… ${Math.round(Math.min(1, holdOk / 0.55) * 100)}%`;
          if (holdOk >= 0.55) {
            this.cb.play("level_lock");
            this.cb.vibrate([12, 24, 16]);
            this._finish(7, `📐 ${targetLabel} OK!`);
            return;
          }
        } else {
          holdOk = Math.max(0, holdOk - dt * 1.5);
          lockEl.textContent = "気泡を中央へ合わせよう";
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    // ------------------------------------------------------------------
    // 5. WIRE: VVF 3-Core Terminal Match (黒・白・緑アース結線!)
    // ------------------------------------------------------------------
    _initWire(body) {
      body.innerHTML = `
        <div class="craft-hint">左の電線をタップしてから、対応する右の端子に結線しよう！</div>
        <div class="wire-grid">
          <div class="wire-col" id="wire-src">
            <button class="wire-btn wire-black" data-c="L" type="button">● 黒（L・電圧）</button>
            <button class="wire-btn wire-white" data-c="N" type="button">○ 白（N・接地）</button>
            <button class="wire-btn wire-green" data-c="E" type="button">● 緑（アース）</button>
          </div>
          <div class="wire-mid">→</div>
          <div class="wire-col" id="wire-dst">
            <button class="wire-btn wire-dst-btn" data-t="N" type="button">N 端子（白）</button>
            <button class="wire-btn wire-dst-btn" data-t="E" type="button">⏚ アース（緑）</button>
            <button class="wire-btn wire-dst-btn" data-t="L" type="button">L 端子（黒）</button>
          </div>
        </div>
      `;
      let sel = null;
      const done = new Set();
      const srcBtns = body.querySelectorAll("#wire-src .wire-btn");
      const dstBtns = body.querySelectorAll("#wire-dst .wire-btn");

      srcBtns.forEach((b) => {
        b.addEventListener("click", () => {
          if (done.has(b.dataset.c)) return;
          sel = b.dataset.c;
          srcBtns.forEach((x) => x.classList.toggle("selected", x === b));
          this.cb.play("pop");
        });
      });
      dstBtns.forEach((b) => {
        b.addEventListener("click", () => {
          if (!sel || done.has(b.dataset.t)) return;
          if (sel === b.dataset.t) {
            done.add(sel);
            b.classList.add("connected");
            b.textContent = "✓ 結線OK!";
            body.querySelector(`#wire-src .wire-btn[data-c="${sel}"]`).classList.add("connected");
            sel = null;
            this.cb.play("wire");
            this.cb.vibrate(10);
            if (done.size >= 3) {
              this.cb.play("sub_complete");
              this._finish(6, "⚡ VVF導通OK!");
            }
          } else {
            this.cb.play("strip");
            this.cb.vibrate(24);
            b.classList.add("shake");
            setTimeout(() => b.classList.remove("shake"), 260);
          }
        });
      });
    }

    // ------------------------------------------------------------------
    // 6. COMPACT: Hold-to-Vibrate Plate Rammer (転圧・締固め!)
    // ------------------------------------------------------------------
    _initCompact(body) {
      body.innerHTML = `
        <div class="craft-hint">ボタンを長押ししてランマーで砕石をガッチリ締め固めよう！</div>
        <div class="compact-wrap">
          <div class="craft-big-val" id="comp-pct">0%</div>
          <div class="craft-meter-wrap" style="width:100%"><div id="comp-fill" class="craft-meter-fill"></div></div>
          <button id="comp-btn" class="btn-primary craft-action-btn compact-btn" type="button">💥 長押しで転圧（ダダダッ！）</button>
        </div>
      `;
      const btn = body.querySelector("#comp-btn");
      const fill = body.querySelector("#comp-fill");
      const pctEl = body.querySelector("#comp-pct");

      let holding = false;
      let prog = 0;
      let thumpAcc = 0;
      this.lastTime = performance.now();

      const start = (e) => { e.preventDefault(); holding = true; btn.classList.add("pressing"); };
      const stop = () => { holding = false; btn.classList.remove("pressing"); };
      btn.addEventListener("pointerdown", start);
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointercancel", stop);
      btn.addEventListener("pointerleave", stop);

      const tick = (now) => {
        if (!this.active || this.active.mode !== "compact") return;
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;
        if (holding) {
          prog = Math.min(1, prog + dt / 1.15);
          thumpAcc += dt;
          if (thumpAcc >= 0.13) {
            thumpAcc = 0;
            this.cb.play("compact");
            this.cb.vibrate(14);
          }
        }
        fill.style.width = `${Math.round(prog * 100)}%`;
        pctEl.textContent = `${Math.round(prog * 100)}%`;
        if (prog >= 1) {
          this.cb.play("sub_complete");
          this._finish(6, "💥 締固め 100%!");
          return;
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    // ------------------------------------------------------------------
    // 7. CRANE: Mobile Truck Crane Operator Console (建方・重機操縦!)
    //    Swing boom left/right (with pendulum sway!) + winch down onto target!
    // ------------------------------------------------------------------
    _initCrane(body, opts = {}) {
      const beamLabel = opts.isRidge ? "棟木（祝・上棟！）" : "構造梁・剛床パネル";
      body.innerHTML = `
        <div class="craft-hint">ラフタークレーンを操縦！左右で緑枠の真上へ旋回し、▼降ろすで${beamLabel}を着地させよう</div>
        <canvas class="craft-canvas crane-canvas" id="crane-cv" width="320" height="122"></canvas>
        <div class="crane-controls">
          <button id="crane-left" class="btn-secondary crane-btn" type="button">◀ 左旋回</button>
          <button id="crane-up" class="btn-secondary crane-btn" type="button">▲ 巻上</button>
          <button id="crane-down" class="btn-primary crane-btn" type="button">▼ 降ろす</button>
          <button id="crane-right" class="btn-secondary crane-btn" type="button">右旋回 ▶</button>
        </div>
      `;
      const cv = body.querySelector("#crane-cv");
      const ctx = cv.getContext("2d");

      const targetX = 160 + (Math.random() > 0.5 ? 58 : -54);
      const targetY = 98;
      let boomX = 160 + (targetX > 160 ? -92 : 92);
      let vx = 0;
      let sway = 0, swayV = 0;
      let cableLen = 28;
      const held = { l: false, r: false, u: false, d: false };

      const bindHold = (id, key) => {
        const b = body.querySelector(id);
        const on = (e) => { e.preventDefault(); held[key] = true; b.classList.add("pressing"); this.cb.onCraneInput && this.cb.onCraneInput(boomX / 320, cableLen / 82); };
        const off = () => { held[key] = false; b.classList.remove("pressing"); };
        b.addEventListener("pointerdown", on);
        b.addEventListener("pointerup", off);
        b.addEventListener("pointercancel", off);
        b.addEventListener("pointerleave", off);
      };
      bindHold("#crane-left", "l");
      bindHold("#crane-right", "r");
      bindHold("#crane-up", "u");
      bindHold("#crane-down", "d");

      this.lastTime = performance.now();
      const tick = (now) => {
        if (!this.active || this.active.mode !== "crane") return;
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;

        const dir = (held.r ? 1 : 0) - (held.l ? 1 : 0);
        const ax = dir * 320;
        vx = (vx + ax * dt) * Math.exp(-5.5 * dt);
        boomX = M3.clamp(boomX + vx * dt, 44, 276);

        // Realistic pendulum sway responding to boom acceleration
        const swayAcc = -vx * 0.045 - sway * 16 - swayV * 3.0;
        swayV += swayAcc * dt;
        sway += swayV * dt;

        if (held.d) cableLen = Math.min(84, cableLen + 46 * dt);
        if (held.u) cableLen = Math.max(20, cableLen - 46 * dt);

        const loadX = boomX + sway * (cableLen * 0.55);
        const loadY = 16 + cableLen;
        if (this.cb.onCraneMove) this.cb.onCraneMove((boomX - 160) / 120, cableLen / 84);

        // Check soft touchdown onto green target!
        const dx = Math.abs(loadX - targetX);
        const dy = Math.abs(loadY - targetY);
        const aligned = dx < 22;

        // Draw crisp side-view crane scene
        ctx.clearRect(0, 0, cv.width, cv.height);
        // Sky + horizon
        const sky = ctx.createLinearGradient(0, 0, 0, cv.height);
        sky.addColorStop(0, "#1e3a5f");
        sky.addColorStop(1, "#3b658c");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, cv.width, cv.height);

        // Support posts silhouette
        ctx.fillStyle = "#c8a06b";
        ctx.fillRect(targetX - 36, targetY + 6, 12, 22);
        ctx.fillRect(targetX + 24, targetY + 6, 12, 22);

        // Glowing target landing slot
        ctx.fillStyle = aligned ? "rgba(74,222,128,0.45)" : "rgba(255,209,102,0.28)";
        ctx.strokeStyle = aligned ? "#4ade80" : "#ffd166";
        ctx.lineWidth = 2;
        ctx.fillRect(targetX - 34, targetY - 6, 68, 13);
        ctx.strokeRect(targetX - 34, targetY - 6, 68, 13);

        // Crane boom jib overhead
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(boomX - 24, 6, 48, 8);
        ctx.strokeStyle = "#d97706";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 44);
        ctx.lineTo(boomX, 10);
        ctx.stroke();

        // Steel hoist cable & hook
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(boomX, 14);
        ctx.lineTo(loadX, loadY - 7);
        ctx.stroke();

        // Hanging hinoki timber beam!
        ctx.save();
        ctx.translate(loadX, loadY);
        ctx.rotate(sway * 0.015);
        ctx.fillStyle = opts.isRidge ? "#ef4444" : "#e3be84";
        ctx.strokeStyle = "#5c3d1e";
        ctx.lineWidth = 1.5;
        ctx.fillRect(-30, -5, 60, 10);
        ctx.strokeRect(-30, -5, 60, 10);
        ctx.restore();

        // Vertical alignment laser cue
        if (aligned) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = "#4ade80";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(loadX, loadY + 6);
          ctx.lineTo(targetX, targetY);
          ctx.stroke();
          ctx.restore();
        }

        if (aligned && dy < 7) {
          this.cb.play("wood");
          this.cb.vibrate([14, 24, 18]);
          this._finish(8, opts.isRidge ? "🏗 祝・棟木着地！" : "🏗 玉掛け外し OK!");
          return;
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  window.CraftWorkbench = CraftWorkbench;
})();
