/* ILVARUM · Bewegung und kleine Helfer der Startseite.
   Alles hier ist Zugabe: Ohne dieses Skript ist die Seite vollständig lesbar. */
(function () {
  'use strict';

  var root = document.documentElement;
  var calm = root.classList.contains('calm');
  var fine = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  function all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- Einblenden beim Scrollen ---------- */
  if (!calm && 'IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        seen.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });

    var limit = window.innerHeight * 0.94;
    var row = -1, inRow = 0;
    all('[data-reveal]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top <= limit) return;
      /* Nachbarn in derselben Zeile kommen kurz nacheinander. */
      var top = Math.round(r.top);
      if (Math.abs(top - row) < 8) inRow++; else { row = top; inRow = 0; }
      el.style.setProperty('--i', inRow);
      el.classList.add('pre');
      seen.observe(el);
    });
  }

  /* Die Balken der Verteilung atmen leicht versetzt. */
  all('.bars').forEach(function (svg) {
    all('rect', svg).forEach(function (rect, i) { rect.style.setProperty('--b', i); });
  });

  /* ---------- Leiste: zeigt, wo man gerade ist ---------- */
  var rail = document.querySelector('.rail');
  var links = all('.rail-link[data-spy]');
  var thumb = document.querySelector('.rail-thumb');
  var targets = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  var active = -1;

  function moveThumb() {
    if (!thumb || active < 0) return;
    var a = links[active];
    thumb.style.transform = 'translate(' + a.offsetLeft + 'px,' + a.offsetTop + 'px)';
  }

  function setActive(i) {
    if (i === active) return;
    active = i;
    links.forEach(function (a, j) {
      a.classList.toggle('is-active', j === i);
      if (j === i) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    moveThumb();
  }

  function spy() {
    var line = window.innerHeight * 0.38;
    var best = 0, bestTop = -Infinity;
    for (var i = 0; i < targets.length; i++) {
      if (!targets[i]) continue;
      var top = targets[i].getBoundingClientRect().top;
      /* Liegen zwei Abschnitte nebeneinander, gilt der erste. */
      if (top <= line && top > bestTop + 4) { best = i; bestTop = top; }
    }
    var doc = document.documentElement;
    if (window.innerHeight + (window.pageYOffset || doc.scrollTop) >= doc.scrollHeight - 4) best = targets.length - 1;
    setActive(best);
  }

  if (rail && links.length) {
    if (thumb) {
      /* Erst setzen, dann einschalten: so springt die Scheibe beim Laden nicht. */
      thumb.style.transition = 'none';
      rail.classList.add('has-thumb');
      spy();
      void thumb.offsetWidth;
      thumb.style.transition = '';
    } else {
      spy();
    }
  }

  /* ---------- Licht, Glanz und Scrollen in einem Takt ---------- */
  var panels = all('.panel');
  var ring = document.querySelector('.ring');
  var px = -1, py = -1, inside = false, queued = false;
  var ang = 0, lastRaw = null;

  function frame() {
    queued = false;
    var sy = window.pageYOffset || 0;
    spy();

    /* Der Glanz der Chromschrift wandert mit Zeiger und Seite. */
    if (!calm) {
      var sheen = (sy * 0.022) + (inside ? (py / Math.max(window.innerHeight, 1)) * 44 - 12 : 0);
      root.style.setProperty('--sheen', sheen.toFixed(2) + '%');
    }

    if (!fine || calm) return;
    var vh = window.innerHeight;
    for (var i = 0; i < panels.length; i++) {
      var r = panels[i].getBoundingClientRect();
      if (r.bottom < -360 || r.top > vh + 360) continue;
      panels[i].style.setProperty('--mx', (px - r.left).toFixed(1) + 'px');
      panels[i].style.setProperty('--my', (py - r.top).toFixed(1) + 'px');
    }
    if (ring && inside) {
      var rr = ring.getBoundingClientRect();
      var raw = Math.atan2(py - (rr.top + rr.height / 2), px - (rr.left + rr.width / 2)) * 180 / Math.PI;
      if (lastRaw !== null) {
        var d = raw - lastRaw;
        if (d > 180) d -= 360; else if (d < -180) d += 360;
        ang += d;
      }
      lastRaw = raw;
      ring.style.setProperty('--ang', ang.toFixed(1) + 'deg');
    }
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(frame); } }

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', function () { queue(); moveThumb(); }, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveThumb);

  if (fine && !calm) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      px = e.clientX; py = e.clientY;
      if (!inside) { inside = true; root.classList.add('lit'); }
      queue();
    }, { passive: true });
    document.addEventListener('pointerleave', function () { inside = false; lastRaw = null; root.classList.remove('lit'); });

    /* ---------- Magnetische Knöpfe ---------- */
    all('[data-magnet]').forEach(function (el) {
      var dot = el.querySelector('.cta-dot');
      el.addEventListener('pointerenter', function () { el.classList.add('is-pulled'); });
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        var kx = clamp(dx * 0.16, -8, 8), ky = clamp(dy * 0.28, -7, 7);
        el.style.transform = 'translate(' + kx.toFixed(2) + 'px,' + ky.toFixed(2) + 'px)';
        if (dot) dot.style.transform = 'translate(' + (kx * 0.35).toFixed(2) + 'px,' + (ky * 0.35).toFixed(2) + 'px)';
      });
      el.addEventListener('pointerleave', function () {
        el.classList.remove('is-pulled');
        el.style.transform = '';
        if (dot) dot.style.transform = '';
      });
    });

    /* ---------- Bildschirme von Ordinum neigen sich zum Zeiger ---------- */
    all('[data-tilt]').forEach(function (el) {
      var box = el.closest('.panel') || el;
      box.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = clamp((e.clientX - r.left) / r.width - 0.5, -0.8, 0.8);
        var y = clamp((e.clientY - r.top) / r.height - 0.5, -0.8, 0.8);
        el.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg');
        el.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg');
      });
      box.addEventListener('pointerleave', function () {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------- Zahl im Drehregler zählt einmal hoch ---------- */
  var counter = document.querySelector('[data-count]');
  if (counter && !calm) {
    var goal = parseInt(counter.getAttribute('data-count'), 10) || 0;
    var t0 = 0;
    var step = function (now) {
      if (!t0) t0 = now;
      var k = clamp((now - t0) / 1100, 0, 1);
      counter.textContent = String(Math.round(goal * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    counter.textContent = '0';
    setTimeout(function () { requestAnimationFrame(step); }, 700);
  }

  /* ---------- Adresse kopieren ---------- */
  var copy = document.querySelector('[data-copy]');
  if (copy && navigator.clipboard && navigator.clipboard.writeText) {
    var label = copy.querySelector('[data-copy-label]');
    var idle = label ? label.textContent : '';
    var timer = 0;
    copy.hidden = false;
    copy.addEventListener('click', function () {
      navigator.clipboard.writeText(copy.getAttribute('data-copy')).then(function () {
        copy.classList.add('is-done');
        if (label) label.textContent = 'Kopiert';
        clearTimeout(timer);
        timer = setTimeout(function () { copy.classList.remove('is-done'); if (label) label.textContent = idle; }, 2200);
      }).catch(function () {
        var mail = document.getElementById('mail');
        if (!mail || !window.getSelection) return;
        var range = document.createRange();
        range.selectNodeContents(mail);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      });
    });
  }

  queue();
})();
