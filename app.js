/* ═══════════════════════════════════════════════════════════
   XERSSZZ TCP — Control Deck logic (gerçek TCP köprüsü)
   ═══════════════════════════════════════════════════════════ */

(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ── Gerçek TCP API köprüsü ────────────────────────────
     Yayınlanan kopyada bu adres panelin arkasındaki Python
     köprüsüne yönlenir; yerelde 8080 portu kullanılır. */
  const RAW_API = '__PORT_8080__';
  const API = RAW_API.indexOf('__PORT_') === 0 ? 'http://127.0.0.1:8080' : RAW_API;

  async function api(path, body) {
    let res;
    try {
      res = await fetch(API + path, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (netErr) {
      throw new Error('TCP köprüsüne ulaşılamadı (sunucu kapalı olabilir)');
    }
    let data = {};
    try { data = await res.json(); } catch (parseErr) { data = {}; }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || 'Sunucu hatası (' + res.status + ')');
    }
    return data;
  }

  const FALLBACK_EMOTES = [
    { name: 'ak', id: '909000063' },
    { name: 'scar', id: '909000068' },
    { name: 'mp40', id: '909000075' },
    { name: 'chromasonicshot', id: '909040010' },
    { name: 'dracossoul', id: '909000081' },
    { name: 'm10_red', id: '909039011' },
    { name: 'bornoflight', id: '909000085' },
    { name: 'bloodwraith', id: '909000090' },
    { name: 'chosenvictor', id: '909000098' },
    { name: 'weaponmagician', id: '909000101' },
    { name: 'drachentear', id: '909000105' },
    { name: 'groza', id: '909000110' },
    { name: 'fireborn', id: '909000115' },
    { name: 'cindersummon', id: '909000120' },
    { name: 'cyclone', id: '909000130' },
    { name: 'p90surfer', id: '909000135' },
    { name: 'm60', id: '909000140' },
    { name: 'howlersrage', id: '909000145' },
    { name: 'realtiger', id: '909000150' },
    { name: '100', id: '909042007' }
  ];

  const state = {
    loggedIn: false,
    uid: '8600183454',
    region: 'EU',
    view: 'dashboard',
    teamSize: 5,
    players: [
      { id: '', name: '' },
      { id: '', name: '' },
      { id: '', name: '' },
      { id: '', name: '' },
      { id: '', name: '' }
    ],
    toggles: { friend: true, invite: true, emote: true, welcome: false, auto: false, silent: true, loop: false, notify: true },
    emote: { name: 'ak', id: '909000063' },
    emotes: FALLBACK_EMOTES,
    emotePage: 1,
    emoteQuery: '',
    running: false,
    live: false,
    session: null,
    tasks: [],
    sentToday: 0,
    activeTasks: 0,
    uptime: 872
  };

  const PAGE_SIZE = 48;
  const pad = (n) => String(n).padStart(2, '0');
  const nowTime = () => {
    const d = new Date();
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const initial = (s) => (s ? s.replace(/[^a-z0-9]/gi, '').charAt(0) || 'E' : 'E');

  /* ── Toasts ─────────────────────────────────────────── */

  const toastIcons = { ok: '#i-check', err: '#i-alert', info: '#i-info' };

  function toast(message, kind = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `<svg aria-hidden="true"><use href="${toastIcons[kind] || toastIcons.info}"/></svg><span></span>`;
    el.querySelector('span').textContent = message;
    $('#toasts').appendChild(el);
    setTimeout(() => {
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 320);
    }, 3600);
  }

  /* ── Login ──────────────────────────────────────────── */

  const loginForm = $('#login-form');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const uid = $('#login-uid').value.trim();
    const token = $('#login-token').value.trim();
    const region = $('#login-region').value;
    const err = $('#login-error');
    const btn = $('#btn-login');

    if (!/^\d{6,}$/.test(uid)) {
      err.textContent = 'UID en az 6 haneli bir sayı olmalı.';
      $('#login-uid').focus();
      return;
    }
    if (token.length < 3) {
      err.textContent = 'Bot hesabının şifresi gerekli.';
      $('#login-token').focus();
      return;
    }

    err.textContent = '';
    btn.disabled = true;
    const label = btn.innerHTML;
    btn.textContent = 'TCP bağlantısı kuruluyor…';
    try {
      const data = await api('/api/login', { uid, password: token, region });
      enterPanel(data.session.bot_uid || uid, data.session.region || region, { live: true, session: data.session, socket: data.socket });
    } catch (ex) {
      err.textContent = 'Gerçek bağlantı kurulamadı · ' + ex.message;
      toast('TCP bağlantısı kurulamadı', 'err');
    } finally {
      btn.disabled = false;
      btn.innerHTML = label;
    }
  });


  function enterPanel(uid, region, opts = {}) {
    state.loggedIn = true;
    state.uid = uid;
    state.region = region;
    state.live = true;
    state.session = opts.session || null;

    const pill = $('#mode-pill');
    const text = $('#mode-text');
    if (pill && text) {
      pill.classList.remove('pill--demo');
      pill.classList.add('pill--live');
      pill.querySelector('use').setAttribute('href', '#i-bolt');
      text.textContent = 'TCP canlı';
    }

    $('#user-uid').textContent = `UID ${uid}`;
    $('#stat-account').textContent = uid;
    $('#set-uid').value = uid;
    $('#set-admin').value = uid;
    $('#set-region').value = region;
    $('#side-region').textContent = `${region} · TCP`;
    $('#op-region').textContent = region;
    const sr = $('#stat-region'); if (sr) sr.textContent = region;

    $('#screen-login').hidden = true;
    $('#app').hidden = false;
    document.body.classList.add('is-app');
    window.scrollTo(0, 0);

    const welcomeSw = document.querySelector('[data-toggle="welcome"]');
    if (welcomeSw) {
      welcomeSw.disabled = true;
      welcomeSw.setAttribute('aria-disabled', 'true');
      welcomeSw.title = 'Karşılama mesajı canlı modda kullanılmıyor';
    }

    bootDashboard();
    renderSlots();
    renderEmotes();
    toast(`TCP bağlantısı kuruldu · ${uid}${opts.socket ? ' · ' + opts.socket : ''}`, 'ok');
    pushLive({ tag: 'ok', text: `TCP soketi açıldı · <b>${opts.socket || 'sunucu'}</b>` });
    document.body.classList.add('is-live');
  }

  $('#btn-logout').addEventListener('click', () => {
    if (state.live) {
      api('/api/logout', {}).catch(() => {});
      state.live = false;
      state.session = null;
      document.body.classList.remove('is-live');
    }
    state.loggedIn = false;
    $('#app').hidden = true;
    $('#screen-login').hidden = false;
    document.body.classList.remove('is-app');
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  });

  /* ── Navigation ─────────────────────────────────────── */

  function setView(name) {
    state.view = name;
    $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${name}`));
    $$('.nav__item').forEach((b) => {
      const on = b.dataset.view === name;
      b.classList.toggle('is-active', on);
      if (on) {
        $('#topbar-title').textContent = b.dataset.title;
        document.title = `XERSSZZ TCP — ${b.dataset.title}`;
      }
    });
    closeSidebar();
    if (name === 'emotes') renderEmotes();
    if (name === 'tasks') renderTasks();
  }

  $$('.nav__item').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $$('[data-goto]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.goto)));

  const sidebar = $('#sidebar');
  const scrim = $('#scrim');
  const burger = $('#btn-burger');

  function openSidebar() {
    sidebar.classList.add('is-open');
    scrim.hidden = false;
    burger.setAttribute('aria-expanded', 'true');
  }
  function closeSidebar() {
    sidebar.classList.remove('is-open');
    scrim.hidden = true;
    burger.setAttribute('aria-expanded', 'false');
  }
  burger.addEventListener('click', () => (sidebar.classList.contains('is-open') ? closeSidebar() : openSidebar()));
  scrim.addEventListener('click', closeSidebar);

  /* ── Dashboard live feed + counters ──────────────────── */

  const liveLog = $('#live-log');
  const feedTemplates = [
    { tag: 'ok', text: 'Soket yenilendi · <b>ME-2</b> sunucusu' },
    { tag: 'info', text: 'Kalp atışı alındı · <b>{ping} ms</b>' },
    { tag: 'ok', text: 'Takım daveti iletildi · <b>UID {uid}</b>' },
    { tag: 'info', text: 'Emote paketi gönderildi · <b>{emote}</b>' },
    { tag: 'warn', text: 'Oyuncu yanıt vermedi · tekrar denenecek' },
    { tag: 'ok', text: 'Arkadaşlık isteği kabul edildi · <b>UID {uid}</b>' },
    { tag: 'info', text: 'Kadro durumu eşitlendi · <b>{n}/5</b>' },
    { tag: 'ok', text: 'Paket akışı stabil · <b>1.2k/s</b>' }
  ];
  const tagLabel = { ok: 'OK  ', info: 'INFO', warn: 'WARN', err: 'ERR ' };

  function pushLive(line) {
    const row = document.createElement('div');
    row.className = 'logline';
    row.innerHTML = `<span class="t">${nowTime()}</span><span class="tag tag--${line.tag}">${tagLabel[line.tag]}</span><span class="msg"></span>`;
    row.querySelector('.msg').innerHTML = line.text;
    liveLog.appendChild(row);
    while (liveLog.children.length > 40) liveLog.removeChild(liveLog.firstElementChild);
    liveLog.scrollTop = liveLog.scrollHeight;
  }

  function randomId() {
    return String(Math.floor(100000000 + Math.random() * 899999999));
  }

  function randomLine() {
    const t = feedTemplates[Math.floor(Math.random() * feedTemplates.length)];
    const text = t.text
      .replace('{ping}', 28 + Math.floor(Math.random() * 40))
      .replace('{uid}', randomId())
      .replace('{emote}', state.emote.name)
      .replace('{n}', 2 + Math.floor(Math.random() * 4));
    return { tag: t.tag, text };
  }

  let feedTimer = null;

  function bootDashboard() {
    const bootLines = state.live
      ? ['TCP soketi açıldı · <b>' + state.region + '</b>', 'Kimlik doğrulandı · <b>UID ' + state.uid + '</b>', 'Takım servisi hazır · <b>squad/v2</b>', 'Panel oturumu başlatıldı']
      : [`Soket açılıyor · <b>${state.region}</b> bölgesi`, 'Kimlik doğrulandı · <b>UID ' + state.uid + '</b>', 'Takım servisi hazır · <b>squad/v2</b>', 'Panel oturumu başlatıldı'];
    bootLines.forEach((text, i) => {
      setTimeout(() => pushLive({ tag: i === 1 ? 'ok' : 'info', text }), 300 + i * 420);
    });

    clearInterval(feedTimer);
    feedTimer = setInterval(() => {
      if (state.view === 'dashboard' && state.loggedIn && !state.live) pushLive(randomLine());
    }, 4200);

    animateCount($('#stat-sent'), state.sentToday || 0);
    animateCount($('#stat-active'), 0);
    startUptime();
    livePing();
  }

  function animateCount(el, target) {
    if (!el) return;
    if (reduceMotion) { el.textContent = String(target); return; }
    const start = 0;
    const dur = 900;
    const t0 = performance.now();
    function tick(t) {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(start + (target - start) * eased));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function startUptime() {
    clearInterval(startUptime._t);
    startUptime._t = setInterval(() => {
      state.uptime += 1;
      const h = Math.floor(state.uptime / 3600);
      const m = Math.floor((state.uptime % 3600) / 60);
      const s = state.uptime % 60;
      $('#uptime').textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
    }, 1000);
  }

  function livePing() {
    clearInterval(livePing._t);
    livePing._t = setInterval(() => {
      if (!state.loggedIn) return;
      const ping = 28 + Math.floor(Math.random() * 36);
      const el = $('#stat-ping');
      if (el) el.textContent = String(ping);
      const side = $('#side-ping');
      if (side) side.textContent = `${ping} ms`;
      const bar = $('#side-ping-bar');
      if (bar) bar.style.width = `${Math.min(100, ping + 12)}%`;
    }, 3200);
  }

  $('#btn-refresh').addEventListener('click', () => {
    pushLive({ tag: 'info', text: 'Bağlantı yenilendi · <b>panel</b>' });
    livePing();
    toast('Panel yenilendi', 'ok');
  });

  /* ── Team builder ───────────────────────────────────── */

  const slotsEl = $('#slots');

  function visiblePlayers() {
    return state.players.slice(0, state.teamSize);
  }

  function renderSlots() {
    const players = visiblePlayers();
    slotsEl.innerHTML = '';
    players.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'slot' + (i === 0 ? ' is-leader' : '') + (p.id ? ' is-filled' : '');
      row.style.animationDelay = `${i * 40}ms`;
      row.innerHTML = `
        <span class="slot__n">${i === 0 ? '★' : pad(i + 1)}</span>
        <input class="input" inputmode="numeric" placeholder="Oyuncu ID" aria-label="${i + 1}. oyuncu ID" value="${p.id}" data-slot-id="${i}" />
        <input class="input input--name" placeholder="İsim (opsiyonel)" aria-label="${i + 1}. oyuncu ismi" value="${p.name}" data-slot-name="${i}" />
        <button class="slot__del" data-slot-del="${i}" aria-label="${i + 1}. oyuncuyu kaldır" ${state.teamSize <= 2 ? 'disabled' : ''}>
          <svg aria-hidden="true"><use href="#i-trash"/></svg>
        </button>`;
      slotsEl.appendChild(row);
    });

    $$('[data-slot-id]', slotsEl).forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.dataset.slotId);
        inp.value = inp.value.replace(/\D/g, '').slice(0, 12);
        state.players[i].id = inp.value;
        inp.parentElement.classList.toggle('is-filled', inp.value.length > 0);
      });
    });
    $$('[data-slot-name]', slotsEl).forEach((inp) => {
      inp.addEventListener('input', () => {
        state.players[Number(inp.dataset.slotName)].name = inp.value.slice(0, 20);
      });
    });
    $$('[data-slot-del]', slotsEl).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.teamSize <= 2) return;
        const i = Number(btn.dataset.slotDel);
        state.players.splice(i, 1);
        state.players.push({ id: '', name: '' });
        state.teamSize -= 1;
        $$('#team-size button').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.size) === state.teamSize));
        renderSlots();
      });
    });
  }

  $$('#team-size button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = Number(btn.dataset.size);
      state.teamSize = size;
      $$('#team-size button').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.size) === size));
      renderSlots();
    });
  });

  $$('.switch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const on = sw.getAttribute('aria-checked') === 'true';
      sw.setAttribute('aria-checked', String(!on));
      state.toggles[sw.dataset.toggle] = !on;
    });
  });

  const delayInput = $('#delay');
  function paintDelay() {
    const p = ((delayInput.value - 0.2) / (5 - 0.2)) * 100;
    delayInput.style.setProperty('--p', `${p}%`);
    $('#delay-val').textContent = `${Number(delayInput.value).toFixed(1)}s`;
  }
  delayInput.addEventListener('input', paintDelay);
  paintDelay();

  /* ── Emote data + rendering ─────────────────────────── */

  function emoteTile(name) {
    const palette = [
      'linear-gradient(140deg,#f4f7fa,#c6d0db 55%,#8b95a1)',
      'linear-gradient(140deg,#e2e9f0,#a9b3bf 55%,#f0f4f9)',
      'linear-gradient(140deg,#e8eef5,#94a0ac 60%,#c8d3de)',
      'linear-gradient(140deg,#d6dee7,#7f8892 65%,#e6edf4)'
    ];
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 997;
    return palette[h % palette.length];
  }

  function applyEmote(emote) {
    state.emote = emote;
    $('#emote-name').textContent = emote.name;
    $('#emote-id').textContent = emote.id;
    const tile = $('#emote-tile');
    tile.textContent = initial(emote.name);
    const quick = $('#quick-emote');
    if (quick) quick.textContent = emote.name;
    tile.style.background = emoteTile(emote.name);
    $$('.ecard').forEach((c) => c.classList.toggle('is-selected', c.dataset.emote === emote.name));
  }

  function filteredEmotes() {
    const q = state.emoteQuery.trim().toLowerCase();
    if (!q) return state.emotes;
    return state.emotes.filter((e) => e.name.toLowerCase().includes(q) || e.id.includes(q));
  }

  function renderEmotes(reset = true) {
    const grid = $('#emote-grid');
    if (!grid) return;
    if (reset) {
      state.emotePage = 1;
      grid.innerHTML = '';
    }
    const list = filteredEmotes();
    $('#emote-count').textContent = `${list.length} emote`;
    const show = list.slice((state.emotePage - 1) * PAGE_SIZE, state.emotePage * PAGE_SIZE);

    show.forEach((e) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ecard' + (e.name === state.emote.name ? ' is-selected' : '');
      card.dataset.emote = e.name;
      card.innerHTML = `
        <span class="ecard__tile" style="background:${emoteTile(e.name)}">${initial(e.name)}</span>
        <span>
          <span class="ecard__name">${e.name}</span><br />
          <span class="ecard__id">${e.id}</span>
        </span>
        <span class="ecard__send">Gönder <svg aria-hidden="true"><use href="#i-send"/></svg></span>`;
      card.addEventListener('click', () => {
        applyEmote(e);
        toast(`${e.name} seçildi · takım kurarken kullanılacak`, 'ok');
      });
      grid.appendChild(card);
    });

    $('#btn-more-emotes').style.display = list.length > state.emotePage * PAGE_SIZE ? '' : 'none';
    if (!list.length) {
      grid.innerHTML = '<div class="empty"><h3>Sonuç yok</h3><p>Farklı bir isim ya da ID dene.</p></div>';
    }
  }

  $('#emote-search').addEventListener('input', (e) => {
    state.emoteQuery = e.target.value;
    renderEmotes(true);
  });

  $('#btn-more-emotes').addEventListener('click', () => {
    state.emotePage += 1;
    renderEmotes(false);
  });

  $('#btn-send-selected').addEventListener('click', async () => {
    if (state.running) return;
    if (state.live) {
      const target = visiblePlayers().find((p) => /^\d{5,}$/.test(p.id));
      if (!target) { toast('Önce takım sekmesinde bir oyuncu ID gir', 'err'); return; }
      state.running = true;
      try {
        const { job } = await api('/api/emote', { uid: target.id, emote_id: state.emote.id });
        let done = null;
        for (let i = 0; i < 40; i++) {
          const res = await api(`/api/job/${job}`);
          done = res.job;
          if (done.status !== 'running') break;
          await wait(500);
        }
        if (done && done.status === 'error') throw new Error(done.error || 'Emote gönderilemedi');
        toast(`Emote gönderildi · ${state.emote.name} · UID ${target.id}`, 'ok');
        pushLive({ tag: 'info', text: `Emote paketi gönderildi · <b>${state.emote.name}</b>` });
        state.sentToday += 1;
        const sentEl = $('#stat-sent');
        if (sentEl) sentEl.textContent = String(state.sentToday);
      } catch (ex) {
        toast(ex.message, 'err');
      } finally {
        state.running = false;
      }
      return;
    }
    toast(`Emote gönderildi · ${state.emote.name}`, 'ok');
    pushLive({ tag: 'info', text: `Emote paketi gönderildi · <b>${state.emote.name}</b>` });
    state.sentToday += 1;
  });

  /* ── Emote modal ────────────────────────────────────── */

  const modal = $('#emote-modal');

  function renderModalList() {
    const q = $('#modal-search').value.trim().toLowerCase();
    const list = state.emotes.filter((e) => !q || e.name.toLowerCase().includes(q) || e.id.includes(q)).slice(0, 120);
    const grid = $('#modal-grid');
    grid.innerHTML = '';
    list.forEach((e) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emoji-btn';
      b.innerHTML = `<span class="emote-tile" style="background:${emoteTile(e.name)}">${initial(e.name)}</span><span>${e.name}</span>`;
      b.addEventListener('click', () => {
        applyEmote(e);
        closeModal();
        toast(`${e.name} seçildi`, 'ok');
      });
      grid.appendChild(b);
    });
    if (!list.length) grid.innerHTML = '<div class="empty"><p>Sonuç yok.</p></div>';
  }

  function openModal() {
    modal.hidden = false;
    renderModalList();
    $('#modal-search').focus();
  }
  function closeModal() {
    modal.hidden = true;
  }

  $('#emote-select').addEventListener('click', openModal);
  $('#btn-close-modal').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });
  $('#modal-search').addEventListener('input', renderModalList);

  /* ── Team creation simulation ───────────────────────── */

  const ringProg = $('#ring-prog');
  const RING_LEN = 263.9;

  function setProgress(pct) {
    const off = RING_LEN - (RING_LEN * pct) / 100;
    ringProg.style.strokeDashoffset = String(off);
    $('#ring-val').textContent = `${Math.round(pct)}%`;
  }

  function addLine(kind, text, meta) {
    const el = document.createElement('div');
    el.className = `tline is-${kind}`;
    el.innerHTML = `
      <svg class="tline__icon" aria-hidden="true"><use href="#${kind === 'ok' ? 'i-check' : kind === 'run' ? 'i-loader' : kind === 'warn' ? 'i-alert' : 'i-clock'}"/></svg>
      <span class="tline__text">${text}</span>
      <span class="tline__time">${meta || nowTime().slice(3)}</span>`;
    $('#proc-log').appendChild(el);
    $('#proc-log').scrollTop = $('#proc-log').scrollHeight;
    return el;
  }

  function clearConsole() {
    $('#proc-log').innerHTML = '';
    $('#proc-result').innerHTML = '';
    setProgress(0);
    $('#proc-state').textContent = 'Hazır';
    $('#proc-title').textContent = 'Sistem hazır';
    $('#proc-sub').textContent = 'Kadroyu doldurup takımı kur.';
  }

  function makeCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return `XRS-${s}`;
  }

  async function createTeam(source) {
    if (state.running) return;

    const filled = visiblePlayers().filter((p) => /^\d{5,}$/.test(p.id));
    if (filled.length < 2) {
      toast('En az 2 geçerli oyuncu ID gir', 'err');
      if (source !== 'quick') {
        addLine('warn', 'Eksik kadro · en az 2 geçerli ID gerekli');
        setView('team');
      }
      return;
    }

    createTeamLive(filled, source);
  }

  /* ── Gerçek TCP takım kurma ─────────────────────────── */

  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  function closeConsoleUi() {
    state.running = false;
    state.activeTasks = 0;
    const activeEl = $('#stat-active');
    if (activeEl) activeEl.textContent = '0';
    $('#btn-create-team').disabled = false;
    $('#btn-quick-create').disabled = false;
  }

  async function createTeamLive(filled, source) {
    if (state.running) return;
    state.running = true;
    state.activeTasks = 1;
    const activeEl = $('#stat-active');
    if (activeEl) activeEl.textContent = '1';
    $('#btn-create-team').disabled = true;
    $('#btn-quick-create').disabled = true;

    $('#proc-state').textContent = 'Çalışıyor';
    $('#proc-title').textContent = 'Paketler gönderiliyor';
    $('#proc-sub').textContent = `${filled.length} oyuncu · ${state.region} · gerçek TCP`;
    $('#proc-log').innerHTML = '';
    $('#proc-result').innerHTML = '';
    setProgress(6);
    addLine('ok', `TCP oturumu hazır · <b>UID ${state.uid}</b>`);

    let pct = 8;
    const timer = setInterval(() => {
      pct = Math.min(92, pct + 5);
      setProgress(pct);
    }, 800);

    try {
      const { job } = await api('/api/team', {
        uids: filled.map((p) => p.id),
        emote_id: state.emote.id,
        friend: state.toggles.friend,
        invite: state.toggles.invite,
        emote: state.toggles.emote,
        wait: Number(delayInput.value) || 0.8,
        size: state.teamSize
      });

      let seen = 0;
      let data = null;
      for (let i = 0; i < 500; i++) {
        const res = await api(`/api/job/${job}`);
        data = res.job;
        const lines = data.lines || [];
        for (let k = seen; k < lines.length; k++) {
          const l = lines[k];
          addLine(l.kind === 'err' ? 'warn' : l.kind, esc(l.text), `${l.t.toFixed(2)}s`);
        }
        seen = lines.length;
        if (data.status !== 'running') break;
        await wait(600);
      }
      clearInterval(timer);
      setProgress(100);

      if (data && data.status === 'error') {
        $('#proc-state').textContent = 'Hata';
        $('#proc-title').textContent = 'İşlem başarısız';
        $('#proc-sub').textContent = data.error || 'Sunucu hatası';
        toast('İşlem başarısız · ' + (data.error || 'hata'), 'err');
        closeConsoleUi();
        return;
      }

      const r = (data && data.result) || {};
      const sent = (r.invites || 0) + (r.friends || 0) + (r.emotes || 0);
      state.sentToday += sent;
      const sentEl = $('#stat-sent');
      if (sentEl) sentEl.textContent = String(state.sentToday);

      $('#proc-state').textContent = 'Tamamlandı';
      $('#proc-title').textContent = 'Paketler gönderildi';
      $('#proc-sub').textContent = `${sent} paket · ${r.duration || 0}s`;

      const result = document.createElement('div');
      result.className = 'result';
      result.innerHTML = `
        <div class="result__head"><svg aria-hidden="true"><use href="#i-check"/></svg> TCP işlemi tamamlandı</div>
        <div class="code-row">
          <div>
            <div class="code-row__label">Gönderilen paket</div>
            <div class="code-row__val">${r.packets_out || 0} paket</div>
          </div>
          <button class="btn btn--sm" id="btn-copy-code">
            <svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg> Özeti kopyala
          </button>
        </div>
        <div class="mini-stats">
          <div class="mini"><div class="mini__k">Oyuncu</div><div class="mini__v">${r.players || 0}</div></div>
          <div class="mini"><div class="mini__k">Davet</div><div class="mini__v">${r.invites || 0}</div></div>
          <div class="mini"><div class="mini__k">Arkadaşlık</div><div class="mini__v">${r.friends || 0}</div></div>
        </div>`;
      $('#proc-result').appendChild(result);
      const summary = `XERSSZZ TCP · ${r.players || 0} oyuncu · davet ${r.invites || 0} · arkadaşlık ${r.friends || 0} · emote ${r.emotes || 0} · paket ${r.packets_out || 0} · ${r.duration || 0}s`;
      result.querySelector('#btn-copy-code').addEventListener('click', () => copyText(summary));

      state.tasks.unshift({
        code: `TCP-${nowTime().slice(0, 5)}`,
        count: r.players || filled.length,
        players: filled.map((p) => p.name || p.id),
        emote: state.toggles.emote ? state.emote.name : '—',
        requests: sent,
        status: (r.failed || 0) > 0 ? 'wait' : 'ok',
        time: nowTime().slice(0, 5)
      });
      renderTasks();

      toast(`Paketler gönderildi · ${sent} işlem`, (r.failed || 0) > 0 ? 'info' : 'ok');
      pushLive({ tag: 'ok', text: `Takım kuruldu · <b>${r.invites || 0} davet</b> · ${r.packets_out || 0} paket` });
    } catch (ex) {
      clearInterval(timer);
      $('#proc-state').textContent = 'Hata';
      $('#proc-title').textContent = 'İşlem durdu';
      $('#proc-sub').textContent = ex.message;
      addLine('warn', esc(ex.message));
      toast(ex.message, 'err');
    } finally {
      closeConsoleUi();
    }
  }

  $('#btn-create-team').addEventListener('click', () => createTeam('form'));

  $('#btn-quick-create').addEventListener('click', () => {
    const ids = $$('[data-quick]').map((i) => i.value.trim()).filter(Boolean);
    $$('[data-quick]').forEach((inp, i) => {
      state.players[i].id = ids[i] || '';
      state.players[i].name = '';
    });
    state.teamSize = 5;
    setView('team');
    renderSlots();
    setTimeout(() => createTeam('quick'), 260);
  });

  $('#btn-clear-team').addEventListener('click', () => {
    state.players = [
      { id: '', name: '' }, { id: '', name: '' }, { id: '', name: '' },
      { id: '', name: '' }, { id: '', name: '' }
    ];
    state.teamSize = 5;
    $$('#team-size button').forEach((b) => b.classList.toggle('is-active', b.dataset.size === '5'));
    renderSlots();
    clearConsole();
    toast('Kadro temizlendi', 'info');
  });

  function copyText(text) {
    const done = () => toast('Takım kodu kopyalandı', 'ok');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch (e) {
      toast(text, 'info');
    }
  }

  /* ── Tasks ──────────────────────────────────────────── */

  const statusMeta = {
    ok: ['Tamamlandı', 'ok'],
    run: ['Sürüyor', 'run'],
    wait: ['Bekliyor', 'wait'],
    err: ['Hata', 'err']
  };

  function renderTasks() {
    const body = $('#tasks-body');
    if (!body) return;
    if (!state.tasks.length) {
      body.innerHTML = '<tr><td colspan="6"><div class="empty"><h3>Henüz görev yok</h3><p>Takım kurduğunda kayıtlar burada görünür.</p></div></td></tr>';
      return;
    }
    body.innerHTML = state.tasks.map((t) => {
      const [label, cls] = statusMeta[t.status] || statusMeta.ok;
      const av = t.players.slice(0, 5).map((p) => `<span title="${p}">${initial(p)}</span>`).join('');
      return `<tr>
        <td class="mono" style="color:#d9fff1;letter-spacing:.08em">${t.code}</td>
        <td><div style="display:flex;align-items:center;gap:10px"><span class="avatars">${av}</span><span style="color:var(--muted);font-size:var(--text-xs)">${t.count} kişi</span></div></td>
        <td style="text-transform:capitalize">${t.emote}</td>
        <td class="mono">${t.requests}</td>
        <td><span class="tag-status ${cls}"><span class="dot"></span>${label}</span></td>
        <td class="mono" style="color:var(--muted)">${t.time}</td>
      </tr>`;
    }).join('');
  }

  /* ── Settings ───────────────────────────────────────── */

  $('#btn-save-settings').addEventListener('click', () => {
    const uid = $('#set-uid').value.trim();
    if (!/^\d{6,}$/.test(uid)) { toast('Geçerli bir bot UID gir', 'err'); return; }
    state.uid = uid;
    state.region = $('#set-region').value;
    $('#user-uid').textContent = `UID ${uid}`;
    $('#stat-account').textContent = uid;
    $('#side-region').textContent = `${state.region} · TCP`;
    toast('Ayarlar kaydedildi', 'ok');
    pushLive({ tag: 'ok', text: 'Ayarlar güncellendi · <b>panel</b>' });
  });

  /* ── Particles ──────────────────────────────────────── */

  const canvas = $('#particles');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let rafId = null;

  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function buildParticles() {
    const count = window.innerWidth < 720 ? 26 : 54;
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 1.6 + 0.5,
      vy: -(Math.random() * 0.22 + 0.05),
      vx: (Math.random() - 0.5) * 0.12,
      a: Math.random() * 0.5 + 0.15,
      hue: Math.random() > 0.55 ? '53,230,255' : Math.random() > 0.4 ? '255,47,158' : '139,92,255',
      tw: Math.random() * Math.PI * 2
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const t = performance.now() / 1000;
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -10) { p.y = window.innerHeight + 10; p.x = Math.random() * window.innerWidth; }
      if (p.x < -10) p.x = window.innerWidth + 10;
      if (p.x > window.innerWidth + 10) p.x = -10;
      const alpha = p.a * (0.55 + 0.45 * Math.sin(t * 1.4 + p.tw));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.hue},${alpha.toFixed(3)})`;
      ctx.shadowBlur = 12;
      ctx.shadowColor = `rgba(${p.hue},${(alpha * 0.8).toFixed(3)})`;
      ctx.fill();
    });
    rafId = requestAnimationFrame(draw);
  }

  if (!reduceMotion) {
    sizeCanvas();
    buildParticles();
    draw();
    window.addEventListener('resize', () => {
      sizeCanvas();
      buildParticles();
    });
  } else {
    canvas.remove();
  }

  /* ── Parallax on atmosphere ─────────────────────────── */

  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    const city = $('.atmos__city');
    let tx = 0, ty = 0, cx = 0, cy = 0;
    window.addEventListener('mousemove', (e) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 14;
      ty = (e.clientY / window.innerHeight - 0.5) * 10;
    });
    (function loop() {
      cx += (tx - cx) * 0.05;
      cy += (ty - cy) * 0.05;
      city.style.setProperty('translate', `${-cx}px ${-cy}px`);
      requestAnimationFrame(loop);
    })();
  }

  /* ── Köprü durumu ───────────────────────────────────── */

  async function probeBridge() {
    const box = $('#bridge-state');
    const label = $('#bridge-text');
    if (!box || !label) return;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const t0 = performance.now();
      const res = await fetch(API + '/api/health', { signal: ctrl.signal });
      const pingMs = Math.round(performance.now() - t0);
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}));
      const pingEl = $('#stat-ping');
      if (pingEl && res.ok) pingEl.textContent = String(pingMs);
      if (res.ok && data && data.ok !== false) {
        box.classList.add('is-up');
        label.textContent = 'TCP köprüsü çevrimiçi';
      } else {
        box.classList.add('is-down');
        label.textContent = 'Köprü yanıt vermiyor';
      }
    } catch (e) {
      box.classList.add('is-down');
      label.textContent = 'Köprü çevrimdışı';
    }
  }

  /* ── Emote data load ────────────────────────────────── */

  fetch('assets/emotes.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no data'))))
    .then((data) => {
      if (Array.isArray(data) && data.length) {
        state.emotes = data;
        if (state.view === 'emotes') renderEmotes();
        if (!modal.hidden) renderModalList();
      }
    })
    .catch(() => { /* fallback list already loaded */ });

  /* ── Boot ───────────────────────────────────────────── */

  applyEmote(state.emote);
  renderSlots();
  renderEmotes();
  probeBridge();
})();
