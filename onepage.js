// The one-page site. Loads after script.js, which still runs the
// password gate, countdown and RSVP. This file adds:
//  - the sky: colors follow the time of day of whatever section is on screen
//  - parallax: photos in the bands move a little slower than the page
//  - the timeline nav: one click to any section; the stop you're at is highlighted
//    and a gold line fills in as you move through the day
(function() {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  // Sky colors through the day, by hour (17 = 5 PM).
  // top/bottom: sky gradient. warm: soft-light wash over photos. shade: darkening over photos.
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
    root.style.setProperty("--warm", rgba(blend("warm")));
    root.style.setProperty("--shade", rgba(blend("shade")));
  }

  // Each [data-time] element marks an hour. The hour at the middle of the screen is
  // interpolated between the nearest marks above and below.
  var marks = [], bands = [], stops = [], navBar = null, lastActive = -1;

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

    if (!reduceMotion) {
      bands.forEach(function(img) {
        var r = img.parentNode.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) return;
        var offset = (r.top + r.height / 2 - vh / 2) * -0.12;
        img.style.transform = "translate3d(0," + offset.toFixed(1) + "px,0)";
      });
    }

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

  // Buttons and links in the text (like "RSVP now") call showPage(). script.js's checkPw() also calls showPage("home").
  window.showPage = function(id) {
    var el = document.getElementById("page-" + id);
    if (el) goTo(el);
  };
  // There is no menu to open or close in this design
  window.toggleNav = window.closeNav = function() {};

  function init() {
    bands = Array.prototype.slice.call(document.querySelectorAll(".band > img"));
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
