// The one-page site. Loads after script.js, which runs the password gate, countdown and RSVP.
// This file adds, in order:
//  - the sky: the time-of-day tint over the photos follows whatever section is on screen
//  - the timeline nav: one click to any section; the stop you're at is highlighted
//    and a clay line fills in as you move through the day
//  - the airports map
//  - the cover-flow card stacks on phones
//  - the photos behind the panels
(function() {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  // Sky colors through the day, by hour (17 = 5 PM).
  // top/bottom: sky gradient. warm: soft-light wash over the photos. shade: darkening over the photos.
  var SKY = [
    { t: 12,   top: [79, 143, 208], bottom: [207, 228, 244], warm: [255, 190, 120, 0],    shade: [8, 12, 35, 0] },
    { t: 14,   top: [86, 146, 205], bottom: [226, 228, 218], warm: [255, 190, 120, .10],  shade: [8, 12, 35, 0] },
    { t: 16,   top: [104, 146, 196], bottom: [241, 220, 184], warm: [255, 176, 100, .22], shade: [8, 12, 35, 0] },
    { t: 17,   top: [122, 140, 186], bottom: [246, 196, 128], warm: [255, 150, 70, .45],  shade: [60, 30, 10, .05] },
    { t: 17.8, top: [91, 79, 134],   bottom: [240, 135, 90],  warm: [255, 120, 70, .45],  shade: [40, 15, 30, .12] },
    { t: 18.6, top: [35, 43, 85],    bottom: [155, 90, 124],  warm: [180, 100, 160, .30], shade: [20, 15, 50, .30] },
    { t: 21,   top: [7, 11, 30],     bottom: [24, 32, 63],    warm: [80, 90, 160, .25],   shade: [5, 8, 25, .45] }
  ];

  function mix(a, b, k) { return a + (b - a) * k; }
  function rgb(c) { return "rgb(" + c.map(Math.round).join(",") + ")"; }
  function rgba(c) { return "rgba(" + c.slice(0, 3).map(Math.round).join(",") + "," + c[3].toFixed(3) + ")"; }

  function paintSky(hour) {
    var i = 0;
    while (i < SKY.length - 2 && hour > SKY[i + 1].t) i++;
    var a = SKY[i], b = SKY[i + 1];
    var k = Math.min(1, Math.max(0, (hour - a.t) / (b.t - a.t)));
    function blend(key) { return a[key].map(function(v, j) { return mix(v, b[key][j], k); }); }
    root.style.setProperty("--sky-top", rgb(blend("top")));
    root.style.setProperty("--sky-bottom", rgb(blend("bottom")));
    root.style.setProperty("--sky-warm", rgba(blend("warm")));
    root.style.setProperty("--sky-shade", rgba(blend("shade")));
  }

  // Each [data-time] element marks an hour. The hour at the middle of the screen is
  // interpolated between the nearest marks above and below.
  var marks = [], stops = [], navBar = null, lastActive = -1;

  // Phone bar: the line from each dot to the next one, measured because labels differ in width
  function layoutNav() {
    stops.forEach(function(s, i) {
      if (i === stops.length - 1) return;
      var a = s.dot.getBoundingClientRect(), b = stops[i + 1].dot.getBoundingClientRect();
      s.li.style.setProperty("--seg", (b.left - a.left).toFixed(1) + "px");
    });
  }

  function measure() {
    layoutNav();
    marks = Array.prototype.map.call(document.querySelectorAll("[data-time]"), function(el) {
      var r = el.getBoundingClientRect();
      return { y: r.top + window.scrollY + r.height / 2, t: parseFloat(el.dataset.time) };
    });
  }

  function hourAt(y) {
    if (!marks.length) return 12;
    if (y <= marks[0].y) return marks[0].t;
    for (var i = 0; i < marks.length - 1; i++) {
      var a = marks[i], b = marks[i + 1];
      if (y <= b.y) return mix(a.t, b.t, (y - a.y) / (b.y - a.y));
    }
    return marks[marks.length - 1].t;
  }

  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight, mid = window.scrollY + vh / 2;
    paintSky(hourAt(mid));

    // Timeline: the current stop is the last one whose section has reached the middle of
    // the screen. Each stop's line fills as you scroll toward the next stop.
    var tops = stops.map(function(s) { return s.target.getBoundingClientRect().top - vh / 2; });
    var active = 0;
    tops.forEach(function(t, i) { if (t <= 0) active = i; });
    // At the very bottom of the page the last stop may never reach the middle
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) active = stops.length - 1;
    stops.forEach(function(s, i) {
      var p = 0;
      if (i < active) p = 1;
      else if (i === active && i < stops.length - 1) p = Math.min(1, Math.max(0, -tops[i] / (tops[i + 1] - tops[i])));
      s.li.style.setProperty("--p", p.toFixed(3));
      s.li.classList.toggle("passed", i < active);
      s.li.classList.toggle("active", i === active);
      if (i === active) s.a.setAttribute("aria-current", "true"); else s.a.removeAttribute("aria-current");
    });
    // On the phone bar, keep the current stop in view
    if (active !== lastActive && navBar && navBar.scrollWidth > navBar.clientWidth) {
      var li = stops[active].li;
      navBar.scrollTo({ left: li.offsetLeft - (navBar.clientWidth - li.offsetWidth) / 2, behavior: lastActive < 0 || reduceMotion ? "auto" : "smooth" });
    }
    lastActive = active;
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }

  function goTo(el) {
    measure(); update(); // the page was hidden behind the gate until now
    el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  // Buttons in the text (like "RSVP now") call showPage("rsvp"); script.js calls showPage("home") after the password.
  window.showPage = function(id) {
    var el = document.getElementById("page-" + id);
    if (el) goTo(el);
  };

  function init() {
    navBar = document.querySelector(".daynav ol");
    stops = Array.prototype.map.call(document.querySelectorAll(".daynav a"), function(a) {
      var target = document.getElementById(a.getAttribute("href").slice(1));
      a.addEventListener("click", function(e) { e.preventDefault(); goTo(target); });
      return { a: a, li: a.parentNode, dot: a.querySelector(".dn-dot"), target: target };
    });

    var reveals = document.querySelectorAll(".reveal");
    if (reduceMotion || !("IntersectionObserver" in window)) {
      reveals.forEach(function(el) { el.classList.add("in"); });
    } else {
      var io = new IntersectionObserver(function(entries) {
        entries.forEach(function(e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
      }, { rootMargin: "0px 0px -10% 0px" });
      reveals.forEach(function(el) { io.observe(el); });
    }

    measure(); update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function() { measure(); onScroll(); });
    // Images and fonts change the page height as they load
    window.addEventListener("load", function() { measure(); update(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function() { measure(); update(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

// The Airports section as a map. Draws a simple Southern California map (coastline,
// Catalina, the Mexican border, I-5 and I-10) from real coordinates, places a pin for each airport in
// window.AIRPORTS, and shows the selected airport's details: a popover beside the pin on
// wide screens, a card under the map on phones.
(function() {
  var root = document.getElementById("airmap");
  if (!root || !window.AIRPORTS) return;

  // Map area, in degrees. Longitude is squeezed by cos(latitude) so shapes aren't stretched.
  var LON0 = -118.85, LON1 = -116.2, LAT0 = 32.55, LAT1 = 34.3;
  var K = Math.cos(33.45 * Math.PI / 180);
  var W = 1000, H = Math.round(W * (LAT1 - LAT0) / ((LON1 - LON0) * K));
  function px(lat, lon) { return [(lon - LON0) / (LON1 - LON0) * W, (LAT1 - lat) / (LAT1 - LAT0) * H]; }
  function path(points) { return points.map(function(p, i) { var xy = px(p[0], p[1]); return (i ? "L" : "M") + xy[0].toFixed(1) + " " + xy[1].toFixed(1); }).join(" "); }

  // Coastline from Malibu down to the border, then Baja just past it
  var COAST = [
    [34.045, -118.95], [34.001, -118.806], [34.03, -118.68], [34.01, -118.50], [33.98, -118.465],
    [33.93, -118.435], [33.885, -118.41], [33.84, -118.39], [33.80, -118.40], [33.74, -118.41],
    [33.705, -118.293], [33.725, -118.24], [33.76, -118.19], [33.74, -118.105], [33.655, -118.0],
    [33.60, -117.88], [33.54, -117.785], [33.46, -117.70], [33.42, -117.62], [33.37, -117.56],
    [33.19, -117.38], [33.12, -117.33], [33.04, -117.295], [32.96, -117.27], [32.87, -117.255],
    [32.85, -117.275], [32.79, -117.255], [32.75, -117.25], [32.67, -117.245], [32.70, -117.21],
    [32.62, -117.14], [32.58, -117.13], [32.54, -117.125], [32.45, -117.10]
  ];
  var LAND = COAST.concat([[32.4, -116.0], [34.5, -116.0], [34.5, -119.0], [34.045, -119.0]]);
  var CATALINA = [[33.47, -118.60], [33.445, -118.50], [33.40, -118.40], [33.33, -118.31], [33.31, -118.33],
                  [33.36, -118.45], [33.43, -118.56], [33.47, -118.60]];
  var BORDER = [[32.535, -117.122], [32.58, -116.6], [32.62, -116.1]];
  var VENUE = { lat: 33.8335, lon: -116.5465 };

  var svg = root.querySelector(".airmap-svg");
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  root.style.setProperty("--map-ratio", (W / H).toFixed(4));
  var v = px(VENUE.lat, VENUE.lon);

  function label(lat, lon, text, cls) {
    var xy = px(lat, lon);
    return '<text class="' + cls + '" x="' + xy[0].toFixed(0) + '" y="' + xy[1].toFixed(0) + '">' + text + "</text>";
  }
  // Interstates, traced through the towns they pass (lat, lon)
  var I10 = [[34.015, -118.49], [34.03, -118.30], [34.03, -118.22], [34.06, -117.92], [34.065, -117.75],
             [34.068, -117.60], [34.07, -117.40], [34.06, -117.18], [34.00, -117.05], [33.93, -116.95],
             [33.925, -116.88], [33.92, -116.79], [33.92, -116.64], [33.90, -116.56], [33.85, -116.48],
             [33.80, -116.39], [33.76, -116.30], [33.72, -116.23], [33.70, -116.15]];
  var I5 = [[34.35, -118.50], [34.30, -118.45], [34.18, -118.32], [34.14, -118.27], [34.05, -118.22],
            [34.00, -118.15], [33.91, -118.07], [33.81, -117.92], [33.74, -117.83], [33.66, -117.75],
            [33.60, -117.67], [33.50, -117.66], [33.43, -117.61], [33.37, -117.555], [33.20, -117.365],
            [33.13, -117.31], [33.04, -117.275], [32.96, -117.245], [32.87, -117.215], [32.75, -117.20],
            [32.72, -117.16], [32.63, -117.09], [32.545, -117.03]];
  // An interstate shield, centered on the road
  function shield(lat, lon, num, cls) {
    var xy = px(lat, lon);
    return '<g class="am-shield' + (cls ? " " + cls : "") + '" transform="translate(' + xy[0].toFixed(1) + ' ' + xy[1].toFixed(1) + ')"><g class="am-shield-in">' +
      '<path class="am-shield-blue" d="M-19 -15 Q-19 -21 -13 -21 Q0 -17 13 -21 Q19 -21 19 -15 L19 2 Q19 15 0 23 Q-19 15 -19 2 Z"/>' +
      '<path class="am-shield-red" d="M-19 -15 Q-19 -21 -13 -21 Q0 -17 13 -21 Q19 -21 19 -15 L19 -10 L-19 -10 Z"/>' +
      '<text x="0" y="' + (num > 99 ? 8 : 10) + '"' + (num > 99 ? ' class="am-3digit"' : "") + '>' + num + "</text></g></g>";
  }

  svg.innerHTML =
    '<rect class="am-ocean" width="' + W + '" height="' + H + '"/>' +
    '<path class="am-land" d="' + path(LAND) + ' Z"/>' +
    '<path class="am-land" d="' + path(CATALINA) + ' Z"/>' +
    '<path class="am-border" d="' + path(BORDER) + '"/>' +
    [I5, I10].map(function(r) { return '<path class="am-road-casing" d="' + path(r) + '"/>'; }).join("") +
    [I5, I10].map(function(r) { return '<path class="am-road" d="' + path(r) + '"/>'; }).join("") +
    '<text class="am-city am-end am-wide-only" x="' + (v[0] + 80).toFixed(0) + '" y="' + (v[1] + 72).toFixed(0) + '">Palm Springs</text>' +
    '<text class="am-city am-end am-narrow-only am-tight" x="' + (W - 14) + '" y="' + (v[1] + 100).toFixed(0) + '">Palm Springs</text>' +
    label(34.17, -118.80, "Los Angeles", "am-city") +
    label(32.84, -117.10, "San Diego", "am-city") +
    label(33.03, -118.38, "Pacific Ocean", "am-sea am-mid") +
    label(33.30, -118.46, "Catalina", "am-small am-mid") +
    label(32.60, -116.45, "Mexico", "am-small am-mid") +
    shield(33.62, -117.70, 5) + shield(33.926, -116.915, 10);

  // Pins
  var pins = root.querySelector(".airmap-pins"), pop = document.getElementById("airmap-pop");
  var canvas = root.querySelector(".airmap-canvas");
  var current = null;
  // Phones: a soft wash over the map that leaves a clear circle around the selected pin
  var spot = document.createElement("span");
  spot.className = "airmap-spot";
  spot.setAttribute("aria-hidden", "true");
  pins.parentNode.insertBefore(spot, pins);
  window.AIRPORTS.forEach(function(a) {
    var xy = px(a.lat, a.lon);
    var b = document.createElement("button");
    b.type = "button";
    b.className = "airmap-pin";
    b.textContent = a.code;
    b.setAttribute("aria-label", a.name + ", " + a.type);
    b.setAttribute("aria-controls", "airmap-pop");
    b.style.left = (xy[0] / W * 100) + "%";
    b.style.top = (xy[1] / H * 100) + "%";
    b.addEventListener("click", function() { select(a, b); });
    a.pin = b;
    pins.appendChild(b);
  });

  function select(a, b) {
    current = a;
    window.AIRPORTS.forEach(function(x) { x.pin.setAttribute("aria-pressed", x === a ? "true" : "false"); });
    pop.innerHTML =
      '<div class="hotel-type">' + a.type + "</div>" +
      "<h4>" + a.name + "</h4>" +
      "<p>" + a.body + "</p>" +
      '<a class="hotel-link" href="' + a.maps + '" target="_blank" rel="noopener">View on Google Maps</a>';
    place();
  }

  // Wide maps: the popover floats below the pin (above it, for pins in the lower half),
  // leaning toward the middle of the map. Narrow maps: it sits under the map.
  function place() {
    if (!current) return;
    var wide = canvas.clientWidth >= 620;
    root.classList.toggle("airmap--wide", wide);
    var cw = canvas.clientWidth, ch = canvas.clientHeight;
    var x = current.pin.offsetLeft, y = current.pin.offsetTop, pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 30;
    if (!wide) {
      pop.style.left = pop.style.top = "";
      pop.style.setProperty("--caret", Math.min(Math.max(24, x), cw - 24) + "px");
      spot.style.setProperty("--sx", x + "px");
      spot.style.setProperty("--sy", y + "px");
      return;
    }
    var below = y / ch < 0.5;
    var left = Math.min(Math.max(12, x - pw / 2), cw - pw - 12);
    pop.style.left = left + "px";
    pop.style.top = (below ? y + gap : y - gap - ph) + "px";
    pop.dataset.side = below ? "below" : "above";
    pop.style.setProperty("--caret", (x - left) + "px"); // point the arrow at the pin
  }

  window.addEventListener("resize", place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
  select(window.AIRPORTS[0], window.AIRPORTS[0].pin);
})();

// On phones, card grids (hotels, things to do) become a cover-flow stack: the current
// card sits flat in the middle, and the others stand at an angle beside it, each tucked behind
// the one before. Swipe, tap a side card, tap a dot, or use the arrow keys to move one card
// at a time. The position is kept in a number (pos), not in the scroll position, so whenever
// it settles the current card is exactly centered and flat.
(function() {
  var phone = window.matchMedia("(max-width: 640px)");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Where a card sits when it is `o` cards away from the middle (o can be fractional mid-swipe)
  function look(o, w) {
    var s = o < 0 ? -1 : 1, a = Math.abs(o), x, rot, scale;
    if (a <= 1) {                                   // easing from the middle into the first side slot
      x = a * w * 0.42; rot = a * 48; scale = 1 - a * 0.16;
    } else {                                        // further cards tuck in behind, a little smaller each time
      x = w * 0.42 + (a - 1) * w * 0.15; rot = 48 + (a - 1) * 6; scale = 0.84 - (a - 1) * 0.07;
    }
    if (reduceMotion) rot = 0;
    return {
      transform: "translateX(" + (s * x).toFixed(1) + "px) perspective(800px) rotateY(" + (-s * rot).toFixed(1) + "deg) scale(" + scale.toFixed(3) + ")",
      z: String(100 - Math.round(a * 10)),
      opacity: a > 2.6 ? "0" : (a > 2 ? (1 - (a - 2) / 0.6).toFixed(2) : "1"),
      shade: Math.min(1, a) * 0.07 + Math.max(0, a - 1) * 0.05
    };
  }

  document.querySelectorAll(".hotels-grid").forEach(function(grid) {
    var cards = Array.prototype.slice.call(grid.children);
    if (cards.length < 2) return;
    grid.classList.add("swipe");
    grid.setAttribute("tabindex", "0");
    grid.setAttribute("aria-roledescription", "carousel");

    var pos = 0, anim = null;
    var dots = document.createElement("div");
    dots.className = "swipe-dots";
    cards.forEach(function(card, i) {
      var d = document.createElement("button");
      d.type = "button";
      d.setAttribute("aria-label", "Show card " + (i + 1) + " of " + cards.length);
      d.addEventListener("click", function() { goTo(i); });
      dots.appendChild(d);
    });
    grid.parentNode.insertBefore(dots, grid.nextSibling);

    // All cards share the tallest card's height, so the stack lines up
    function size() {
      if (!phone.matches) return;
      cards.forEach(function(c) { c.style.height = ""; });
      var h = Math.max.apply(null, cards.map(function(c) { return c.offsetHeight; }));
      cards.forEach(function(c) { c.style.height = h + "px"; });
      grid.style.height = (h + 40) + "px";
    }

    function draw() {
      if (!phone.matches) {
        grid.style.height = "";
        cards.forEach(function(c) { c.style.transform = c.style.zIndex = c.style.opacity = c.style.height = ""; c.style.removeProperty("--turn"); c.classList.remove("front"); });
        return;
      }
      var w = cards[0].offsetWidth, front = Math.round(pos);
      cards.forEach(function(c, i) {
        var l = look(i - pos, w);
        c.style.transform = l.transform;
        c.style.zIndex = l.z;
        c.style.opacity = l.opacity;
        c.style.setProperty("--turn", l.shade.toFixed(3));
        c.classList.toggle("front", i === front);
        // Only the front card's links can be tabbed to
        c.querySelectorAll("a").forEach(function(a) { if (i === front) a.removeAttribute("tabindex"); else a.setAttribute("tabindex", "-1"); });
      });
      Array.prototype.forEach.call(dots.children, function(d, i) { d.classList.toggle("on", i === front); });
    }

    // Glide pos to a whole card
    function goTo(i) {
      var target = Math.max(0, Math.min(cards.length - 1, i));
      if (anim) cancelAnimationFrame(anim);
      if (reduceMotion) { pos = target; draw(); return; }
      var from = pos, t0 = performance.now(), dur = 380;
      (function step(now) {
        var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        pos = from + (target - from) * e;
        draw();
        if (t < 1) anim = requestAnimationFrame(step); else { pos = target; draw(); anim = null; }
      })(t0);
    }

    // Swiping. Vertical swipes still scroll the page (touch-action: pan-y in the CSS).
    var startX = 0, startPos = 0, dragging = false, moved = false, lastX = 0, lastT = 0, vel = 0;
    grid.addEventListener("pointerdown", function(e) {
      if (!phone.matches || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (anim) { cancelAnimationFrame(anim); anim = null; }
      dragging = true; moved = false; startX = lastX = e.clientX; startPos = pos; lastT = e.timeStamp; vel = 0;
    });
    grid.addEventListener("pointermove", function(e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) { moved = true; try { grid.setPointerCapture(e.pointerId); } catch (err) {} }
      if (!moved) return;
      var w = cards[0].offsetWidth, p = startPos - dx / (w * 0.5);
      if (p < 0) p = p / 3; else if (p > cards.length - 1) p = cards.length - 1 + (p - cards.length + 1) / 3; // gentle stretch at the ends
      pos = p;
      var dt = e.timeStamp - lastT;
      if (dt > 0) vel = (e.clientX - lastX) / dt;
      lastX = e.clientX; lastT = e.timeStamp;
      draw();
    });
    function release() {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      // Settle on the nearest card; a quick flick that didn't get past halfway still moves one card
      var target = Math.round(pos), from = Math.round(startPos);
      if (target === from && Math.abs(vel) > 0.35) target = from + (vel < 0 ? 1 : -1);
      goTo(target);
    }
    grid.addEventListener("pointerup", release);
    grid.addEventListener("pointercancel", release);

    // A tap (not a swipe) on a side card brings it to the front; links work on the front card
    grid.addEventListener("click", function(e) {
      if (!phone.matches) return;
      if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
      var card = e.target.closest(".hotels-grid.swipe > *");
      if (card && !card.classList.contains("front")) { e.preventDefault(); goTo(cards.indexOf(card)); }
    }, true);

    grid.addEventListener("keydown", function(e) {
      if (!phone.matches) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goTo(Math.round(pos) + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); goTo(Math.round(pos) - 1); }
    });

    function refresh() { size(); draw(); }
    window.addEventListener("resize", refresh);
    if (phone.addEventListener) phone.addEventListener("change", refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    refresh();
  });
})();

// Photos behind the panels. Each band's photo (and its time-of-day tint) moves into a layer
// that runs from the top of its band down to the next band. Inside that layer the photo is
// sticky: it scrolls in with its band, then holds still while the panels slide up over it,
// until the next band's photo fades in over it. The bands keep only their captions.
(function() {
  var site = document.getElementById("site");
  var bandEls = Array.prototype.slice.call(document.querySelectorAll("#site .band"));
  if (!site || !bandEls.length) return;

  var holder = document.createElement("div");
  holder.className = "backdrops";
  holder.setAttribute("aria-hidden", "true");
  var layers = bandEls.map(function(band) {
    var layer = document.createElement("div"), pin = document.createElement("div");
    layer.className = "backdrop" + (band.classList.contains("band--hero") ? " backdrop--hero" : "");
    pin.className = "backdrop-pin";
    // Move the photo and its tints (not copy them), so each photo still loads once
    Array.prototype.slice.call(band.children).forEach(function(el) {
      if (el.tagName === "IMG" || el.classList.contains("band-warm") || el.classList.contains("band-shade")) pin.appendChild(el);
    });
    layer.appendChild(pin);
    holder.appendChild(layer);
    return { band: band, el: layer };
  });
  site.insertBefore(holder, site.firstChild);

  function layout() {
    var top0 = site.getBoundingClientRect().top, total = site.offsetHeight;
    var tops = layers.map(function(l) { return l.band.getBoundingClientRect().top - top0; });
    layers.forEach(function(l, i) {
      var fade = i + 1 < layers.length ? Math.round(layers[i + 1].band.offsetHeight * 0.3) : 0;
      l.el.style.top = tops[i] + "px";
      // Reach a little into the next band, under the part where the next photo fades in
      l.el.style.height = ((i + 1 < layers.length ? tops[i + 1] + fade : total) - tops[i]) + "px";
      l.el.style.setProperty("--fade", Math.round(l.band.offsetHeight * 0.3) + "px");
    });
  }
  // Re-measure whenever the page's height changes (photos and fonts loading, the menu opening, RSVP steps)
  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(site);
  window.addEventListener("resize", layout);
  window.addEventListener("load", layout);
  layout();
})();
