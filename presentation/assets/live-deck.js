// Live deck playback. `hyperframes present` moves between slides and fragments by seeking, which
// would jump straight to each held frame. When this composition runs inside the presenter or
// audience window, a forward step instead plays the slide's own timeline from where it was to the
// new hold point at normal speed, so every click animates. Going back still jumps.
// Snapshots, checks and the Studio preview never run this, so every frame they capture stays a
// pure function of timeline time.
(function () {
  // `present` serves the deck inside its player iframe at /composition/ (sandboxed, so the parent
  // page cannot be inspected). Previews, snapshots and renders load the composition elsewhere.
  const inDeck = window.parent !== window && location.pathname.indexOf("/composition/") === 0;
  if (!inDeck || !window.gsap) return;

  let scenes = null;
  function sceneList() {
    if (!scenes) {
      // The runtime drops each host's data-duration once mounted, so a slide ends where the next begins.
      const root = document.querySelector('[data-composition-id="main"]');
      const total = parseFloat((root && root.getAttribute("data-duration")) || "0");
      const hosts = Array.from(document.querySelectorAll("[data-composition-src][data-composition-id][data-start]"))
        .map((el) => ({ id: el.getAttribute("data-composition-id"), start: parseFloat(el.getAttribute("data-start")) }))
        .sort((x, y) => x.start - y.start);
      scenes = hosts.map((h, i) => ({ id: h.id, start: h.start, end: i + 1 < hosts.length ? hosts[i + 1].start : total }));
    }
    return scenes;
  }
  function sceneAt(t) {
    return sceneList().find((s) => t >= s.start - 1e-4 && t < s.end - 1e-4) || null;
  }

  let last = null;
  let run = null;

  function stop() {
    if (run) {
      run.tween.kill();
      run = null;
    }
  }

  function play(fromT, toT) {
    stop();
    const scene = sceneAt(toT);
    if (!scene || !window.gsap) return;
    const tl = window.__timelines && window.__timelines[scene.id];
    if (!tl || typeof tl.render !== "function") return;
    const prev = sceneAt(fromT);
    const forwardInSlide = prev && prev.id === scene.id && toT > fromT;
    const enteringFromBefore = !prev || prev.start < scene.start;
    if (!forwardInSlide && !enteringFromBefore) return; // stepping back: keep the jump
    const from = forwardInSlide ? fromT - scene.start : 0;
    const to = toT - scene.start;
    if (to - from < 0.05) return;
    const clock = { t: from };
    tl.render(from, true, true);
    const tween = window.gsap.to(clock, {
      t: to,
      duration: to - from,
      ease: "none",
      onUpdate: () => tl.render(clock.t, true, true),
      onComplete: () => {
        tl.render(to, true, true);
        run = null;
      },
    });
    run = { tween };
  }

  function tick() {
    const p = window.__player;
    if (p && typeof p.getTime === "function") {
      const t = p.getTime();
      if (typeof t === "number" && isFinite(t)) {
        if (last === null) {
          last = t;
        } else if (Math.abs(t - last) > 0.02) {
          const playing = typeof p.isPlaying === "function" && p.isPlaying();
          if (playing) stop();
          else play(last, t);
          last = t;
        }
      }
    }
  }
  window.gsap.ticker.add(tick);
})();
