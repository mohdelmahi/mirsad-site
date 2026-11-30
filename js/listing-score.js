/* Mirsad listing score: rule-based, runs in the browser, 1 to 10.
   Three parts: Technique (keywords and limits), Style (readability and Amazon's rules), Content (what the listing covers).
   Each check has a weight; a part's score is the share of weight it passes, scaled to 10. */
(function (root) {
  var PROMO = ['best seller', 'bestseller', 'best-seller', 'best selling', '#1', 'number one', 'top rated', 'top-rated', 'free shipping',
    'free delivery', 'sale', 'discount', 'cheapest', 'lowest price', 'limited time', 'hurry', 'buy now', 'money back', '100% guarantee',
    'guaranteed', 'satisfaction guaranteed', 'hot item', 'amazon choice', "amazon's choice", 'award winning', 'best quality'];
  var TITLE_BAD_CHARS = /[!$?_{}^¬¦~#<>*]/;
  var STOP = ['a', 'an', 'the', 'and', 'or', 'for', 'with', 'of', 'to', 'in', 'on', 'by', 'is', 'it', 'your', 'you', 'this', 'that', 'from', 'at', 'as', 'be', 'are'];
  var SPEC = /\d+(\.\d+)?\s?(cm|mm|m|ml|l|g|kg|oz|lb|lbs|inch|inches|in|"|ft|w|v|mah|gb|tb|pcs|pieces|pack|x|hours|hrs|mins|minutes|years|months|°c|°f)\b|\d+\s?[x×]\s?\d+/i;
  var BENEFIT = /\b(helps?|keeps?|makes?|saves?|protects?|easy|easily|comfortable|comfort|durable|long[- ]lasting|safe|perfect|ideal|great|enjoy|reduces?|prevents?|improves?|soft|gentle|lightweight|portable|quick|fast|effortless|reliable|sturdy|stylish|versatile)\b/i;
  var USE_CASE = /\b(ideal for|perfect for|great for|suitable for|designed for|made for|use (it )?(in|at|for)|works (with|on)|gift)\b/i;
  var BOX = /\b(package includes|in the box|what you get|includes|comes with|set of|pack of|kit includes|you will receive)\b/i;
  var TRUST = /\b(warranty|guarantee|support|certified|tested|approved|bpa[- ]free|food[- ]grade|dermatologist|material|made (of|from)|stainless|cotton|silicone|natural|organic)\b/i;

  function words(s) { return (String(s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []); }
  function sig(s) { return words(s).filter(function (w) { return w.length > 2 && STOP.indexOf(w) === -1; }); }
  function bytes(s) { return new TextEncoder().encode(s || '').length; }
  function capsWords(s) {
    // ignore a short header before the first colon or dash (e.g. "LONG LASTING: ..."), and acronyms up to 4 letters
    var body = String(s || '').replace(/^[^:\-–]{2,40}[:\-–]\s*/, '');
    return (body.match(/\b[A-Z]{5,}\b/g) || []).length;
  }
  function hasHeader(b) { return /^[^:\-–]{3,45}[:\-–]\s+\S/.test(b.trim()); }
  function avgSentence(text) {
    var sents = String(text || '').split(/[.!?؟\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!sents.length) return 0;
    var n = 0; sents.forEach(function (x) { n += x.split(/\s+/).length; });
    return n / sents.length;
  }

  function score(L) {
    var title = (L.title || '').trim();
    var bullets = (L.bullets || []).map(function (b) { return (b || '').trim(); });
    var filled = bullets.filter(Boolean);
    var backend = (L.backend || '').trim();
    var desc = (L.description || '').trim();
    var kw = (L.keyword || '').trim().toLowerCase();
    var kwWords = sig(kw);
    var all = [title].concat(bullets, [desc]).join(' \n ');
    var allLow = all.toLowerCase();
    var checks = { technique: [], style: [], content: [] };
    function add(part, weight, pass, fix) { checks[part].push({ w: weight, pass: !!pass, fix: fix }); }

    // ---------- Technique ----------
    add('technique', 2, kwWords.length > 0, 'Add your main keyword above, the search you most want to rank for.');
    if (kwWords.length) {
      var t80 = title.toLowerCase().slice(0, 80);
      add('technique', 3, kwWords.every(function (w) { return t80.indexOf(w) !== -1; }), 'Put your main keyword "' + kw + '" in the first 80 characters of the title.');
      var inBullets = bullets.filter(function (b) { var lb = b.toLowerCase(); return kwWords.every(function (w) { return lb.indexOf(w) !== -1; }); }).length;
      add('technique', 2, inBullets >= 1, 'Use your main keyword in at least one bullet point.');
      add('technique', 1, kwWords.every(function (w) { return desc.toLowerCase().indexOf(w) !== -1; }), 'Mention your main keyword in the description.');
    }
    add('technique', 2, title.length >= 80 && title.length <= 200, title.length > 200 ? 'Shorten the title to 200 characters or fewer.' : 'Make the title at least 80 characters: brand, product, key feature, size or quantity.');
    add('technique', 2, filled.length === 5, 'Fill in all 5 bullet points (' + filled.length + ' of 5 done).');
    add('technique', 2, filled.length > 0 && filled.every(function (b) { return b.length >= 100 && b.length <= 255; }), 'Make each bullet 100 to 255 characters, long enough to explain one benefit fully.');
    var bb = bytes(backend);
    add('technique', 2, bb >= 150 && bb <= 250, bb > 250 ? 'Cut backend search terms to 250 bytes. Amazon ignores everything if you go over.' : 'Use more of your backend search terms (' + bb + ' of 250 bytes): add synonyms, other spellings and Arabic or English versions.');
    var front = sig([title].concat(bullets).join(' '));
    var bw = sig(backend);
    var dup = bw.filter(function (w, i) { return front.indexOf(w) !== -1 && bw.indexOf(w) === i; });
    if (backend) add('technique', 2, dup.length === 0, 'Remove words from backend search terms that are already in your title or bullets: ' + dup.slice(0, 6).join(', ') + '.');
    var rep = bw.filter(function (w, i) { return bw.indexOf(w) !== i; });
    add('technique', 1, rep.length === 0, 'Don\'t repeat words inside backend search terms (' + rep.slice(0, 4).join(', ') + ').');
    add('technique', 1, backend.indexOf(',') === -1 && backend.indexOf(';') === -1, 'Separate backend search terms with spaces, not commas. Commas waste bytes.');

    // ---------- Style ----------
    var promoHit = PROMO.filter(function (p) { return allLow.indexOf(p) !== -1 || backend.toLowerCase().indexOf(p) !== -1; });
    add('style', 3, promoHit.length === 0, 'Remove promotional words Amazon doesn\'t allow: ' + promoHit.slice(0, 4).join(', ') + '.');
    if (title) add('style', 2, !TITLE_BAD_CHARS.test(title), 'Remove special characters from the title (! $ ? _ { } ^ ~ # < > *).');
    var tw = sig(title), twRep = tw.filter(function (w, i) { return tw.indexOf(w) !== i && tw.filter(function (x) { return x === w; }).length > 2; });
    if (title) add('style', 2, twRep.length === 0, 'Don\'t use the same word more than twice in the title (' + twRep.slice(0, 3).join(', ') + ').');
    var caps = capsWords(title) + filled.reduce(function (n, b) { return n + capsWords(b); }, 0) + capsWords(desc);
    add('style', 2, caps <= 1, 'Avoid writing words in ALL CAPS. Short headers at the start of a bullet are fine.');
    if (filled.length) add('style', 2, filled.filter(hasHeader).length >= Math.min(3, filled.length), 'Start each bullet with a short header, e.g. "Long lasting: ..." so shoppers can scan it.');
    var avg = avgSentence(filled.join('. ') + '. ' + desc);
    if (avg > 0) add('style', 2, avg <= 25, 'Use shorter sentences, around 25 words or fewer each.');
    if (title) add('style', 1, /^[\p{Lu}\p{N}\p{Lo}]/u.test(title), 'Start the title with a capital letter, usually your brand name.');
    add('style', 1, desc.length === 0 || /\n|\. /.test(desc), 'Break the description into short paragraphs or sentences.');

    // ---------- Content ----------
    add('content', 3, filled.filter(function (b) { return BENEFIT.test(b); }).length >= 3, 'Explain benefits, not just features. Say what the product does for the buyer in at least 3 bullets.');
    add('content', 2, SPEC.test(title) || filled.some(function (b) { return SPEC.test(b); }), 'Add size, weight, quantity or other measurements to the title or bullets.');
    add('content', 2, USE_CASE.test(all), 'Say who it\'s for or where to use it, e.g. "Ideal for home, office and travel".');
    add('content', 2, BOX.test(all), 'Say what\'s in the box, e.g. "Package includes: 2 mugs and 2 coasters".');
    add('content', 1, TRUST.test(all), 'Mention materials, safety or warranty to build trust.');
    add('content', 2, desc.length >= 500, desc.length ? 'Write a fuller description, at least 500 characters (now ' + desc.length + ').' : 'Write a product description.');
    add('content', 1, desc.length <= 2000, 'Shorten the description to 2,000 characters.');
    var uniq = {}; sig(all).forEach(function (w) { uniq[w] = 1; });
    add('content', 1, Object.keys(uniq).length >= 60, 'Cover more detail: features, uses and specifications give Amazon more words to match.');

    function part(name) {
      var tot = 0, got = 0;
      checks[name].forEach(function (c) { tot += c.w; if (c.pass) got += c.w; });
      return tot ? Math.round((got / tot) * 100) / 10 : 0;
    }
    var tech = part('technique'), style = part('style'), content = part('content');
    var empty = !title && !filled.length && !desc && !backend;
    var total = empty ? 1 : Math.max(1, Math.round(((tech + style + content) / 3) * 10) / 10);
    if (empty) { tech = style = content = 0; }
    var fixes = [];
    ['technique', 'style', 'content'].forEach(function (p) {
      checks[p].forEach(function (c) { if (!c.pass) fixes.push({ part: p, w: c.w, fix: c.fix }); });
    });
    fixes.sort(function (a, b) { return b.w - a.w; });
    return { total: total, technique: tech, style: style, content: content, fixes: fixes };
  }

  root.MirsadScore = { score: score, bytes: bytes, sig: sig };
})(typeof window !== 'undefined' ? window : globalThis);
