/* Mirsad homepage motion: number count-up, live product demo, rolling prices.
   Does nothing beyond the final state when the visitor prefers reduced motion. */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 4); };

  /* ---------- Hero numbers count up ---------- */
  function countUp(el, delay, ms) {
    var text = el.textContent, nums = [], re = /\d[\d,]*(\.\d+)?/g, m;
    while ((m = re.exec(text))) nums.push({ s: m.index, e: m.index + m[0].length, v: parseFloat(m[0].replace(/,/g, '')), d: (m[1] || '').length ? m[1].length - 1 : 0, comma: m[0].indexOf(',') > -1 });
    if (!nums.length) return;
    function fmt(n, x) { var s = n.toFixed(x.d); if (x.comma) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); return s; }
    function paint(p) {
      var out = '', last = 0;
      nums.forEach(function (x) { out += text.slice(last, x.s) + fmt(x.v * p, x); last = x.e; });
      el.textContent = out + text.slice(last);
    }
    paint(0);
    setTimeout(function () {
      var t0 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t0) / ms);
        paint(easeOut(p));
        if (p < 1) requestAnimationFrame(step); else el.textContent = text;
      })(t0);
    }, delay);
  }
  if (!reduce) {
    var delays = { c2: 700, c3: 850, c1: 1000 };
    document.querySelectorAll('.hero .chip b').forEach(function (b) {
      var chip = b.parentNode, d = 700;
      Object.keys(delays).forEach(function (k) { if (chip.classList.contains(k)) d = delays[k]; });
      b.classList.add('mx-cnt');
      countUp(b, d + 120, 900);
    });
  }

  /* ---------- Live product demo in "three steps" ---------- */
  var steps = document.querySelector('.steps');
  if (steps && !reduce && 'IntersectionObserver' in window) {
    var s = steps.querySelectorAll('.step');
    var typed = steps.querySelector('.amz-bar span');
    var search = steps.querySelector('.amz-bar i');
    var sv2 = steps.querySelector('.sv2');
    var mbtn = sv2 && sv2.querySelector('.m-btn');
    var rows = steps.querySelectorAll('.exp-r');
    var head = steps.querySelector('.exp-h b');
    var dl = steps.querySelector('.exp-b');
    var fmts = steps.querySelectorAll('.exp-f span');
    var word = typed ? typed.textContent : '';
    var timers = [], running = false, visible = false;

    if (typed && sv2 && mbtn && rows.length && head && dl) {
      steps.setAttribute('data-demo', '');
      typed.setAttribute('data-typed', '');
      var at = function (ms, fn) { timers.push(setTimeout(fn, ms)); };
      var focus = function (i) { s.forEach(function (x, j) { x.classList.toggle('is-on', i === j); }); };
      var reset = function () {
        typed.textContent = '';
        sv2.classList.remove('is-open');
        rows.forEach(function (r) { r.classList.remove('is-ticked'); });
        head.textContent = '0 products shortlisted';
        fmts.forEach(function (f) { f.classList.remove('is-hot'); });
      };
      var press = function (el, ms) { el.classList.add('is-press'); at(ms || 140, function () { el.classList.remove('is-press'); }); };
      var run = function () {
        timers.forEach(clearTimeout); timers = [];
        running = true; reset(); focus(0);
        for (var i = 1; i <= word.length; i++) (function (n) { at(250 + n * 110, function () { typed.textContent = word.slice(0, n); }); })(i);
        var t = 250 + word.length * 110 + 300;
        at(t, function () { press(search); });
        at(t + 500, function () { focus(1); mbtn.classList.add('is-ping'); });
        at(t + 1100, function () { mbtn.classList.remove('is-ping'); press(mbtn); });
        at(t + 1300, function () { sv2.classList.add('is-open'); });
        var t3 = t + 2900;
        at(t3, function () { focus(2); });
        rows.forEach(function (r, k) {
          at(t3 + 300 + k * 380, function () {
            r.classList.add('is-ticked');
            head.textContent = (k + 1) + ' product' + (k ? 's' : '') + ' shortlisted';
          });
        });
        var t4 = t3 + 300 + rows.length * 380 + 300;
        at(t4, function () { press(dl, 160); });
        fmts.forEach(function (f, k) { at(t4 + 350 + k * 220, function () { fmts.forEach(function (x) { x.classList.remove('is-hot'); }); f.classList.add('is-hot'); }); });
        at(t4 + 350 + fmts.length * 220 + 2600, function () { running = false; if (visible) run(); else finish(); });
      };
      var finish = function () {
        timers.forEach(clearTimeout); timers = []; running = false;
        typed.textContent = word; sv2.classList.add('is-open');
        rows.forEach(function (r) { r.classList.add('is-ticked'); });
        head.textContent = rows.length + ' products shortlisted';
        fmts.forEach(function (f) { f.classList.remove('is-hot'); });
        focus(-1);
      };
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible && !running) run();
        if (!visible && running) finish();
      }, { threshold: 0.35 }).observe(steps);
      finish();
    }
  }

  /* ---------- Pricing: roll the amounts when switching ---------- */
  var toggle = document.querySelectorAll('.toggle button');
  if (toggle.length && !reduce) {
    toggle.forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.dataset.p === 'm' ? 'pm' : 'py';
        document.querySelectorAll('.plans .amt b[data-pm]').forEach(function (el) {
          var next = el.dataset[k];
          el.textContent = el.dataset.mxPrev || el.textContent;
          if (el.dataset.mxPrev === next) return;
          el.classList.remove('is-in'); el.classList.add('is-out');
          setTimeout(function () {
            el.textContent = next; el.dataset.mxPrev = next;
            el.classList.remove('is-out'); void el.offsetWidth; el.classList.add('is-in');
          }, 120);
        });
        document.querySelectorAll('.plans .aed[data-pm]').forEach(function (el) {
          el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in');
        });
      });
    });
    document.querySelectorAll('.plans .amt b[data-pm]').forEach(function (el) { el.dataset.mxPrev = el.textContent; });
  }
})();
