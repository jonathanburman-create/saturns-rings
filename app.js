(() => {
  const stage = document.getElementById("stage");
  const canvas = document.getElementById("sky-canvas");
  const ctx = canvas.getContext("2d");

  const eraCounter = document.getElementById("era-counter");
  const bubbleLeft = document.getElementById("bubble-left");
  const bubbleRight = document.getElementById("bubble-right");
  const tapHint = document.getElementById("tap-hint");

  const ringsBack = document.getElementById("saturn-rings-back");
  const ringsFront = document.getElementById("saturn-rings-front");

  const dawnOverlay = document.getElementById("dawn-overlay");
  const goodMorningEl = document.getElementById("good-morning");
  const spotifyWrap = document.getElementById("spotify-wrap");
  const replayBtn = document.getElementById("replay-btn");

  const START_YEARS = 400_000_000;
  const END_YEARS = 100_000_000;
  const TIME_TAPS_TOTAL = 10;
  const NUDGE_DELAY_MS = 2500;
  const DAWN_NUDGE_DELAY_MS = 2200;

  // States:
  // 0: intro
  // 1: line1 ("what are you looking for?")
  // 2: line2 ("saturn's rings")
  // 3: line3 ("you might be waiting a while")
  // 4: time_passing (each tap moves forward in time toward 100,000,000 years ago)
  // 5: rings_revealed (3 taps through twilight into 21 days)
  // 6: dawn_21_days (3 taps to reveal good morning, Maya + Olivia Dean)
  // 7: finale
  let state = 0;
  let timeTaps = 0;
  let targetProgress = 0;
  let displayProgress = 0;
  let tapVelocity = 0;
  let postRingTaps = 0;
  let finalTaps = 0;
  let lastFrameTime = performance.now();
  let nudgeTimerId = null;
  let dawnTimers = [];

  // Canvas entities
  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars = [];
  let shootingStars = [];
  let ringParticles = [];
  let stardustBursts = [];
  let burstTriggered = false;

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initStars();
  }

  function initStars() {
    const count = Math.min(135, Math.max(70, Math.floor((width * height) / 6200)));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.78,
      r: 0.6 + Math.random() * 1.45,
      baseAlpha: 0.25 + Math.random() * 0.65,
      twinkleSpeed: 0.8 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.35 + Math.random() * 0.9,
      warm: Math.random() > 0.72
    }));
  }

  function spawnRingParticles() {
    const saturnRect = document.getElementById("saturn-svg").getBoundingClientRect();
    const cx = saturnRect.left + saturnRect.width / 2;
    const cy = saturnRect.top + saturnRect.height / 2;

    ringParticles = Array.from({ length: 48 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const startDist = 95 + Math.random() * 130;
      const targetRx = (saturnRect.width * 0.34) * (0.78 + Math.random() * 0.3);
      const targetRy = targetRx * 0.24;
      return {
        cx,
        cy,
        angle,
        startDist,
        targetRx,
        targetRy,
        size: 1 + Math.random() * 1.8
      };
    });
  }

  function spawnShootingStar() {
    shootingStars.push({
      x: Math.random() * width * 0.85 + width * 0.1,
      y: Math.random() * height * 0.36,
      vx: -260 - Math.random() * 190,
      vy: 65 + Math.random() * 65,
      life: 1
    });
  }

  function triggerStardustBurst() {
    if (burstTriggered) return;
    burstTriggered = true;
    const saturnRect = document.getElementById("saturn-svg").getBoundingClientRect();
    const cx = saturnRect.left + saturnRect.width / 2;
    const cy = saturnRect.top + saturnRect.height / 2;

    stardustBursts = Array.from({ length: 34 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 88;
      return {
        x: cx + Math.cos(angle) * 28,
        y: cy + Math.sin(angle) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.58,
        life: 1,
        decay: 0.45 + Math.random() * 0.4,
        r: 1 + Math.random() * 1.8
      };
    });
  }

  function setBubble(bubbleEl, text) {
    bubbleEl.querySelector(".bubble-text").textContent = text;
    bubbleEl.classList.add("is-visible");
    bubbleEl.setAttribute("aria-hidden", "false");
  }

  function hideBubbles() {
    [bubbleLeft, bubbleRight].forEach((b) => {
      b.classList.remove("is-visible");
      b.setAttribute("aria-hidden", "true");
    });
  }

  function updateEraAndRings(p) {
    const years = Math.round(START_YEARS - (START_YEARS - END_YEARS) * p);
    eraCounter.textContent = `${years.toLocaleString("en-US")} years ago`;

    // Rings begin coalescing around p = 0.48 and reach full glow at p = 0.98
    const ringAlpha = p < 0.48 ? 0 : Math.min(1, (p - 0.48) / 0.5);
    ringsBack.style.opacity = `${ringAlpha}`;
    ringsFront.style.opacity = `${ringAlpha}`;
  }

  function clearTimers() {
    if (nudgeTimerId) {
      clearTimeout(nudgeTimerId);
      nudgeTimerId = null;
    }
    dawnTimers.forEach((id) => clearTimeout(id));
    dawnTimers = [];
  }

  function scheduleTapNudge(delayMs = NUDGE_DELAY_MS) {
    if (nudgeTimerId) {
      clearTimeout(nudgeTimerId);
    }
    nudgeTimerId = setTimeout(() => {
      tapHint.classList.add("is-visible");
    }, delayMs);
  }

  function hideTapNudge() {
    tapHint.classList.remove("is-visible");
    if (nudgeTimerId) {
      clearTimeout(nudgeTimerId);
      nudgeTimerId = null;
    }
  }

  function enterDawn21Days() {
    if (state >= 6) return;
    clearTimers();
    state = 6;
    finalTaps = 0;
    hideTapNudge();
    stage.classList.remove("is-twilight-1", "is-twilight-2", "is-era-hidden");
    stage.classList.add("is-dawn");
    eraCounter.textContent = "21 days";

    scheduleTapNudge(DAWN_NUDGE_DELAY_MS);
  }

  function enterFinale() {
    if (state === 7) return;
    clearTimers();
    state = 7;
    hideTapNudge();
    eraCounter.classList.remove("is-pulsing");
    stage.classList.add("is-finale");

    dawnOverlay.classList.add("is-visible");
    dawnOverlay.setAttribute("aria-hidden", "false");

    dawnTimers.push(
      setTimeout(() => {
        goodMorningEl.classList.add("is-visible");
      }, 200),
      setTimeout(() => {
        spotifyWrap.classList.add("is-visible");
      }, 480)
    );
  }

  function pulse21Days() {
    eraCounter.classList.remove("is-pulsing");
    void eraCounter.offsetWidth;
    eraCounter.classList.add("is-pulsing");
  }

  function completeTimePassing() {
    displayProgress = 1;
    targetProgress = 1;
    updateEraAndRings(1);
    state = 5;
    postRingTaps = 0;
    triggerStardustBurst();
    scheduleTapNudge(NUDGE_DELAY_MS);
  }

  function stepTimeForward() {
    if (timeTaps < TIME_TAPS_TOTAL) {
      timeTaps += 1;
      targetProgress = timeTaps / TIME_TAPS_TOTAL;
      tapVelocity = Math.min(1.6, tapVelocity + 0.95);
      spawnShootingStar();
      if (Math.random() < 0.5) spawnShootingStar();
    }
  }

  function advanceTap() {
    if (state === 7) return;

    hideTapNudge();

    if (state === 0) {
      state = 1;
      setBubble(bubbleLeft, "what are you looking for?");
      scheduleTapNudge(NUDGE_DELAY_MS);
    } else if (state === 1) {
      state = 2;
      hideBubbles();
      setBubble(bubbleRight, "saturn's rings");
      scheduleTapNudge(NUDGE_DELAY_MS);
    } else if (state === 2) {
      state = 3;
      hideBubbles();
      setBubble(bubbleLeft, "you might be waiting a while");
      scheduleTapNudge(NUDGE_DELAY_MS);
    } else if (state === 3) {
      state = 4;
      hideBubbles();
      spawnRingParticles();
      stepTimeForward();
      scheduleTapNudge(NUDGE_DELAY_MS);
    } else if (state === 4) {
      stepTimeForward();
      scheduleTapNudge(NUDGE_DELAY_MS);
    } else if (state === 5) {
      postRingTaps += 1;

      if (postRingTaps === 1) {
        stage.classList.add("is-era-hidden", "is-twilight-1");
        scheduleTapNudge(NUDGE_DELAY_MS);
      } else if (postRingTaps === 2) {
        stage.classList.add("is-twilight-2");
        scheduleTapNudge(NUDGE_DELAY_MS);
      } else {
        enterDawn21Days();
      }
    } else if (state === 6) {
      finalTaps += 1;

      if (finalTaps < 3) {
        pulse21Days();
        scheduleTapNudge(DAWN_NUDGE_DELAY_MS);
      } else {
        enterFinale();
      }
    }
  }

  function resetStory() {
    clearTimers();
    state = 0;
    timeTaps = 0;
    targetProgress = 0;
    displayProgress = 0;
    tapVelocity = 0;
    postRingTaps = 0;
    finalTaps = 0;
    burstTriggered = false;
    ringParticles = [];
    stardustBursts = [];
    shootingStars = [];

    stage.classList.remove(
      "is-era-hidden",
      "is-twilight-1",
      "is-twilight-2",
      "is-dawn",
      "is-finale"
    );
    hideBubbles();
    hideTapNudge();

    dawnOverlay.classList.remove("is-visible");
    dawnOverlay.setAttribute("aria-hidden", "true");
    eraCounter.classList.remove("is-pulsing");
    goodMorningEl.classList.remove("is-visible");
    spotifyWrap.classList.remove("is-visible");

    updateEraAndRings(0);
    scheduleTapNudge(NUDGE_DELAY_MS);
  }

  // Pointer & keyboard controls
  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest("#replay-btn") || e.target.closest("#spotify-wrap")) return;
    if (state < 7) {
      advanceTap();
    }
  });

  window.addEventListener("keydown", (e) => {
    if ((e.code === "Space" || e.code === "Enter") && !e.repeat && state < 7) {
      e.preventDefault();
      advanceTap();
    }
  });

  replayBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resetStory();
  });

  window.addEventListener("resize", resizeCanvas);

  // Main animation loop
  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    if (state === 4 && displayProgress < targetProgress) {
      displayProgress += (targetProgress - displayProgress) * Math.min(1, dt * 6.5);
      if (targetProgress - displayProgress < 0.002) {
        displayProgress = targetProgress;
      }
      updateEraAndRings(displayProgress);

      if (timeTaps >= TIME_TAPS_TOTAL && displayProgress >= 0.995) {
        completeTimePassing();
      }
    }

    if (tapVelocity > 0.01) {
      tapVelocity *= Math.pow(0.06, dt);
    } else {
      tapVelocity = 0;
    }

    ctx.clearRect(0, 0, width, height);

    const dawnDim = state >= 6 ? 0.35 : state === 5 && postRingTaps > 0 ? 0.65 : 1;

    // Draw twinkling stars (and streak briefly on each time tap)
    for (const s of stars) {
      if (tapVelocity > 0.02) {
        s.x -= s.speed * 170 * tapVelocity * dt;
        if (s.x < -20) {
          s.x = width + 20;
          s.y = Math.random() * height * 0.78;
        }
      }

      const twinkle = 0.65 + 0.35 * Math.sin(now * 0.001 * s.twinkleSpeed + s.phase);
      const alpha = s.baseAlpha * twinkle * dawnDim;
      ctx.strokeStyle = s.warm
        ? `rgba(250, 232, 198, ${alpha})`
        : `rgba(220, 232, 255, ${alpha})`;
      ctx.fillStyle = ctx.strokeStyle;

      if (tapVelocity > 0.12) {
        ctx.lineWidth = s.r * 1.1;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.speed * 14 * tapVelocity, s.y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Shooting stars
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const sh = shootingStars[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt * 1.9;
      if (sh.life <= 0) {
        shootingStars.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(252, 236, 200, ${sh.life * 0.75})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(sh.x - sh.vx * 0.07, sh.y - sh.vy * 0.07);
      ctx.stroke();
    }

    // Coalescing ring particles during time passing
    if (state === 4 && displayProgress > 0.25 && displayProgress < 0.98) {
      const gatherT = Math.min(1, (displayProgress - 0.25) / 0.7);
      const eased = 1 - Math.pow(1 - gatherT, 3);
      const tilt = -14 * (Math.PI / 180);

      for (const p of ringParticles) {
        const currentAngle = p.angle + now * 0.0007;
        const rx = p.startDist * (1 - eased) + p.targetRx * eased;
        const ry = p.startDist * 0.55 * (1 - eased) + p.targetRy * eased;
        const lx = Math.cos(currentAngle) * rx;
        const ly = Math.sin(currentAngle) * ry;
        const px = p.cx + lx * Math.cos(tilt) - ly * Math.sin(tilt);
        const py = p.cy + lx * Math.sin(tilt) + ly * Math.cos(tilt);

        const alpha = Math.sin(gatherT * Math.PI) * 0.78;
        ctx.fillStyle = `rgba(250, 231, 192, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stardust burst when rings complete
    for (let i = stardustBursts.length - 1; i >= 0; i--) {
      const b = stardustBursts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.96;
      b.vy *= 0.96;
      b.life -= b.decay * dt;
      if (b.life <= 0) {
        stardustBursts.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(255, 242, 210, ${b.life * 0.85})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(frame);
  }

  // Init
  resizeCanvas();
  resetStory();
  requestAnimationFrame(frame);
})();
