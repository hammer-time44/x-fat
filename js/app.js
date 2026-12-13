'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (t, c) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    return e;
  };
  const stage = $('#stage'),
    cv = $('#cv'),
    ctx = cv.getContext('2d'),
    nodeLayer = $('#nodes');
  const panel = $('#panel'),
    list = $('#list'),
    nameIn = $('#nameIn'),
    delBtn = $('#del'),
    backup = $('#backup'),
    hint = $('#hint'),
    dock = $('#dock'),
    linksPane = $('#linksPane'),
    detailsPane = $('#detailsPane'),
    linksTab = $('#linksTab'),
    detailsTab = $('#detailsTab');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const KEY = 'fat-link-hub-v2';
  const TIPKEY = 'fat-hub-tip-v4';
  const SEQ = [0, 4, 2, 6, 3, 5, 1];
  const STAR =
    '<svg viewBox="0 0 12 12" fill="var(--pin-ink)"><path d="M6 .8l1.5 3.2 3.5.4-2.6 2.4.7 3.5L6 8.5 2.9 10.3l.7-3.5L1 4.4 4.5 4z"/></svg>';
  const rgba = (h, a) => {
    const n = parseInt(h.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };

  let ink = '#1c1c1e',
    COLS = ['#007aff', '#5856d6', '#af52de', '#ff2d55', '#ff9500', '#30b0c7', '#34c759'];
  function readTheme() {
    const rs = getComputedStyle(document.documentElement),
      g = (n) => rs.getPropertyValue(n).trim();
    if (/^#[0-9a-f]{6}$/i.test(g('--ink'))) ink = g('--ink');
    COLS = COLS.map((d, i) => (/^#[0-9a-f]{6}$/i.test(g('--c' + i)) ? g('--c' + i) : d));
    kick();
  }
  const colOf = (s) => COLS[(s.c || 0) % 7];

  /* helpers */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const slug = (n) =>
    String(n)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'subject';
  const siteHost = (s) => slug(s.name) + '.vercel.app';
  const siteUrl = (s) => 'https://' + siteHost(s);
  function vibrate(pattern) {
    try {
      if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch (_) {}
  }
  const fit = (e) => {
    const n = e.textContent.length;
    e.style.fontSize = (n <= 6 ? 15 : n <= 8 ? 13 : n <= 10 ? 11 : 9.5) + 'px';
  };
  function host(u) {
    try {
      return new URL(u).hostname.replace(/^www\./, '');
    } catch (e) {
      return u;
    }
  }
  const isUrl = (u) => /^https?:\/\//i.test(u);
  let tipVisible = true;
  try {
    tipVisible = localStorage.getItem(TIPKEY) !== '1';
  } catch (e) {}
  function kind(u) {
    const l = u.toLowerCase();
    if (/\.pdf($|[?#])/.test(l)) return 'PDF';
    if (/youtube\.com|youtu\.be|vimeo\.com|\.mp4($|[?#])/.test(l)) return 'VID';
    if (
      /docs\.google|drive\.google|notion\.|dropbox\.|onedrive|\.docx?($|[?#])|\.pptx?($|[?#])/.test(
        l,
      )
    )
      return 'DOC';
    if (/github\.com|gitlab\.com/.test(l)) return 'GIT';
    return 'WEB';
  }
  function daysTo(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return null;
    const [y, m, dd] = d.split('-').map(Number),
      t = new Date(y, m - 1, dd),
      n = new Date();
    return Math.round((t - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  }
  function openUrl(u) {
    const a = el('a');
    a.href = u;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* data */
  function norm(s, i) {
    s = s || {};
    return {
      id: String(s.id || uid()),
      name: String(s.name || 'subject').slice(0, 24),
      c: Number.isInteger(s.c) ? ((s.c % 7) + 7) % 7 : SEQ[i % 7],
      links: (Array.isArray(s.links) ? s.links : [])
        .filter((l) => l && isUrl(String(l.u)))
        .map((l) => ({ t: String(l.t || host(l.u)).slice(0, 60), u: String(l.u) })),
      note: String(s.note || '').slice(0, 400),
      exam: /^\d{4}-\d{2}-\d{2}$/.test(s.exam || '') ? s.exam : '',
      prog: Math.min(100, Math.max(0, Number(s.prog) || 0)),
      pin: !!s.pin,
      opened: Number(s.opened) || 0,
    };
  }
  const DEFAULTS = () =>
    ['db-fat', 'cn-fat', 'os-fat', 'daa-fat', 'ml-fat'].map((n, i) => norm({ id: n, name: n }, i));
  function dedupe(a) {
    const seen = new Set();
    a.forEach((s) => {
      if (seen.has(s.id)) s.id = uid();
      seen.add(s.id);
    });
    return a;
  }
  let data = load();
  function load() {
    try {
      const r = localStorage.getItem(KEY);
      if (r) {
        const j = JSON.parse(r),
          a = Array.isArray(j) ? j : j.subjects;
        if (Array.isArray(a) && a.length) return dedupe(a.map(norm));
      }
    } catch (e) {}
    return DEFAULTS();
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {}
  }

  let W = 0,
    H = 0,
    dpr = 1,
    vertical = false,
    layers = [],
    nodes = [],
    edges = [],
    pulses = [],
    hover = null,
    sel = null,
    last = 0;
  let q = '',
    qset = null,
    noClickUntil = 0,
    lastTap = { id: null, t: 0 },
    drag = null;
  let px = 0,
    py = 0,
    tx = 0,
    ty = 0,
    sheetSize = 'medium',
    panX = 0,
    panY = 0,
    targetPanX = 0,
    targetPanY = 0,
    appHistoryPushed = false;

  /* summary + stats */
  function nextExam() {
    let best = null;
    data.forEach((s) => {
      const d = daysTo(s.exam);
      if (d != null && d >= 0 && (!best || d < best.d)) best = { s, d };
    });
    return best;
  }
  function renderSummary() {
    const ne = nextExam();
    const lo = data.filter((s) => s.opened).sort((a, b) => b.opened - a.opened)[0];
    const avg = data.length ? Math.round(data.reduce((n, s) => n + s.prog, 0) / data.length) : 0;
    const cells = [
      ['Next exam', ne ? `${ne.s.name} · ${ne.d === 0 ? 'Today' : ne.d + 'd'}` : 'None set'],
      ['Last opened', lo ? lo.name : 'None yet'],
      ['Progress', avg + '%'],
    ];
    const box = $('#summary');
    box.replaceChildren();
    cells.forEach(([k, v], i) => {
      const subject = i === 0 ? ne?.s : i === 1 ? lo : null;
      const d = i < 2 ? el('button', 'summary-cell') : el('div'),
        s = el('small'),
        b = el('b');
      if (d.tagName === 'BUTTON') {
        d.type = 'button';
        d.disabled = !subject;
        d.setAttribute(
          'aria-label',
          subject ? `${k}: ${subject.name}. Open subject` : `${k}: ${v}`,
        );
        if (subject) d.addEventListener('click', () => openSub(subject.id));
      }
      s.textContent = k;
      b.textContent = v;
      d.append(s, b);
      box.append(d);
    });
  }
  function stats() {
    const l = data.reduce((n, s) => n + 1 + s.links.length, 0);
    $('#stat').textContent = qset
      ? `${qset.size} match${qset.size === 1 ? '' : 'es'}`
      : `${data.length} subject${data.length === 1 ? '' : 's'} · ${l} link${l === 1 ? '' : 's'}`;
    renderSummary();
  }
  let toastTimer = 0;
  function showToast(message, undo) {
    const toast = $('#toast');
    const undoButton = $('#toastUndo');
    $('#toastText').textContent = message;
    undoButton.hidden = !undo;
    undoButton.onclick = null;
    if (toastTimer) clearTimeout(toastTimer);
    if (undo) {
      undoButton.onclick = () => {
        clearTimeout(toastTimer);
        toast.hidden = true;
        undo();
      };
    }
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
      toastTimer = 0;
    }, 4500);
  }

  /* layout */
  function layout() {
    const r = stage.getBoundingClientRect();
    W = r.width;
    H = r.height;
    if (!W || !H) return;
    dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    vertical = W < 640;
    const dockSpace = vertical ? 96 : 98;
    const padA = vertical ? 46 : 84,
      padC = vertical ? 52 : 68;
    const A = vertical ? H - dockSpace : W,
      Cc = vertical ? W : H - dockSpace;
    const n = data.length,
      qq = Math.floor(n / 3),
      rem = n % 3;
    const counts = rem === 0 ? [qq, qq, qq] : rem === 1 ? [qq, qq + 1, qq] : [qq + 1, qq, qq + 1];
    let at = 0;
    const groups = counts.map((c) => {
      const g = data.slice(at, at + c);
      at += c;
      return g;
    });
    const spec = [
      { n: 4 },
      { s: groups[0], n: 3 },
      { s: groups[1], n: 3 },
      { s: groups[2], n: 3 },
      { n: 3 },
    ];
    layers = spec.map((L, k) => {
      const arr = [];
      if (L.s && L.s.length)
        L.s.forEach((s, j) => arr.push({ subj: s, c: (j + 0.5) / L.s.length, a: k / 4, k }));
      else
        for (let i = 0; i < L.n; i++)
          arr.push({ subj: null, c: L.n === 1 ? 0.5 : i / (L.n - 1), a: k / 4, k });
      return arr;
    });
    nodes = [];
    layers.forEach((l) =>
      l.forEach((nd) => {
        const pos = padA + nd.a * (A - 2 * padA),
          cr = padC + nd.c * (Cc - 2 * padC);
        nd.x = vertical ? cr : pos;
        nd.y = vertical ? pos : cr;
        nodes.push(nd);
      }),
    );
    edges = [];
    const add = (a, b) => {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const e = { a, b, len: Math.hypot(dx, dy) * 1.08 };
      if (vertical) {
        e.x1 = a.x;
        e.y1 = a.y + dy / 2;
        e.x2 = b.x;
        e.y2 = b.y - dy / 2;
      } else {
        e.x1 = a.x + dx / 2;
        e.y1 = a.y;
        e.x2 = b.x - dx / 2;
        e.y2 = b.y;
      }
      edges.push(e);
    };
    for (let k = 0; k < 4; k++) layers[k].forEach((a) => layers[k + 1].forEach((b) => add(a, b)));
    nodeLayer.classList.toggle('tight', vertical && Math.max(...counts) >= 3);
    pulses = [];
    renderNodes();
    kick();
  }

  /* nodes */
  function buildNode(n) {
    const s = n.subj,
      b = el('div', 'node' + (sel === s.id ? ' on' : '') + (qset && !qset.has(s.id) ? ' dim' : ''));
    b.dataset.id = s.id;
    b.dataset.color = String(s.c % 7);
    b.style.left = n.x + 'px';
    b.style.top = n.y + 'px';
    b.style.setProperty('--c', 'var(--c' + (s.c % 7) + ')');
    b.style.setProperty('--p', s.prog);
    const labelWidth = siteHost(s).length * 5.7 + 20;
    b.style.setProperty(
      '--lab-offset',
      `${Math.max(labelWidth / 2 + 8, Math.min(W - labelWidth / 2 - 8, n.x)) - n.x}px`,
    );
    const d = el('button', 'dot');
    d.type = 'button';
    d.setAttribute('aria-label', `${s.name}. Open subject. Double-tap to visit.`);
    d.textContent = s.name;
    fit(d);
    d.prepend(el('span', 'ring' + (s.prog > 0 ? ' on' : '')));
    b.append(d);
    const dd = daysTo(s.exam);
    if (dd != null && dd >= 0) {
      const bd = el('span', 'badge' + (dd <= 3 ? ' hot' : dd <= 7 ? ' warm' : ''));
      bd.textContent = dd === 0 ? 'Today' : dd + 'd';
      b.append(bd);
    }
    if (s.pin) {
      const p = el('span', 'pin');
      p.innerHTML = STAR;
      b.append(p);
    }
    const lab = el('a', 'lab');
    lab.href = siteUrl(s);
    lab.target = '_blank';
    lab.rel = 'noopener noreferrer';
    lab.setAttribute('aria-label', `Visit ${siteHost(s)}`);
    lab.textContent = siteHost(s);
    lab.addEventListener('click', () => {
      s.opened = Date.now();
      save();
      stats();
    });
    b.append(lab);

    b.addEventListener('pointerenter', () => {
      hover = s.id;
      kick();
    });
    b.addEventListener('pointerleave', () => {
      hover = null;
      kick();
    });
    b.addEventListener('focusin', () => {
      hover = s.id;
      kick();
    });
    b.addEventListener('focusout', (e) => {
      if (!b.contains(e.relatedTarget)) {
        hover = null;
        kick();
      }
    });
    d.addEventListener('contextmenu', (e) => e.preventDefault());
    d.addEventListener('click', () => {
      if (performance.now() < noClickUntil) return;
      const now = performance.now();
      if (lastTap.id === s.id && now - lastTap.t < 350) {
        lastTap = { id: null, t: 0 };
        visit(s);
        return;
      }
      lastTap = { id: s.id, t: now };
      openSub(s.id);
    });
    /* hold, then drag to swap places */
    d.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const st = {
        id: s.id,
        x0: e.clientX,
        y0: e.clientY,
        on: false,
        dx: 0,
        dy: 0,
        pid: e.pointerId,
      };
      st.timer = setTimeout(() => {
        st.on = true;
        b.classList.add('dragging');
        try {
          d.setPointerCapture(st.pid);
        } catch (_) {}
        vibrate(12);
      }, 380);
      drag = st;
    });
    d.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== s.id) return;
      const dx = e.clientX - drag.x0,
        dy = e.clientY - drag.y0;
      if (!drag.on) {
        if (Math.hypot(dx, dy) > 8) clearTimeout(drag.timer);
        return;
      }
      drag.dx = dx;
      drag.dy = dy;
      b.style.translate = `${dx}px ${dy}px`;
    });
    const endDrag = () => {
      if (!drag || drag.id !== s.id) return;
      clearTimeout(drag.timer);
      const was = drag;
      drag = null;
      if (!was.on) return;
      noClickUntil = performance.now() + 350;
      b.classList.remove('dragging');
      b.style.translate = '';
      const me = nodes.find((x) => x.subj && x.subj.id === s.id);
      let tgt = null,
        bd = 54;
      nodes.forEach((x) => {
        if (!x.subj || x === me) return;
        const d = Math.hypot(x.x - (me.x + was.dx), x.y - (me.y + was.dy));
        if (d < bd) {
          bd = d;
          tgt = x;
        }
      });
      if (tgt) {
        const i = data.indexOf(s),
          j = data.indexOf(tgt.subj);
        [data[i], data[j]] = [data[j], data[i]];
        save();
        layout();
        vibrate([10, 30, 10]);
      }
    };
    d.addEventListener('pointerup', endDrag);
    d.addEventListener('pointercancel', endDrag);
    return b;
  }
  function renderNodes() {
    nodeLayer.replaceChildren();
    nodes.forEach((n) => {
      if (n.subj) nodeLayer.append(buildNode(n));
    });
    stats();
  }
  function refreshNode(s) {
    const n = nodes.find((x) => x.subj && x.subj.id === s.id),
      old = nodeLayer.querySelector(`[data-id="${CSS.escape(s.id)}"]`);
    if (n && old) old.replaceWith(buildNode(n));
    stats();
    revealSelected();
    kick();
  }
  function visit(s) {
    s.opened = Date.now();
    save();
    stats();
    openUrl(siteUrl(s));
  }

  /* search */
  const matches = (s) =>
    [s.name, siteHost(s), s.note, ...s.links.flatMap((l) => [l.t, l.u])]
      .join(' ')
      .toLowerCase()
      .includes(q);
  function applySearch() {
    q = $('#q').value.trim().toLowerCase();
    qset = q ? new Set(data.filter(matches).map((s) => s.id)) : null;
    document
      .querySelectorAll('.node')
      .forEach((b) => b.classList.toggle('dim', !!qset && !qset.has(b.dataset.id)));
    stats();
    kick();
  }
  function toggleRow(row, btn, other, otherBtn) {
    const open = row.hidden;
    other.hidden = true;
    otherBtn.setAttribute('aria-expanded', 'false');
    row.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    $('#dockActions').hidden = open;
    $('#dock').classList.toggle('expanded', open);
    if (open) row.querySelector('input').focus();
  }
  function closeDockForm() {
    searchRow.hidden = true;
    addSub.hidden = true;
    searchBtn.setAttribute('aria-expanded', 'false');
    addBtn.setAttribute('aria-expanded', 'false');
    $('#dockActions').hidden = false;
    $('#dock').classList.remove('expanded');
  }
  const searchRow = $('#searchRow'),
    addSub = $('#addSub'),
    searchBtn = $('#searchBtn'),
    addBtn = $('#addBtn');
  searchBtn.addEventListener('click', () => {
    toggleRow(searchRow, searchBtn, addSub, addBtn);
    if (searchRow.hidden) {
      $('#q').value = '';
      applySearch();
    }
  });
  $('#qCancel').addEventListener('click', () => {
    $('#q').value = '';
    applySearch();
    closeDockForm();
  });
  $('#subCancel').addEventListener('click', () => {
    $('#subName').value = '';
    closeDockForm();
  });
  $('#q').addEventListener('input', applySearch);
  searchRow.addEventListener('submit', (e) => {
    e.preventDefault();
    if (qset && qset.size === 1) openSub([...qset][0]);
  });
  addBtn.addEventListener('click', () => toggleRow(addSub, addBtn, searchRow, searchBtn));
  addSub.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $('#subName').value.trim();
    if (!n) return;
    const s = norm({ id: uid(), name: n, c: SEQ[data.length % 7] }, data.length);
    data.push(s);
    vibrate(8);
    save();
    $('#subName').value = '';
    closeDockForm();
    layout();
    openSub(s.id);
  });

  addEventListener('keydown', (e) => {
    const typing = e.target.closest('input, textarea, [contenteditable="true"]');
    if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (searchRow.hidden) toggleRow(searchRow, searchBtn, addSub, addBtn);
      else $('#q').focus();
    }
    if (e.key === 'Escape' && (!searchRow.hidden || !addSub.hidden)) {
      e.preventDefault();
      if (!searchRow.hidden) {
        $('#q').value = '';
        applySearch();
      }
      $('#subName').value = '';
      closeDockForm();
    }
  });

  /* drawing */
  function focusSubj(e, act) {
    for (const s of [e.a.subj, e.b.subj]) {
      if (!s) continue;
      if (act ? s.id === act : qset && qset.has(s.id)) return s;
    }
    return null;
  }
  function bez(e, u) {
    const v = 1 - u,
      a = v * v * v,
      b = 3 * v * v * u,
      c = 3 * v * u * u,
      d = u * u * u;
    return [
      a * e.a.x + b * e.x1 + c * e.x2 + d * e.b.x,
      a * e.a.y + b * e.y1 + c * e.y2 + d * e.b.y,
    ];
  }
  function spawn() {
    const act = hover || sel;
    let pool = edges;
    const foc = edges.filter((e) => focusSubj(e, act));
    if (foc.length && Math.random() < 0.65) pool = foc;
    else if (!act && !qset) {
      const pins = edges.filter((e) => (e.a.subj && e.a.subj.pin) || (e.b.subj && e.b.subj.pin));
      if (pins.length && Math.random() < 0.4) pool = pins;
    }
    const e = pool[(Math.random() * pool.length) | 0];
    if (!e) return;
    const s = e.a.subj || e.b.subj;
    pulses.push({
      e,
      t: 0,
      v: 70 + Math.random() * 70,
      col: s ? colOf(s) : COLS[0],
      rev: Math.random() < 0.5,
    });
  }
  function draw(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    const dragging = drag && drag.on;
    if (fine && !reduce && !dragging) {
      px += (tx - px) * 0.06;
      py += (ty - py) * 0.06;
    }
    const ease = reduce ? 1 : 0.14;
    panX += (targetPanX - panX) * ease;
    panY += (targetPanY - panY) * ease;
    if (Math.abs(targetPanX - panX) < 0.2) panX = targetPanX;
    if (Math.abs(targetPanY - panY) < 0.2) panY = targetPanY;
    nodeLayer.style.transform = `translate(${(-px * 9 + panX).toFixed(2)}px,${(-py * 9 + panY).toFixed(2)}px)`;
    const ox = (fine && !reduce ? -px * 4 : 0) + panX,
      oy = (fine && !reduce ? -py * 4 : 0) + panY;
    ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    ctx.clearRect(-20, -20, W + 40, H + 40);
    const act = hover || sel;
    for (const e of edges) {
      const fs = focusSubj(e, act);
      ctx.beginPath();
      ctx.moveTo(e.a.x, e.a.y);
      ctx.bezierCurveTo(e.x1, e.y1, e.x2, e.y2, e.b.x, e.b.y);
      ctx.lineWidth = fs ? 1.8 : 1;
      ctx.strokeStyle = fs ? rgba(colOf(fs), 0.85) : rgba(ink, e.a.subj || e.b.subj ? 0.14 : 0.07);
      ctx.stroke();
    }
    if (!reduce) {
      const sheetOpen = !panel.hidden || !backup.hidden;
      const target = sheetOpen ? 4 : W < 640 ? 9 : 14;
      if (pulses.length > target) pulses.length = target;
      if (pulses.length < target && Math.random() < 0.2) spawn();
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.t += (p.v * dt) / p.e.len;
        if (p.t >= 1) {
          pulses.splice(i, 1);
          continue;
        }
        const dir = p.rev ? -1 : 1;
        for (let j = 5; j >= 1; j--) {
          const u = p.rev ? 1 - p.t : p.t,
            u0 = Math.min(1, Math.max(0, u - dir * (j - 1) * 0.02)),
            u1 = Math.min(1, Math.max(0, u - dir * j * 0.02));
          const [x0, y0] = bez(p.e, u0),
            [x1, y1] = bez(p.e, u1);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.strokeStyle = rgba(p.col, 0.5 * (1 - j / 6));
          ctx.stroke();
        }
        const [x, y] = bez(p.e, p.rev ? 1 - p.t : p.t);
        ctx.fillStyle = rgba(p.col, 0.22);
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, 6.283);
        ctx.fill();
        ctx.fillStyle = rgba(p.col, 0.95);
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, 6.283);
        ctx.fill();
      }
    }
    const ne = nextExam();
    for (const n of nodes) {
      if (n.subj) {
        const s = n.subj,
          on = s.id === act || (qset && qset.has(s.id));
        if (qset && !qset.has(s.id)) continue;
        const br = ne && ne.s === s && !reduce ? 0.5 + 0.5 * Math.sin(ts / 650) : 0;
        const R = (on ? 68 : s.pin ? 58 : 50) + br * 10,
          c = colOf(s);
        const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, R);
        g.addColorStop(0, rgba(c, (on ? 0.2 : s.pin ? 0.15 : 0.1) + br * 0.08));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(n.x, n.y, R, 0, 6.283);
        ctx.fill();
      } else {
        ctx.fillStyle = rgba(ink, 0.22);
        ctx.beginPath();
        ctx.arc(n.x, n.y, 2.6, 0, 6.283);
        ctx.fill();
      }
    }
    if (!reduce) requestAnimationFrame(draw);
  }
  function kick() {
    if (reduce) requestAnimationFrame(draw);
  }
  function revealSelected() {
    if (!sel || panel.hidden || sheetSize === 'large') {
      targetPanX = 0;
      targetPanY = 0;
      if (reduce) {
        panX = 0;
        panY = 0;
      }
      return;
    }
    const node = nodes.find((n) => n.subj && n.subj.id === sel);
    if (!node) return;
    const radius =
      Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--d')) / 2 ||
      30;
    const width = Math.max(radius * 2, siteHost(node.subj).length * 5.7 + 20);
    const minX = 50 - (node.x - width / 2);
    const minY = 50 - (node.y - radius);
    targetPanX = 0;
    targetPanY = 0;
    if (W >= 720) {
      const sheetLeft = W - 402;
      const maxX = sheetLeft - 62 - (node.x + width / 2);
      targetPanX = Math.max(minX, Math.min(0, maxX));
    } else {
      const sheetTop = H - sheetHeights().medium - 8;
      const labelExtent = 50;
      const maxY = sheetTop - 62 - (node.y + radius + labelExtent);
      targetPanY = Math.max(minY, Math.min(0, maxY));
    }
    if (reduce) {
      panX = targetPanX;
      panY = targetPanY;
    }
  }
  if (fine && !reduce) {
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    stage.addEventListener('pointerleave', () => {
      tx = 0;
      ty = 0;
    });
  }

  /* sheets */
  function sheetHeights() {
    const height = stage.clientHeight;
    return { medium: Math.min(height - 16, Math.max(340, height * 0.5)), large: height - 16 };
  }
  function setSheetSize(size) {
    sheetSize = size;
    panel.classList.toggle('large', size === 'large');
    const heights = sheetHeights();
    panel.style.height = `${size === 'large' ? heights.large : heights.medium}px`;
    panel.style.transform = '';
    panel.style.transition = '';
    revealSelected();
    kick();
  }
  function setSubjectTab(tab) {
    const showLinks = tab === 'links';
    linksTab.setAttribute('aria-selected', String(showLinks));
    detailsTab.setAttribute('aria-selected', String(!showLinks));
    linksPane.hidden = !showLinks;
    detailsPane.hidden = showLinks;
  }
  function sheetDrag(head, sheet, onClose) {
    let y0 = null,
      dy = 0,
      t0 = 0,
      moved = false,
      startSize = 'medium';
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('input,button,a,textarea,select')) return;
      y0 = e.clientY;
      dy = 0;
      moved = false;
      startSize = sheetSize;
      t0 = performance.now();
      try {
        head.setPointerCapture(e.pointerId);
      } catch (_) {}
    });
    head.addEventListener('pointermove', (e) => {
      if (y0 == null) return;
      dy = e.clientY - y0;
      if (Math.abs(dy) > 6) moved = true;
      sheet.style.transition = 'none';
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (y0 == null) return;
      const elapsed = Math.max(1, performance.now() - t0);
      const velocity = dy / elapsed;
      y0 = null;
      if (sheet !== panel) {
        if (dy > 90 || (velocity > 0.6 && dy > 30)) {
          sheet.style.transition = 'transform .25s ease-in';
          sheet.style.transform = 'translateY(110%)';
          setTimeout(() => {
            onClose();
            sheet.style.transition = '';
            sheet.style.transform = '';
          }, 230);
        } else {
          sheet.style.transition = 'transform .35s cubic-bezier(.2,.9,.25,1)';
          sheet.style.transform = '';
          setTimeout(() => (sheet.style.transition = ''), 360);
        }
        return;
      }
      if (moved) {
        sheet.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1)';
        if (dy > 0) {
          const close =
            (startSize === 'medium' && (velocity > 0.6 || dy > sheetHeights().medium * 0.28)) ||
            (startSize === 'large' && dy > sheetHeights().medium * 0.72);
          if (close) {
            sheet.style.transform = 'translateY(110%)';
            setTimeout(() => {
              onClose();
              sheet.style.transition = '';
              sheet.style.transform = '';
            }, 230);
          } else {
            setTimeout(() => setSheetSize(startSize === 'large' ? 'medium' : 'medium'), 0);
          }
        } else if (dy < -24 && (velocity < -0.6 || Math.abs(dy) > 56)) {
          setTimeout(() => setSheetSize('large'), 0);
        } else {
          setTimeout(() => setSheetSize(startSize), 0);
        }
        setTimeout(() => {
          moved = false;
        }, 0);
      } else {
        sheet.style.transition = 'transform .25s ease';
        sheet.style.transform = '';
      }
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    return () => moved;
  }
  const didDragSheet = sheetDrag($('#head'), panel, closeSub);
  $('#head .grab').addEventListener('click', () => {
    if (!didDragSheet()) setSheetSize(sheetSize === 'medium' ? 'large' : 'medium');
  });
  const mark = () =>
    document
      .querySelectorAll('.node')
      .forEach((b) => b.classList.toggle('on', b.dataset.id === sel));
  function syncHint() {
    hint.hidden = !tipVisible || !panel.hidden || !backup.hidden;
  }
  function dismissTip() {
    tipVisible = false;
    try {
      localStorage.setItem(TIPKEY, '1');
    } catch (e) {}
    syncHint();
  }
  $('#tipDismiss').addEventListener('click', dismissTip);
  function syncDock() {
    dock.classList.toggle('sheet-open', !panel.hidden || !backup.hidden);
    $('#bkBtn').setAttribute('aria-expanded', String(!backup.hidden));
    syncHint();
  }
  const cur = () => data.find((x) => x.id === sel);
  function openSub(id, fromHistory = false) {
    const wasOpen = !panel.hidden;
    dismissTip();
    backup.hidden = true;
    sel = id;
    const s = cur();
    if (s) {
      s.opened = Date.now();
      save();
    }
    setSubjectTab('links');
    $('#addLink').hidden = true;
    $('#addLinkToggle').hidden = false;
    renderPanel();
    setSheetSize('medium');
    syncDock();
    if (!fromHistory && /^[a-z0-9-]+$/i.test(id)) {
      const nextHash = `#s-${id}`;
      if (wasOpen) {
        history.replaceState(history.state, '', location.pathname + location.search + nextHash);
      } else if (location.hash !== nextHash) {
        appHistoryPushed = true;
        location.hash = nextHash;
      }
    } else if (!fromHistory && wasOpen && location.hash.startsWith('#s-')) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    mark();
    stats();
    kick();
  }
  function closeSub(fromHistory = false) {
    if (panel.hidden && !sel) return;
    const currentHash = `#s-${sel}`;
    const shouldGoBack = !fromHistory && appHistoryPushed;
    if (fromHistory) appHistoryPushed = false;
    sel = null;
    panel.hidden = true;
    panel.style.transform = '';
    targetPanX = 0;
    targetPanY = 0;
    syncDock();
    mark();
    kick();
    if (shouldGoBack) {
      appHistoryPushed = false;
      history.back();
    } else if (!fromHistory && location.hash === currentHash) {
      appHistoryPushed = false;
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }
  function syncFromHash() {
    const match = location.hash.match(/^#s-([a-z0-9-]+)$/i);
    if (match) {
      const subject = data.find((s) => s.id === match[1]);
      if (subject && sel !== subject.id) openSub(subject.id, true);
      if (subject) return;
    }
    if (!panel.hidden) closeSub(true);
    appHistoryPushed = false;
  }
  function closeBackup() {
    backup.hidden = true;
    syncDock();
  }
  sheetDrag($('#bhead'), backup, closeBackup);
  $('#close').addEventListener('click', closeSub);
  $('#bkClose').addEventListener('click', closeBackup);
  linksTab.addEventListener('click', () => setSubjectTab('links'));
  detailsTab.addEventListener('click', () => setSubjectTab('details'));
  addEventListener('popstate', syncFromHash);
  addEventListener('hashchange', syncFromHash);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!panel.hidden) closeSub();
      else if (!backup.hidden) closeBackup();
    }
  });

  function chevron() {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 8 14');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('class', 'chev');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M1.5 1.5L7 7l-5.5 5.5');
    s.append(p);
    return s;
  }
  const XICON =
    '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9"/></svg>';

  function linkRow(s, l, i) {
    const li = el('li'),
      del = el('div', 'del'),
      row = el('div', 'row');
    del.textContent = 'Delete';
    const a = el('a', 'lk');
    a.href = l.u;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const k = kind(l.u),
      ty = el('span', 'ty ty-' + k);
    ty.textContent = k;
    const tx = el('span', 'tx'),
      t = el('span', 't'),
      h = el('span', 'h');
    t.textContent = l.t;
    h.textContent = host(l.u);
    tx.append(t, h);
    a.append(ty, tx, chevron());
    const rm = el('button', 'rm');
    rm.type = 'button';
    rm.setAttribute('aria-label', 'Remove ' + l.t);
    rm.innerHTML = XICON;
    const remove = () => {
      const index = s.links.indexOf(l);
      if (index < 0) return;
      s.links.splice(index, 1);
      vibrate(8);
      save();
      renderPanel();
      stats();
      if (qset) applySearch();
      showToast('Link removed', () => {
        if (!data.includes(s)) return;
        s.links.splice(Math.min(index, s.links.length), 0, l);
        save();
        renderPanel();
        stats();
        if (qset) applySearch();
      });
    };
    rm.addEventListener('click', remove);
    row.append(a, rm);
    li.append(del, row);
    /* swipe left to delete */
    let x0 = null,
      y0 = null,
      dx = 0,
      lock = false,
      moved = false;
    row.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.rm')) return;
      x0 = e.clientX;
      y0 = e.clientY;
      dx = 0;
      lock = false;
      moved = false;
    });
    row.addEventListener('pointermove', (e) => {
      if (x0 == null) return;
      const mx = e.clientX - x0,
        my = e.clientY - y0;
      if (!lock) {
        if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) {
          x0 = null;
          return;
        }
        if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) {
          lock = true;
          try {
            row.setPointerCapture(e.pointerId);
          } catch (_) {}
        } else return;
      }
      dx = Math.min(0, mx);
      moved = true;
      row.style.transition = 'none';
      row.style.transform = `translateX(${dx}px)`;
      del.style.width = -dx + 'px';
    });
    const end = () => {
      if (x0 == null) return;
      x0 = null;
      if (moved) {
        if (dx < -90) {
          row.style.transition = 'transform .2s ease-in';
          row.style.transform = 'translateX(-110%)';
          del.style.width = '100%';
          setTimeout(remove, 190);
        } else {
          row.style.transition = 'transform .3s cubic-bezier(.2,.9,.25,1)';
          row.style.transform = '';
          del.style.width = '0';
        }
      }
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
    a.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        moved = false;
      } else {
        const sj = cur();
        if (sj) {
          sj.opened = Date.now();
          save();
          stats();
        }
      }
    });
    return li;
  }

  function renderPanel() {
    const s = cur();
    if (!s) {
      closeSub();
      return;
    }
    panel.hidden = false;
    panel.style.setProperty('--c', 'var(--c' + (s.c % 7) + ')');
    nameIn.value = s.name;
    $('#site').href = siteUrl(s);
    $('#siteText').textContent = siteHost(s);
    $('#exam').value = s.exam;
    $('#prog').value = s.prog;
    $('#progV').textContent = s.prog + '%';
    $('#pin').checked = s.pin;
    $('#note').value = s.note;
    const sw = $('#swatches');
    sw.replaceChildren();
    for (let i = 0; i < 7; i++) {
      const b = el('button');
      b.type = 'button';
      b.style.setProperty('--sw', 'var(--c' + i + ')');
      b.setAttribute('aria-label', 'Colour ' + (i + 1));
      b.setAttribute('aria-pressed', String(s.c % 7 === i));
      b.addEventListener('click', () => {
        s.c = i;
        save();
        panel.style.setProperty('--c', 'var(--c' + i + ')');
        sw.querySelectorAll('button').forEach((x, j) =>
          x.setAttribute('aria-pressed', String(j === i)),
        );
        refreshNode(s);
      });
      sw.append(b);
    }
    delBtn.textContent = 'Delete Subject';
    list.replaceChildren();
    $('#linkCount').textContent = String(s.links.length);
    if (!s.links.length) {
      const li = el('li', 'empty');
      li.textContent = 'No extra links yet. Add one below.';
      list.append(li);
    }
    s.links.forEach((l, i) => list.append(linkRow(s, l, i)));
  }
  $('#addLinkToggle').addEventListener('click', () => {
    $('#addLink').hidden = false;
    $('#addLinkToggle').hidden = true;
    $('#lUrl').focus();
  });
  $('#addLinkCancel').addEventListener('click', () => {
    $('#addLink').reset();
    $('#addLink').hidden = true;
    $('#addLinkToggle').hidden = false;
  });
  $('#site').addEventListener('click', () => {
    const s = cur();
    if (s) {
      s.opened = Date.now();
      save();
      stats();
    }
  });
  nameIn.addEventListener('input', () => {
    const s = cur();
    if (!s) return;
    s.name = nameIn.value.trim() || s.name;
    save();
    $('#site').href = siteUrl(s);
    $('#siteText').textContent = siteHost(s);
    refreshNode(s);
  });
  $('#exam').addEventListener('input', () => {
    const s = cur();
    if (!s) return;
    s.exam = $('#exam').value;
    save();
    refreshNode(s);
  });
  $('#prog').addEventListener('input', () => {
    const s = cur();
    if (!s) return;
    s.prog = +$('#prog').value;
    $('#progV').textContent = s.prog + '%';
    save();
    refreshNode(s);
  });
  $('#pin').addEventListener('change', () => {
    const s = cur();
    if (!s) return;
    s.pin = $('#pin').checked;
    vibrate(8);
    save();
    refreshNode(s);
  });
  $('#note').addEventListener('input', () => {
    const s = cur();
    if (!s) return;
    s.note = $('#note').value;
    save();
    if (qset) applySearch();
  });
  $('#addLink').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = cur();
    if (!s) return;
    let u = $('#lUrl').value.trim();
    const t = $('#lTitle').value.trim();
    if (!u) return;
    if (!isUrl(u)) u = 'https://' + u;
    try {
      new URL(u);
    } catch (err) {
      return;
    }
    s.links.push({ t: t || host(u), u });
    vibrate(8);
    save();
    $('#lUrl').value = '';
    $('#lTitle').value = '';
    $('#addLink').hidden = true;
    $('#addLinkToggle').hidden = false;
    renderPanel();
    stats();
    if (qset) applySearch();
    showToast('Link added');
  });
  delBtn.addEventListener('click', () => {
    const subject = cur();
    const index = data.indexOf(subject);
    if (!subject || index < 0) return;
    data.splice(index, 1);
    vibrate(8);
    save();
    closeSub();
    layout();
    showToast('Subject deleted', () => {
      data.splice(Math.min(index, data.length), 0, subject);
      save();
      layout();
    });
  });

  /* backup */
  const bk = $('#bk'),
    bkMsg = $('#bkMsg'),
    bkImport = $('#bkImport');
  const say = (t) => {
    bkMsg.textContent = t;
  };
  function openBackup() {
    closeSub();
    backup.hidden = false;
    syncDock();
    bk.value = JSON.stringify({ app: 'fat-link-hub', version: 3, subjects: data }, null, 1);
    say('');
  }
  $('#bkBtn').addEventListener('click', () => (backup.hidden ? openBackup() : closeBackup()));
  $('#bkCopy').addEventListener('click', () => {
    bk.value = JSON.stringify({ app: 'fat-link-hub', version: 3, subjects: data }, null, 1);
    const fallback = () => {
      bk.focus();
      bk.select();
      say('Select the text and copy it.');
    };
    try {
      navigator.clipboard
        .writeText(bk.value)
        .then(() => say('Copied.'))
        .catch(fallback);
    } catch (e) {
      fallback();
    }
  });
  bkImport.addEventListener('click', () => {
    let arr;
    try {
      const j = JSON.parse(bk.value);
      arr = Array.isArray(j) ? j : j.subjects;
      if (!Array.isArray(arr) || !arr.length) throw 0;
    } catch (e) {
      say('That text is not valid backup text.');
      return;
    }
    if (!bkImport.classList.contains('arm')) {
      bkImport.classList.add('arm');
      bkImport.textContent = 'Tap again to replace everything';
      setTimeout(() => {
        bkImport.classList.remove('arm');
        bkImport.textContent = 'Replace With Pasted Text';
      }, 3500);
      return;
    }
    bkImport.classList.remove('arm');
    bkImport.textContent = 'Replace With Pasted Text';
    data = dedupe(arr.map(norm));
    save();
    sel = null;
    panel.hidden = true;
    layout();
    say(`Restored ${data.length} subject${data.length === 1 ? '' : 's'}.`);
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  new MutationObserver(readTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  new ResizeObserver(() => {
    layout();
    if (!panel.hidden) setSheetSize(sheetSize);
  }).observe(stage);
  readTheme();
  layout();
  syncHint();
  syncFromHash();
  requestAnimationFrame(draw);
})();
