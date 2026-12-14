// Drawing kit for the Panel deck: manga panels, ink borders, focus lines, speech bubbles.
// Everything here only builds static decoration from attributes written in each scene's HTML;
// all motion lives in the scenes' GSAP timelines.
window.__timelines = window.__timelines || {};

(function () {
  const NS = "http://www.w3.org/2000/svg";

  // Seeded generator so decoration is identical on every load.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function svg(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  function points(str) {
    return str.trim().split(/\s+/).map((p) => p.split(",").map(Number));
  }

  // <div class="pnl" data-poly="x,y x,y ..."> in page pixels. The panel is sized to the
  // polygon's bounding box, its .pnl-in content is clipped to the polygon, and an ink border
  // (pathLength 1, so it can be drawn on) is laid over it.
  function panels(scope) {
    scope.querySelectorAll(".pnl[data-poly]").forEach((el) => {
      if (el.dataset.built) return;
      el.dataset.built = "1";
      const pts = points(el.dataset.poly);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
      Object.assign(el.style, { left: x0 + "px", top: y0 + "px", width: w + "px", height: h + "px" });
      const local = pts.map(([x, y]) => [x - x0, y - y0]);
      const inner = el.querySelector(":scope > .pnl-in");
      // Panels clip their art on purpose (spines dropping in, focus lines running off the edge).
      if (inner) inner.setAttribute("data-layout-allow-overflow", "");
      if (inner) inner.style.clipPath = "polygon(" + local.map(([x, y]) => x + "px " + y + "px").join(",") + ")";
      const border = svg("svg", { class: "pnl-border", width: w, height: h, viewBox: `0 0 ${w} ${h}` });
      border.appendChild(svg("polygon", { points: local.map((p) => p.join(",")).join(" "), pathLength: 1 }));
      el.appendChild(border);
    });
  }

  // <svg class="focus" data-focus="cx,cy,count,innerR,outerR,seed"> fills itself with tapered
  // ink wedges converging on (cx, cy), the manga "concentration lines".
  function focus(scope) {
    scope.querySelectorAll("svg.focus[data-focus]").forEach((el) => {
      if (el.dataset.built) return;
      el.dataset.built = "1";
      el.setAttribute("data-layout-ignore", "");
      const [cx, cy, count, r0, r1, seed] = el.dataset.focus.split(",").map(Number);
      const rand = rng(seed || 7);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.05;
        const spread = 0.004 + rand() * 0.012;
        const inner = r0 * (0.85 + rand() * 0.5);
        const p1 = [cx + Math.cos(a - spread) * r1, cy + Math.sin(a - spread) * r1];
        const p2 = [cx + Math.cos(a + spread) * r1, cy + Math.sin(a + spread) * r1];
        const p3 = [cx + Math.cos(a) * inner, cy + Math.sin(a) * inner];
        el.appendChild(svg("polygon", { class: "fl", points: [p1, p2, p3].map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ") }));
      }
    });
  }

  // <div class="bubble" data-tail="x,y"> draws an ellipse with a tail pointing at (x, y),
  // given relative to the bubble's own box. Text inside stays HTML.
  function bubbles(scope) {
    scope.querySelectorAll(".bubble[data-tail]").forEach((el) => {
      if (el.dataset.built) return;
      el.dataset.built = "1";
      const w = parseFloat(el.dataset.w), h = parseFloat(el.dataset.h);
      const [tx, ty] = el.dataset.tail.split(",").map(Number);
      const cx = w / 2, cy = h / 2;
      const ang = Math.atan2(ty - cy, tx - cx);
      const spread = 0.2;
      const base = (d) => [cx + Math.cos(ang + d) * (w / 2 - 6), cy + Math.sin(ang + d) * (h / 2 - 6)];
      const b1 = base(-spread), b2 = base(spread);
      const pad = 40;
      const s = svg("svg", {
        class: "bubble-shape",
        width: w + pad * 2,
        height: h + pad * 2,
        viewBox: `${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`,
        style: `left:${-pad}px;top:${-pad}px`,
      });
      const tail = [b1, [tx, ty], b2].map((p) => p.join(",")).join(" ");
      s.appendChild(svg("polygon", { class: "b-tail", points: tail }));
      s.appendChild(svg("ellipse", { class: "b-body", cx, cy, rx: w / 2 - 3, ry: h / 2 - 3 }));
      s.appendChild(svg("polygon", { class: "b-join", points: tail }));
      el.insertBefore(s, el.firstChild);
    });
  }

  function build(scope) {
    panels(scope);
    focus(scope);
    bubbles(scope);
  }

  window.Deck = { rng, build };
})();
