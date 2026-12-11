/* Audecy AI site behaviour: menu, demo scenario, mobile folds, AI audit form with Calendly (Dec 2026) */
(function () {
  var CAL_URL = 'https://calendly.com/business-audecyai/new-meeting-1';
  var MAIL = 'business@audecyai.com';
  var W3F_KEY = 'b7f07507-bd86-408c-8693-0b075ac81ce3';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* mobile menu */
  var mb = $('.menu-btn'), mm = $('.mobile-menu');
  if (mb && mm) {
    mb.addEventListener('click', function () {
      var open = mb.getAttribute('aria-expanded') !== 'true';
      mb.setAttribute('aria-expanded', open); mm.classList.toggle('open', open);
    });
    $$('a', mm).forEach(function (a) { a.addEventListener('click', function () { mb.setAttribute('aria-expanded', 'false'); mm.classList.remove('open'); }); });
  }

  /* mobile folds: long blocks collapse on small screens */
  $$('[data-fold]').forEach(function (box) {
    var btn = document.querySelector('[data-fold-btn="' + box.getAttribute('data-fold') + '"]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var open = !box.classList.contains('unfold');
      box.classList.toggle('unfold', open);
      btn.textContent = open ? btn.getAttribute('data-less') : btn.getAttribute('data-more');
      btn.setAttribute('aria-expanded', open);
    });
  });

  /* live demo: real world scenario stepper */
  var scn = $('#scenario');
  if (scn) {
    var S = [
      { day: 0, t: 'Day 0, normal running', h: 'Baseline learned', p: 'The model has learned how this pump vibrates, draws current and holds pressure across shifts and loads.', vib: '1.8', health: '96%', rul: 'No fault' },
      { day: 12, t: 'Day 12, early warning', h: 'Bearing defect frequency appears', p: 'Overall vibration is still inside the ISO limit, so a route based check would pass it. The envelope spectrum already shows the outer race frequency.', vib: '2.0', health: '82%', rul: 'Watch' },
      { day: 19, t: 'Day 19, diagnosis', h: 'Outer race bearing wear, 89% confidence', p: 'Fault class, likely cause and a time to failure go to the maintenance lead on WhatsApp, with a work order raised in the CMMS.', vib: '2.6', health: '64%', rul: '24 days' },
      { day: 38, t: 'Day 38, planned fix', h: 'Bearing swapped in the Sunday shutdown', p: 'A four hour planned stop with the part already on the shelf, instead of a seized pump in the middle of a shift.', vib: '1.7', health: '97%', rul: 'Reset' }
    ];
    var W = 320, H = 110, D = 45, VMAX = 5.2;
    function vib(d) { if (d <= 10) return 1.8 + Math.sin(d * 1.7) * 0.08; if (d < 38) return proj(d) + Math.sin(d * 1.3) * 0.05; return 1.7 + Math.sin(d * 2.1) * 0.07; }
    function proj(d) { return 1.8 + 0.102 * Math.pow(Math.max(d - 10, 0), 0.937); }
    function X(d) { return d / D * W; } function Y(v) { return H - 8 - v / VMAX * (H - 16); }
    function path(f, a, b) { var s = ''; for (var d = a; d <= b + 0.001; d += 0.5) { s += (s ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(f(d)).toFixed(1); } return s; }
    var svg = $('.scn-chart', scn);
    var lim = Y(4.5).toFixed(1);
    svg.innerHTML = '<path d="M0 ' + lim + 'H' + W + '" stroke="#c4553a" stroke-width="1" stroke-dasharray="3 4" opacity=".7"/>' +
      '<text x="' + (W - 4) + '" y="' + (lim - 4) + '" fill="#d98a74" font-size="9" text-anchor="end" font-family="Inter,sans-serif">ISO alarm 4.5 mm/s</text>' +
      '<path class="proj" fill="none" stroke="#6d675b" stroke-width="1.2" stroke-dasharray="4 4"/>' +
      '<path class="live" fill="none" stroke="#c9a84c" stroke-width="2"/>' +
      '<circle class="dot" r="4.5" fill="#c9a84c" stroke="#141414" stroke-width="2"/>';
    function show(i) {
      var s = S[i];
      $$('.scn-steps button', scn).forEach(function (b, j) { b.setAttribute('aria-pressed', j === i); });
      $('[data-s="t"]', scn).textContent = s.t; $('[data-s="h"]', scn).textContent = s.h; $('[data-s="p"]', scn).textContent = s.p;
      $('[data-s="vib"]', scn).textContent = s.vib; $('[data-s="health"]', scn).textContent = s.health; $('[data-s="rul"]', scn).textContent = s.rul;
      var end = Math.max(s.day, 0.5);
      $('.live', svg).setAttribute('d', path(vib, 0, end));
      $('.proj', svg).setAttribute('d', i >= 1 && i <= 2 ? path(proj, s.day, D) : '');
      var dot = $('.dot', svg); dot.setAttribute('cx', X(s.day)); dot.setAttribute('cy', Y(vib(s.day)));
    }
    $$('.scn-steps button', scn).forEach(function (b, j) { b.addEventListener('click', function () { show(j); }); });
    show(0);
  }

  /* AI audit form and Calendly booking */
  var form = $('#audit-form');
  if (!form) return;
  var step2 = $('#audit-step2'), err = $('.err', form), steps = $$('.steps span');
  var calLoaded = false;
  function loadCalendly(cb) {
    if (window.Calendly) return cb();
    if (!calLoaded) {
      calLoaded = true;
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://assets.calendly.com/assets/external/widget.css'; document.head.appendChild(l);
      var s = document.createElement('script'); s.src = 'https://assets.calendly.com/assets/external/widget.js'; s.async = true; document.head.appendChild(s);
    }
    var tries = 0; (function wait() { if (window.Calendly) return cb(); if (++tries > 80) return cb(new Error('calendly')); setTimeout(wait, 100); })();
  }
  function vals() {
    var fd = new FormData(form), o = {};
    fd.forEach(function (v, k) { if (o[k]) { o[k] = [].concat(o[k], v); } else { o[k] = v; } });
    ['assets', 'pains'].forEach(function (k) { o[k] = o[k] ? [].concat(o[k]) : []; });
    return o;
  }
  function summary(o) {
    return 'Company: ' + o.company + '\nIndustry: ' + o.industry + '\nAssets: ' + (o.assets.join(', ') || 'not given') +
      '\nFleet size: ' + (o.fleet || 'not given') + '\nPain points: ' + (o.pains.join(', ') || 'not given') + (o.notes ? '\nNotes: ' + o.notes : '') + (o.phone ? '\nPhone: ' + o.phone : '');
  }
  function mailto(o) {
    return 'mailto:' + MAIL + '?subject=' + encodeURIComponent('AI audit request, ' + o.company) + '&body=' + encodeURIComponent('Name: ' + o.name + '\nEmail: ' + o.email + '\n' + summary(o));
  }
  function openStep2(o, saved) {
    form.hidden = true; step2.hidden = false;
    steps.forEach(function (s, i) { s.classList.toggle('on', i === 1); });
    var note = $('.done', step2);
    note.innerHTML = saved
      ? 'Thanks, ' + esc(o.name.split(' ')[0]) + '. We have your details. Pick a 30 minute slot below, or we will call you within one working day.'
      : 'Thanks, ' + esc(o.name.split(' ')[0]) + '. Pick a slot below. If you would rather not book now, <a href="' + mailto(o) + '">email these details to us</a> and we will reply within one working day.';
    var box = $('.cal-wrap', step2);
    loadCalendly(function (e) {
      if (e || !window.Calendly) { box.innerHTML = '<a class="btn" href="' + CAL_URL + '" target="_blank" rel="noopener">Open the booking calendar</a>'; return; }
      box.innerHTML = '';
      window.Calendly.initInlineWidget({ url: CAL_URL + '?hide_gdpr_banner=1&primary_color=a8862f', parentElement: box,
        prefill: { name: o.name, email: o.email, customAnswers: { a1: summary(o) } } });
    });
    step2.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); err.textContent = '';
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var o = vals();
    if (o.website) return; // honeypot
    var btn = $('button[type="submit"]', form); btn.disabled = true; btn.textContent = 'Sending';
    var done = false;
    function go(saved) { if (done) return; done = true; btn.disabled = false; btn.textContent = 'Continue to pick a time'; openStep2(o, saved); }
    setTimeout(function () { go(false); }, 6000);
    fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: W3F_KEY, subject: 'AI audit request, ' + o.company, from_name: 'audecyai.com', replyto: o.email, botcheck: '',
        name: o.name, email: o.email, company: o.company, phone: o.phone || '', industry: o.industry, assets_to_monitor: o.fleet || '',
        which_assets: o.assets.join(', '), pain_points: o.pains.join(', '), notes: o.notes || '', page: location.pathname }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { go(!!(j && j.success)); })
      .catch(function () { go(false); });
  });
  var back = $('#audit-back');
  if (back) back.addEventListener('click', function () { step2.hidden = true; form.hidden = false; steps.forEach(function (s, i) { s.classList.toggle('on', i === 0); }); });
  var skip = $('#audit-skip');
  if (skip) skip.addEventListener('click', function (e) {
    e.preventDefault(); form.hidden = true; step2.hidden = false; steps.forEach(function (s, i) { s.classList.toggle('on', i === 1); });
    $('.done', step2).textContent = 'Pick a 30 minute slot. Tell us about your plant on the call.';
    var box = $('.cal-wrap', step2);
    loadCalendly(function (e2) {
      if (e2 || !window.Calendly) { box.innerHTML = '<a class="btn" href="' + CAL_URL + '" target="_blank" rel="noopener">Open the booking calendar</a>'; return; }
      box.innerHTML = ''; window.Calendly.initInlineWidget({ url: CAL_URL + '?hide_gdpr_banner=1&primary_color=a8862f', parentElement: box });
    });
  });
})();

/* hero explainer: play muted when in view, sound toggle */
(function () {
  var v = document.getElementById('pdmVideo'); if (!v) return;
  var b = document.querySelector('.hv-sound');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (b) b.addEventListener('click', function () { v.muted = false; v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); b.hidden = true; });
  v.addEventListener('volumechange', function () { if (b && !v.muted) b.hidden = true; });
  if (reduce || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { if (v.paused && v.muted) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } } else if (v.muted && !v.paused) { v.pause(); } });
  }, { threshold: 0.35 });
  io.observe(v);
})();

/* horizontal card rows: arrows, counter, keyboard */
(function () {
  Array.prototype.forEach.call(document.querySelectorAll('[data-hrow]'), function (row) {
    var t = row.querySelector('.hrow-track'), prev = row.querySelector('[data-prev]'), next = row.querySelector('[data-next]'), cnt = row.querySelector('.hrow-count');
    if (!t) return;
    var items = t.children;
    function step() { var a = items[0], b = items[1]; return a && b ? b.offsetLeft - a.offsetLeft : t.clientWidth; }
    function upd() {
      var max = t.scrollWidth - t.clientWidth - 2;
      if (prev) prev.disabled = t.scrollLeft <= 2; if (next) next.disabled = t.scrollLeft >= max;
      if (cnt) { var s = step() || 1, first = Math.round(t.scrollLeft / s) + 1, vis = Math.max(1, Math.round(t.clientWidth / s)); var last = Math.min(items.length, first + vis - 1); cnt.textContent = (last > first ? first + ' to ' + last : first) + ' of ' + items.length; }
      row.classList.toggle('fits', max <= 0);
    }
    if (prev) prev.addEventListener('click', function () { t.scrollBy({ left: -step(), behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { t.scrollBy({ left: step(), behavior: 'smooth' }); });
    t.setAttribute('tabindex', '0');
    t.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); t.scrollBy({ left: step(), behavior: 'smooth' }); } if (e.key === 'ArrowLeft') { e.preventDefault(); t.scrollBy({ left: -step(), behavior: 'smooth' }); } });
    t.addEventListener('scroll', function () { window.requestAnimationFrame(upd); }, { passive: true });
    window.addEventListener('resize', upd); upd();
  });
})();
