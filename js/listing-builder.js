/* Listing builder: paid plans only. Saved listings, live score, Mirsad AI review. */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var FIELDS = ['title', 'b1', 'b2', 'b3', 'b4', 'b5', 'backend', 'description'];
  var state = { user: null, plan: null, list: [], id: null, dirty: false, pendingPick: null, delArmed: false, ai: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function msg(el, text, kind) { el.textContent = text || ''; el.className = 'lb-msg' + (kind ? ' ' + kind : ''); }
  function val(id) { return document.getElementById(id).value; }
  function setVal(id, v) { document.getElementById(id).value = v || ''; }

  function current() {
    return {
      name: val('lb-name').trim(), marketplace: val('lb-mp'), keyword: val('lb-kw').trim(),
      title: val('title'), bullets: ['b1', 'b2', 'b3', 'b4', 'b5'].map(val), backend: val('backend'), description: val('description')
    };
  }
  function fill(L) {
    L = L || {};
    setVal('lb-name', L.name); setVal('lb-mp', L.marketplace || 'ae'); setVal('lb-kw', L.main_keyword || L.keyword);
    setVal('title', L.title); ['b1', 'b2', 'b3', 'b4', 'b5'].forEach(function (id, i) { setVal(id, (L.bullets || [])[i]); });
    setVal('backend', L.backend); setVal('description', L.description);
    FIELDS.forEach(function (id) { document.getElementById(id).dispatchEvent(new Event('input')); });
    state.dirty = false; $('#lb-ai-out').innerHTML = ''; msg($('#lb-ai-msg'), '');
  }

  // ---------- counters and backend overlap ----------
  function bindCounter(id, limit, byBytes) {
    var f = document.getElementById(id), c = document.getElementById(id + '-count');
    f.addEventListener('input', function () {
      var n = byBytes ? MirsadScore.bytes(f.value) : f.value.length;
      c.textContent = n + ' / ' + limit + (byBytes ? ' bytes' : '');
      c.classList.toggle('over', n > limit);
    });
  }
  bindCounter('title', 200); ['b1', 'b2', 'b3', 'b4', 'b5'].forEach(function (id) { bindCounter(id, 255); });
  bindCounter('description', 2000); bindCounter('backend', 250, true);
  function overlap() {
    var front = MirsadScore.sig(['title', 'b1', 'b2', 'b3', 'b4', 'b5'].map(val).join(' '));
    var bw = MirsadScore.sig(val('backend'));
    var dup = bw.filter(function (w, i) { return front.indexOf(w) !== -1 && bw.indexOf(w) === i; });
    var box = $('#overlap-box');
    if (!val('backend').trim()) box.innerHTML = '';
    else if (dup.length) box.innerHTML = '<span class="flag">Already in your title or bullets, wasting backend space: ' + esc(dup.join(', ')) + '</span>';
    else box.innerHTML = '<span class="clear">No overlap with your title or bullets.</span>';
  }

  // ---------- score ----------
  function paint(el, v) { el.style.width = (v * 10) + '%'; el.style.background = v < 4 ? '#D64545' : v < 7 ? '#E7A21A' : '#179D5B'; }
  var lastScore = 1;
  function rescore() {
    var L = current(), r = MirsadScore.score(L);
    lastScore = r.total;
    $('#lb-total').textContent = r.total.toFixed(1);
    $('#lb-needle').style.transform = 'rotate(' + (-90 + ((r.total - 1) / 9) * 180) + 'deg)';
    var g = $('#lb-grade');
    g.textContent = r.total < 4 ? 'Needs work' : r.total < 7 ? 'Getting there' : r.total < 8.5 ? 'Good' : 'Excellent';
    g.style.color = r.total < 4 ? '#D64545' : r.total < 7 ? '#B86E00' : '#179D5B';
    [['tech', r.technique], ['style', r.style], ['content', r.content]].forEach(function (p) {
      paint(document.getElementById('lb-s-' + p[0]), p[1]); document.getElementById('lb-v-' + p[0]).textContent = p[1].toFixed(1);
    });
    var names = { technique: 'Technique', style: 'Style', content: 'Content' };
    $('#lb-fixes').innerHTML = r.fixes.length
      ? r.fixes.slice(0, 6).map(function (f) { return '<li><small>' + names[f.part] + '</small>' + esc(f.fix) + '</li>'; }).join('')
      : '<li>Nothing left to fix. Ask Mirsad AI for a final review.</li>';
  }
  FIELDS.concat(['lb-kw', 'lb-name', 'lb-mp']).forEach(function (id) {
    document.getElementById(id).addEventListener('input', function () { state.dirty = true; overlap(); rescore(); });
  });
  document.getElementById('lb-mp').addEventListener('change', function () { state.dirty = true; });
  window.addEventListener('beforeunload', function (e) { if (state.dirty && state.user) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- account ----------
  function gate(h, p, btnText, href) {
    $('#lb-loading').hidden = true; $('#lb-app').hidden = true; $('#lb-gate').hidden = false;
    $('#lb-gate-h').textContent = h; $('#lb-gate-p').textContent = p;
    var a = $('#lb-gate-a'); a.textContent = btnText; a.href = href;
  }
  async function status() {
    var r = await sb.rpc('ai_credit_status');
    if (!r.error && r.data) return r.data;
    var s = await sb.from('subscriptions').select('plan,status').eq('user_id', state.user.id).maybeSingle();
    var ok = s.data && ['active', 'trialing', 'past_due'].indexOf(s.data.status) !== -1;
    return { plan: ok ? s.data.plan : null, used: 0, limit: 0, listings_created: 0 };
  }
  function quota(st) {
    state.ai = st;
    var pro = /^pro/.test(st.plan || '');
    $('#lb-quota').textContent = pro ? 'Professional: unlimited listings' : 'Starter: ' + Math.min(st.listings_created || 0, 5) + ' of 5 listings created';
    $('#lb-ai-quota').textContent = st.limit ? (st.used + ' of ' + st.limit + ' reviews used this month') : '';
  }

  async function loadList(selectId) {
    var r = await sb.from('listings').select('id,name,marketplace,main_keyword,title,bullets,backend,description,updated_at').order('updated_at', { ascending: false });
    if (r.error) { msg($('#lb-msg'), "Couldn't load your saved listings. Please refresh.", 'err'); state.list = []; }
    else state.list = r.data || [];
    var pick = $('#lb-pick');
    pick.innerHTML = '<option value="">New, unsaved listing</option>' + state.list.map(function (l) {
      return '<option value="' + l.id + '">' + esc(l.name) + ' (' + { ae: 'UAE', sa: 'KSA', eg: 'Egypt' }[l.marketplace || 'ae'] + ')</option>';
    }).join('');
    pick.value = selectId ? String(selectId) : '';
  }
  function open(id) {
    state.id = id ? Number(id) : null;
    fill(state.list.filter(function (l) { return l.id === state.id; })[0] || null);
    $('#lb-del').hidden = !state.id; disarm();
    $('#lb-save').textContent = state.id ? 'Save changes' : 'Save listing';
    msg($('#lb-msg'), '');
  }
  $('#lb-pick').addEventListener('change', function (e) {
    var to = e.target.value;
    if (state.dirty && state.pendingPick !== to) {
      state.pendingPick = to; e.target.value = state.id ? String(state.id) : '';
      msg($('#lb-msg'), 'You have unsaved changes. Save first, or choose the listing again to discard them.', 'err');
      return;
    }
    state.pendingPick = null; open(to);
  });
  $('#lb-new').addEventListener('click', function () {
    if (state.dirty && state.pendingPick !== '__new') { state.pendingPick = '__new'; msg($('#lb-msg'), 'You have unsaved changes. Save first, or press New listing again to discard them.', 'err'); return; }
    state.pendingPick = null; $('#lb-pick').value = ''; open(null); $('#lb-name').focus();
  });

  $('#lb-save').addEventListener('click', async function () {
    var L = current(), b = this;
    if (!L.name) L.name = (L.title.trim().slice(0, 60) || 'Untitled listing');
    var row = { name: L.name, marketplace: L.marketplace, main_keyword: L.keyword, title: L.title, bullets: L.bullets, backend: L.backend, description: L.description, score: lastScore };
    b.disabled = true; msg($('#lb-msg'), 'Saving…');
    var r = state.id
      ? await sb.from('listings').update(row).eq('id', state.id).select('id').single()
      : await sb.from('listings').insert(row).select('id').single();
    b.disabled = false;
    if (r.error) { msg($('#lb-msg'), /plan|Upgrade/i.test(r.error.message) ? r.error.message : "Couldn't save. Please try again.", 'err'); return; }
    setVal('lb-name', L.name); state.dirty = false; state.pendingPick = null;
    await loadList(r.data.id); state.id = r.data.id;
    $('#lb-del').hidden = false; $('#lb-save').textContent = 'Save changes';
    quota(await status());
    msg($('#lb-msg'), 'Saved.', 'ok');
  });

  function disarm() { state.delArmed = false; $('#lb-del').textContent = 'Delete'; }
  $('#lb-del').addEventListener('click', async function () {
    if (!state.id) return;
    if (!state.delArmed) {
      state.delArmed = true; this.textContent = 'Click again to delete';
      var note = /^pro/.test(state.plan || '') ? '' : ' Deleting doesn\'t give back a Starter listing.';
      msg($('#lb-msg'), 'This deletes "' + val('lb-name') + '" for good.' + note, 'err');
      return;
    }
    var r = await sb.from('listings').delete().eq('id', state.id);
    if (r.error) { msg($('#lb-msg'), "Couldn't delete. Please try again.", 'err'); return; }
    await loadList(null); open(null); msg($('#lb-msg'), 'Deleted.', 'ok');
  });

  $('#lb-copy').addEventListener('click', async function () {
    var L = current();
    var text = 'TITLE\n' + L.title + '\n\nBULLET POINTS\n' + L.bullets.filter(Boolean).map(function (b) { return '- ' + b; }).join('\n') +
      '\n\nBACKEND SEARCH TERMS\n' + L.backend + '\n\nDESCRIPTION\n' + L.description;
    try { await navigator.clipboard.writeText(text); msg($('#lb-msg'), 'Copied the whole listing.', 'ok'); }
    catch (e) { msg($('#lb-msg'), "Couldn't copy. Please select the text and copy it yourself.", 'err'); }
  });

  // ---------- Mirsad AI ----------
  function sug(label, text, why, apply) {
    var id = 'sg' + Math.random().toString(36).slice(2, 8);
    setTimeout(function () { var b = document.getElementById(id); if (b) b.addEventListener('click', function () { apply(); b.textContent = 'Used'; b.disabled = true; }); }, 0);
    return '<div class="lb-sug"><h4>' + esc(label) + '</h4><div class="txt">' + esc(text) + '</div>' + (why ? '<p class="why">' + esc(why) + '</p>' : '') +
      '<button type="button" class="lb-btn sm" id="' + id + '">Use this</button></div>';
  }
  function put(id, v) { setVal(id, v); document.getElementById(id).dispatchEvent(new Event('input')); }
  $('#lb-ai-go').addEventListener('click', async function () {
    var L = current(), b = this, out = $('#lb-ai-out');
    if (!L.title.trim() && !L.bullets.some(Boolean)) { msg($('#lb-ai-msg'), 'Write at least a title or a few bullets first.', 'err'); return; }
    b.disabled = true; msg($('#lb-ai-msg'), 'Mirsad AI is reviewing your listing. This takes about 20 seconds…'); out.innerHTML = '';
    try {
      var s = (await sb.auth.getSession()).data.session;
      var res = await fetch(MIRSAD.functionsUrl + '/listing-advisor', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token, apikey: MIRSAD.supabaseKey },
        body: JSON.stringify({ listing: L, score: MirsadScore.score(L) })
      });
      var d = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(d.error || 'Mirsad AI is not available right now. Please try again later.');
      var h = '';
      if (d.summary) h += '<p><b>' + esc(d.summary) + '</b></p>';
      if (d.title && d.title.text) h += sug('Title', d.title.text, d.title.why, function () { put('title', d.title.text); });
      (d.bullets || []).forEach(function (x, i) { if (x && x.text) h += sug('Bullet ' + (i + 1), x.text, x.why, function () { put('b' + (i + 1), x.text); }); });
      if (d.backend && d.backend.text) h += sug('Backend search terms', d.backend.text, d.backend.why, function () { put('backend', d.backend.text); });
      if (d.description && d.description.text) h += sug('Description', d.description.text, d.description.why, function () { put('description', d.description.text); });
      if (d.tips && d.tips.length) h += '<h3 class="lb-h3">More advice</h3><ul class="lb-tips">' + d.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
      out.innerHTML = h; msg($('#lb-ai-msg'), 'Done. Use the suggestions you like, then save.', 'ok');
    } catch (e) { msg($('#lb-ai-msg'), e.message, 'err'); }
    b.disabled = false;
    quota(await status());
  });

  // ---------- start ----------
  (async function () {
    rescore();
    var s = (await sb.auth.getSession()).data.session;
    if (!s) { gate('Log in to use the Listing builder', 'The Listing builder, listing score and Mirsad AI are part of the Starter and Professional plans.', 'Log in', '../app/'); return; }
    state.user = s.user;
    var st = await status();
    state.plan = st.plan;
    if (!st.plan) { gate('Choose a plan to use the Listing builder', 'The Listing builder, listing score and Mirsad AI come with the Starter and Professional plans. Starter includes 5 listings; Professional is unlimited.', 'Choose a plan', '../app/'); return; }
    quota(st);
    $('#lb-loading').hidden = true; $('#lb-app').hidden = false;
    await loadList(null); open(null);
  })();
})();
