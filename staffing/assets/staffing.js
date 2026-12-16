/* Audecy Staffing Solutions: menu, industry row, hiring steps, requirement form */
(function () {
  var KEY = 'b7f07507-bd86-408c-8693-0b075ac81ce3', MAIL = 'business@audecyai.com';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  var mb = $('.menu-btn'), mm = $('#mm');
  function menu(o) { mb.setAttribute('aria-expanded', o); mm.classList.toggle('open', o); }
  mb.addEventListener('click', function () { menu(mb.getAttribute('aria-expanded') !== 'true'); });
  $$('a', mm).forEach(function (a) { a.addEventListener('click', function () { menu(false); }); });

  var row = $('.hrow'), tr = $('.hrow-track'), bs = $$('.hrow-nav button'), cards = $$('.ind-card');
  function step() { return cards[1].offsetLeft - cards[0].offsetLeft; }
  function upd() {
    var first = Math.round(tr.scrollLeft / step()) + 1, vis = Math.max(1, Math.round(tr.clientWidth / step()));
    var end = tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 4; if (end) first = cards.length - vis + 1;
    $('.hrow-count').textContent = (vis > 1 ? first + ' to ' + Math.min(first + vis - 1, cards.length) : first) + ' of ' + cards.length;
    bs[0].disabled = tr.scrollLeft < 4; bs[1].disabled = end;
    row.classList.toggle('fits', tr.scrollWidth <= tr.clientWidth + 2);
  }
  bs.forEach(function (b) { b.addEventListener('click', function () { tr.scrollBy({ left: b.dataset.d * step(), behavior: 'smooth' }); }); });
  tr.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd); upd();

  var tabs = $$('[role=tab]');
  function pick(i, f) {
    tabs.forEach(function (t, j) { var on = i === j; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('#p' + j).hidden = !on; });
    if (f) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(i); });
    t.addEventListener('keydown', function (e) {
      var d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
      e.preventDefault(); pick((i + d + tabs.length) % tabs.length, true);
    });
  });

  var form = $('#req'), err = $('.err', form), sent = $('#sent');
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); err.textContent = '';
    var bad = $$('[required]', form).filter(function (x) { return !x.value.trim() || !x.checkValidity(); })[0];
    if (bad) { err.textContent = bad.name === 'email' && bad.value ? 'Please check the email address.' : 'Please fill in your name, company, email, phone and the roles you need.'; bad.focus(); return; }
    var fd = new FormData(form), v = function (k) { return String(fd.get(k) || '').trim(); };
    if (v('botcheck')) return;
    var o = { name: v('name'), email: v('email'), company: v('company'), phone: v('phone'), industry: v('industry'), openings: v('openings'), type_of_hiring: fd.getAll('type').join(', '), roles: v('roles') };
    var b = $('button[type=submit]', form); b.disabled = true; b.textContent = 'Sending';
    function done(ok) {
      b.disabled = false; b.textContent = 'Send requirement';
      var h = document.createElement('h3'), p = document.createElement('p');
      if (ok) { h.textContent = 'Thank you, we have your requirement'; p.textContent = 'We will call you on ' + o.phone + ' to prepare the role brief.'; sent.replaceChildren(h, p); form.hidden = true; sent.hidden = false; sent.focus(); return; }
      var body = Object.keys(o).map(function (k) { return k.replace(/_/g, ' ') + ': ' + o[k]; }).join('\n'), a = document.createElement('a');
      a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Hiring requirement, ' + o.company) + '&body=' + encodeURIComponent(body); a.textContent = 'email it to ' + MAIL;
      err.textContent = 'That did not go through. Please try again, or '; err.appendChild(a); err.appendChild(document.createTextNode('.'));
    }
    fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.assign({ access_key: KEY, subject: 'Hiring requirement, ' + o.company, from_name: 'staffing.audecyai.com', replyto: o.email }, o)) })
      .then(function (r) { return r.json(); }).then(function (j) { done(!!(j && j.success)); }).catch(function () { done(false); });
  });
})();
