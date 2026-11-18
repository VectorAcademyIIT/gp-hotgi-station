/* Gram Panchayat master template – small, dependency-free JS.
   Everything works without JS; JS adds: text size, contrast, hero slideshow,
   animated meters, daily message, before/after slider, site search,
   live notices + complaint status from a published Google Sheet (CSV),
   and the e-mail feedback form. */
(function () {
  var G = window.GP || {};
  var L = document.documentElement.lang || 'mr';
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* Hide photos that fail to load (e.g. images linked from another site that is down) */
  function hideBroken(img) {
    var fb = img.getAttribute('data-fallback');
    if (fb && img.getAttribute('src') !== fb) { img.src = fb; return; }
    var f = img.closest('figure, .cmp'); (f || img).style.display = 'none';
  }
  document.querySelectorAll('img').forEach(function (img) {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) hideBroken(img);
    else img.addEventListener('error', function () { hideBroken(img); });
  });

  /* Text size A- A A+ */
  var sizes = [15, 17, 19, 21], idx = parseInt(store('gp-fs') || '1', 10);
  function applyFs() { document.documentElement.style.setProperty('--fs', sizes[idx] + 'px'); }
  if (store('gp-fs')) applyFs();
  document.querySelectorAll('[data-fs]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = parseInt(b.getAttribute('data-fs'), 10);
      idx = d === 0 ? 1 : Math.max(0, Math.min(sizes.length - 1, idx + d));
      applyFs(); store('gp-fs', String(idx));
    });
  });

  /* High contrast */
  if (store('gp-hc') === '1') document.body.classList.add('hc');
  var hc = document.getElementById('contrast');
  if (hc) hc.addEventListener('click', function () {
    var on = document.body.classList.toggle('hc'); store('gp-hc', on ? '1' : '0');
  });

  /* Hero slideshow */
  var slides = document.querySelectorAll('.hero-img');
  if (slides.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var s = 0;
    setInterval(function () { slides[s].classList.remove('on'); s = (s + 1) % slides.length; slides[s].classList.add('on'); }, 5000);
  }

  /* Animate bars when visible */
  var meters = document.querySelectorAll('.meters, .bar');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); } }); }, { threshold: .2 });
    meters.forEach(function (m) { io.observe(m); });
  } else { document.body.classList.add('no-js'); }

  /* Message of the day – rotates daily */
  var msg = document.getElementById('daily-msg');
  if (msg) { try { var arr = JSON.parse(msg.getAttribute('data-msgs')); if (arr.length) { var day = Math.floor(Date.now() / 864e5); msg.textContent = arr[day % arr.length]; } } catch (e) {} }


  /* RDD banner slider: drop slides whose image fails, then rotate */
  var gs = document.querySelector('.govslider');
  if (gs) {
    var frame = gs.querySelector('.gs-frame'), dotsBox = gs.querySelector('.gs-dots'), gi = 0, timer;
    function live() { return Array.prototype.filter.call(frame.querySelectorAll('.gs-slide'), function (a) { return !a.hidden; }); }
    function show(n) {
      var L = live(); if (!L.length) { gs.hidden = true; return; }
      gi = (n + L.length) % L.length;
      L.forEach(function (a, k) { a.classList.toggle('on', k === gi); });
      Array.prototype.forEach.call(dotsBox.children, function (d, k) { d.setAttribute('aria-selected', k === gi ? 'true' : 'false'); });
    }
    function dots() {
      dotsBox.innerHTML = ''; live().forEach(function (a, k) {
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-label', a.getAttribute('aria-label'));
        b.addEventListener('click', function () { show(k); }); dotsBox.appendChild(b);
      }); show(gi);
    }
    frame.querySelectorAll('.gs-slide img').forEach(function (img) {
      function bad() { img.closest('.gs-slide').hidden = true; dots(); }
      if (img.complete && img.naturalWidth === 0) bad(); else img.addEventListener('error', bad);
    });
    gs.querySelector('.gs-prev').addEventListener('click', function () { show(gi - 1); });
    gs.querySelector('.gs-next').addEventListener('click', function () { show(gi + 1); });
    dots();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timer = setInterval(function () { show(gi + 1); }, 5000);
      gs.addEventListener('mouseenter', function () { clearInterval(timer); });
      gs.addEventListener('mouseleave', function () { timer = setInterval(function () { show(gi + 1); }, 5000); });
    }
  }

  /* Before / after slider */
  document.querySelectorAll('.cmp').forEach(function (c) {
    var r = c.querySelector('.cmp-range');
    if (r) r.addEventListener('input', function () { c.style.setProperty('--pos', r.value + '%'); });
  });

  /* Infrastructure map pins – show label on tap (mobile) */
  document.querySelectorAll('.pin').forEach(function (p) { p.addEventListener('click', function () { p.classList.toggle('open'); }); });

  /* Simple CSV parser (handles quotes) */
  function parseCSV(text) {
    var rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    var head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
    return rows.filter(function (r) { return r.join('').trim(); }).map(function (r) { var o = {}; head.forEach(function (h, j) { o[h] = (r[j] || '').trim(); }); return o; });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* Live notices from Google Sheet (Norms 4 & 6) – columns: date,title_mr,title_en,link */
  var live = document.getElementById('live-notices');
  if (live && G.notices_csv) {
    live.innerHTML = '<p class="muted small">' + esc(live.getAttribute('data-loading')) + '</p>';
    fetch(G.notices_csv).then(function (r) { return r.text(); }).then(function (t) {
      var rows = parseCSV(t).sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); }).slice(0, 8);
      live.innerHTML = rows.length ? '<ul class="dated">' + rows.map(function (r) {
        var title = esc(r['title_' + L] || r.title_mr || r.title || '');
        var link = r.link ? '<a href="' + esc(r.link) + '" target="_blank" rel="noopener">' + title + '</a>' : title;
        return '<li><time>' + esc(r.date || '') + '</time><span><span class="badge-new">NEW</span> ' + link + '</span></li>';
      }).join('') + '</ul>' : '';
    }).catch(function () { live.innerHTML = ''; });
  }

  /* Complaint status tracking – columns: ticket,status,updated,remark */
  var tf = document.getElementById('track-form');
  if (tf) tf.addEventListener('submit', function (e) {
    e.preventDefault();
    var out = document.getElementById('track-out'), id = tf.ticket.value.trim().toUpperCase(), url = tf.getAttribute('data-csv');
    if (!url) { out.textContent = (L === 'mr' ? 'कृपया ग्रामपंचायत कार्यालयाशी संपर्क करा.' : 'Please contact the GP office.'); return; }
    out.textContent = '…';
    fetch(url).then(function (r) { return r.text(); }).then(function (t) {
      var row = parseCSV(t).filter(function (r) { return (r.ticket || '').toUpperCase() === id; })[0];
      out.innerHTML = row ? '<b>' + esc(row.status) + '</b> · ' + esc(row.updated || '') + (row.remark ? '<br>' + esc(row.remark) : '')
        : (L === 'mr' ? 'हा तक्रार क्रमांक सापडला नाही.' : 'Complaint number not found.');
    }).catch(function () { out.textContent = '—'; });
  });

  /* Feedback / volunteer form → opens e-mail app addressed to the GP (no server needed) */
  document.querySelectorAll('form.fb-form').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = new FormData(f), lines = [];
      d.forEach(function (v, k) { if (v) lines.push(k + ': ' + v); });
      var ref = 'GP-' + Date.now().toString(36).toUpperCase().slice(-6);
      var subj = encodeURIComponent('[' + (d.get('cat') || 'Feedback') + '] ' + f.getAttribute('data-subject') + ' – ' + ref);
      location.href = 'mailto:' + f.getAttribute('data-mail') + '?subject=' + subj + '&body=' + encodeURIComponent(lines.join('\n') + '\n\nRef: ' + ref);
    });
  });

  /* Site search (Norm 8) */
  var sf = document.getElementById('search-form');
  if (sf) {
    var idxData = null, res = document.getElementById('results');
    function run(q) {
      q = q.trim().toLowerCase(); if (!q) { res.innerHTML = ''; return; }
      var terms = q.split(/\s+/);
      var hits = idxData.map(function (p) {
        var hay = (p.title + ' ' + p.text).toLowerCase(), score = 0;
        terms.forEach(function (t) { var i = hay.indexOf(t); if (i >= 0) score += (p.title.toLowerCase().indexOf(t) >= 0 ? 5 : 1); });
        return { p: p, score: score };
      }).filter(function (h) { return h.score >= terms.length; }).sort(function (a, b) { return b.score - a.score; });
      res.innerHTML = hits.length ? hits.map(function (h) {
        var t = h.p.text, i = t.toLowerCase().indexOf(terms[0]), start = Math.max(0, i - 60);
        var snip = esc(t.substr(start, 180));
        terms.forEach(function (w) { if (w.length > 1) snip = snip.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); });
        return '<li><a href="' + h.p.url + '">' + esc(h.p.title) + '</a><p>…' + snip + '…</p></li>';
      }).join('') : '<li class="muted">' + esc(sf.getAttribute('data-empty')) + '</li>';
    }
    fetch(sf.getAttribute('data-index')).then(function (r) { return r.json(); }).then(function (d) {
      idxData = d; var q = new URLSearchParams(location.search).get('q'); if (q) { sf.q.value = q; run(q); }
    });
    sf.addEventListener('submit', function (e) { e.preventDefault(); if (idxData) run(sf.q.value); });
    sf.q.addEventListener('input', function () { if (idxData) run(sf.q.value); });
  }
})();
