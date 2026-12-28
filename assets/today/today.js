// The Today panel on the home page: a brief card for today that opens into the full view, with the day's celebration, plenary indulgence, readings and Roman Martyrology,
// a week at a time. Data: data/calendar/<year>.json (scripts/build_calendar.js), data/readings.json
// (scripts/build_readings.py, daily), data/ordo.json and data/ordo-notes.json (scripts/build_ordo.py), assets/today/indulgences.js, and martyrology.bobbyvogel.com for the saints.
(function () {
  'use strict';
  var root = document.getElementById('today');
  if (!root || !window.Indulgences) return;
  var I = window.Indulgences, MANUAL = 'https://indulgences.bobbyvogel.com/', MART = 'https://martyrology.bobbyvogel.com/', TE_DEUM = '/documents/downloads/Te-Deum-Prayer-Card.pdf';
  var RANK = { S: 'Solemnity', F: 'Feast', M: 'Memorial', O: 'Optional memorial', U: 'Sunday', D: 'Weekday', C: 'Commemoration', X: 'Observance', A: 'All Souls' };
  var COLOR = { w: 'White', r: 'Red', g: 'Green', v: 'Violet', p: 'Rose' };

  // Dates are "YYYY-MM-DD" strings; arithmetic is done at local noon so clock changes can't shift a day.
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  var iso = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  var date = function (s) { return new Date(s + 'T12:00:00'); };
  var add = function (s, n) { var d = date(s); d.setDate(d.getDate() + n); return iso(d); };
  var fmt = function (s, o) { return date(s).toLocaleDateString('en-US', o); };
  var today = iso(new Date()), week = 0, sel = today;

  function el(tag, cls) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    for (var i = 2; i < arguments.length; i++) [].concat(arguments[i]).forEach(function (c) { if (c != null && c !== false) e.append(c); });
    return e;
  }
  function link(text, href, cls) {
    var a = el('a', cls || '', text); a.href = href;
    if (/^https:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  function button(text, fn, cls, label) {
    var b = el('button', cls || '', text); b.type = 'button'; b.onclick = fn;
    if (label) b.setAttribute('aria-label', label);
    return b;
  }
  var dot = function (c) { var d = el('i', 'tp-dot ' + c); d.setAttribute('aria-hidden', 'true'); return d; };

  var store = {};
  function load(key, url) {
    return store[key] || (store[key] = fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    }).catch(function () { store[key] = null; return null; }));
  }
  var calendar = {}, readings = {};
  function loadYears() {
    var ys = {}; for (var k = 0; k < 7; k++) ys[add(today, week * 7 + k).slice(0, 4)] = 1;
    return Promise.all(Object.keys(ys).map(function (y) {
      return load('cal' + y, '/data/calendar/' + y + '.json').then(function (d) { if (d) Object.assign(calendar, d); });
    }));
  }

  // ---- The day ----
  function shortName(n) {
    return n.replace(/^The /, '').replace(/^Saints Michael, .*/, 'The Archangels').replace(/^Day of Prayer for the Legal.*/, 'Day of Prayer for the Unborn').replace(/^Second Sunday of Easter.*/, 'Divine Mercy Sunday').replace(/^Octave Day of the Nativity of the Lord: Solemnity of /, '').replace(/^Commemoration of All the Faithful Departed.*/, 'All Souls')
      .replace(/^Our Lord Jesus Christ, King.*/, 'Christ the King').replace(/^Nativity of the Lord \(Christmas\)/, 'Christmas').replace(/^Easter Sunday.*/, 'Easter Sunday')
      .replace(/^(\w+) Day within the Octave of the Nativity.*/, '$1 Day of Christmas').replace(/^(Friday|Thursday) of .*\((.*)\)$/, '$2').replace(/^Holy Saturday.*/, 'Holy Saturday')
      .split(/, (?!the Holy)| and (?:Doctor|Companions)/)[0].replace(/^Saints /, 'Sts. ').replace(/^Saint /, 'St. ');
  }
  function tabLabel(l) {
    if (!l || !l.length) return ['', true];
    if (l[0][0] !== 'D' || /Ash Wed|Holy|Good Friday|Octave/.test(l[0][1])) return [shortName(l[0][1]), false];
    var o = l.filter(function (x) { return 'OXC'.indexOf(x[0]) >= 0; });
    return [o.length === 1 ? shortName(o[0][1]) : o.length ? o.length + ' optional memorials' : 'Weekday', true];
  }
  var plenary = function (d) { return I.forDay(d).some(function (x) { return x.kind === 'Plenary'; }); };

  // Vatican News follows the universal calendar. Around Epiphany, Ascension and Corpus Christi, which the US keeps on
  // Sunday, and on Our Lady of Guadalupe, its readings aren't the ones proclaimed here.
  function easter(y) { var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451); return y + '-' + p2(Math.floor((h + l - 7 * m + 114) / 31)) + '-' + p2((h + l - 7 * m + 114) % 31 + 1); }
  function usDiffers(d) {
    var y = +d.slice(0, 4), E = easter(y);
    if (d.slice(5) === '12-12') return date(d).getDay() !== 0;
    if ([add(E, 39), add(E, 42), add(E, 60), add(E, 63)].indexOf(d) >= 0) return true;
    var ep = y + '-01-02'; while (date(ep).getDay()) ep = add(ep, 1);
    if (ep.slice(8) === '06') return false;
    var end = ep.slice(8) >= '07' ? add(ep, 1) : add(ep, 6), start = ep < y + '-01-06' ? ep : y + '-01-06';
    return d >= start && d <= end;
  }

  function feastBlock(d) {
    var l = calendar[d] || [], main = l[0], box = el('div', 'tp-feast');
    box.append(el('p', 'tp-date', fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })));
    box.append(el('h2', '', main ? main[1] : fmt(d, { weekday: 'long' })));
    if (main) {
      var showRank = 'SFM'.indexOf(main[0]) >= 0 && !/within the Octave of Easter/.test(main[1]);
      if (main[2]) box.append(el('p', 'tp-rank', dot(main[2]), (showRank ? RANK[main[0]] + ' · ' : '') + COLOR[main[2]]));
    }
    if (l.length > 1) box.append(el('ul', 'tp-cel', l.slice(1).map(function (x) {
      return el('li', '', dot(x[2]), el('span', '', x[1] + ' ', el('i', 'k', RANK[x[0]].toLowerCase())));
    })));
    box.append(blurb(d, !open) || '');
    return box;
  }

  // ---- The Te Deum: Latin (Liturgia Horarum) beside ICEL's English. ICEL's publication policy lets a free, non-commercial site show it, word for word and with the notice below. That doesn't cover printed cards, so the PDF uses Lord Bute's 1879 English. ----
  function openTeDeum() {
    if (document.querySelector('.tp-dlg')) return;
    load('tedeum', '/data/te-deum.json').then(function (t) {
      if (!t) { window.open(TE_DEUM, '_blank', 'noopener'); return; }
      if (document.querySelector('.tp-dlg[open]')) return;
      var dlg = el('dialog', 'tp-dlg'), close = button('✕', function () { dlg.close(); }, 'tp-x', 'Close');
      // No lang="la" here: EB Garamond then swaps every u for v ("Devm lavdámvs").
      var col = function (lines) { return el('div', '', lines.map(function (x) { return el('p', '', x); })); };
      dlg.setAttribute('aria-label', 'Te Deum');
      dlg.addEventListener('close', function () { dlg.remove(); });
      dlg.append(el('div', 'tp-dw',
        el('header', 'tp-dh', el('div', '', el('h2', '', 'Te Deum'), el('p', '', link('Printable card, in Latin and an 1879 English (PDF) ↗', TE_DEUM))), close),
        el('section', 'tp-hymn', t.parts.map(function (p, i) {
          return [i === t.parts.length - 1 ? el('p', 'tp-note', 'This last part may be left out.') : null, el('div', 'tp-verse', col(p.la), col(p.en))];
        }).reduce(function (a, b) { return a.concat(b); }, [])),
        el('p', 'tp-foot', 'Said or sung at the end of the Office of Readings on Sundays outside Lent, in the octaves of Christmas and Easter, and on solemnities and feasts. English translation of the Te Deum from The Divine Office Hymnal © 2023, International Commission on English in the Liturgy Corporation. All rights reserved.')));
      document.body.append(dlg);
      dlg.showModal(); dlg.scrollTop = 0;
    });
  }
  function work(text) { // "Te Deum" inside an indulgence opens the hymn too
    return text.split('Te Deum').reduce(function (a, x, i) { return a.concat(i ? [button('Te Deum', openTeDeum, 'tp-inl')] : [], [x]); }, []);
  }

  // ---- Indulgences ----
  function cite(src) { // "conc. 26 §1, 2°" and "N20 §2" link to that section of the Manual
    var out = [], re = /conc\. (\d+)(?: §\d+)?|N(\d+)(?: §\d+)?|(?:appended )?decree on Divine Mercy \(2002\)/g, i = 0, m;
    src = src.replace(/^Manual of Indulgences \(1999\), /, '');
    while ((m = re.exec(src))) {
      if (m.index > i) out.push(src.slice(i, m.index));
      out.push(link(m[0], MANUAL + '#' + (m[1] ? 'conc-' + m[1] : m[2] ? 'norm-' + m[2] : 'divine-mercy')));
      i = m.index + m[0].length;
    }
    if (i < src.length) out.push(src.slice(i));
    return out;
  }
  var srcSpan = function (s) { return el('span', 'tp-src', ' (', cite(s), ')'); };
  var chip = function (k) { return el('span', 'tp-chip ' + k, k === 'P' ? 'Plenary' : 'Partial'); };
  function works(list) {
    var many = list.some(function (x) { return x.kind !== list[0].kind; });
    return list.map(function (x) { return el('li', '', many ? [chip(x.kind === 'Plenary' ? 'P' : 'p'), ' '] : null, work(x.work), srcSpan(x.src)); });
  }
  var everyday = function () { return I.everyday.map(function (x) { return el('li', '', x[1], srcSpan('conc. ' + x[0])); }); };

  function indulgenceBlock(d) {
    var list = I.forDay(d), has = plenary(d), now = d === today, box = el('div', 'tp-ind' + (has ? ' has' : ''));
    box.append(el('p', 'tp-lab', 'Indulgences'));
    if (has) box.append(el('h3', '', 'Plenary indulgence ' + (now ? 'today' : 'this day')), el('ul', 'works', works(list)));
    else {
      box.append(el('h3', '', 'No special plenary indulgence ' + (now ? 'today' : 'this day')));
      if (list.length) box.append(el('ul', 'works', list.map(function (x) { return el('li', '', chip('p'), ' ', x.work, srcSpan(x.src)); })));
      box.append(el('p', '', 'The Manual of Indulgences ties none to this date, but a plenary indulgence can be gained any day by one of these:'), el('ul', '', everyday()));
    }
    box.append(el('div', 'tp-cond', el('h4', '', 'The usual conditions'), el('p', '',
      'Sacramental confession, Holy Communion, prayer for the Holy Father’s intentions (an Our Father and a Hail Mary suffice), and freedom from all attachment to sin, even venial. Confession, Communion and the prayer may be several days before or after. One plenary indulgence a day; if something is lacking, it is partial', srcSpan('N18, N20'), '.')));
    box.append(button('All indulgences ' + (now ? 'today' : 'this day'), function () { openList(d); }, 'tp-all'));
    return box;
  }

  function openList(d) {
    var list = I.forDay(d), marked = {}, main = (calendar[d] || [])[0];
    list.forEach(function (x) { var m = /conc\. (\d+)/.exec(x.src); marked[m ? m[1] : 'DM'] = 1; });
    function grant(g) {
      var on = marked[g.n], kinds = {}, det = el('details');
      g.items.forEach(function (x) { kinds[x[0]] = 1; });
      det.open = !!on;
      det.append(el('summary', '', el('span', 'tp-num', g.n === 'DM' ? '†' : String(g.n)), el('span', '', g.t),
        el('span', 'c', on ? el('span', 'tp-chip now', d === today ? 'Today' : 'This day') : null, Object.keys(kinds).sort().map(chip))),
        el('ul', '', g.items.map(function (x) { return el('li', '', chip(x[0]), ' ', x[1]); })));
      return det;
    }
    var dlg = el('dialog', 'tp-dlg'), close = button('✕', function () { dlg.close(); }, 'tp-x', 'Close');
    dlg.setAttribute('aria-label', 'Indulgences for ' + fmt(d, { month: 'long', day: 'numeric', year: 'numeric' }));
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.append(el('div', 'tp-dw',
      el('header', 'tp-dh', el('div', '', el('p', 'tp-lab', 'Indulgences'), el('h2', '', fmt(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })), main ? el('p', '', main[1]) : null), close),
      list.length ? el('section', plenary(d) ? 'has' : '', el('h3', '', 'Particular to this day'), el('ul', 'pl', list.map(function (x) { return el('li', '', chip(x.kind === 'Plenary' ? 'P' : 'p'), ' ', x.work, srcSpan(x.src)); }))) : null,
      el('section', '', el('h3', '', 'Plenary any day of the year'), el('ul', '', everyday())),
      el('div', 'tp-two',
        el('section', '', el('h3', '', 'For a plenary indulgence'), el('ol', '',
          el('li', '', 'Do the work at the stated time and in the stated way, with at least a general intention of gaining the indulgence', srcSpan('N17'), '.'),
          el('li', '', 'Sacramental confession. One confession covers several plenaries', srcSpan('N20 §2'), '.'),
          el('li', '', 'Holy Communion, for each plenary.'),
          el('li', '', 'Prayer for the Holy Father’s intentions, for each plenary; one Our Father and one Hail Mary suffice', srcSpan('N20 §5'), '.'),
          el('li', '', 'Freedom from all attachment to sin, even venial', srcSpan('N20 §1'), '.')),
          el('p', '', 'Confession, Communion and the prayer may be done several days before or after the work, though Communion and the prayer are fittingly the same day', srcSpan('N20 §3'), '. Lacking any of these, the indulgence is partial. Only one plenary a day, except at the hour of death', srcSpan('N18'), '.')),
        el('section', '', el('h3', '', 'For a partial indulgence'),
          el('p', '', 'Do the work with at least a contrite heart', srcSpan('N4'), '. It may be gained many times a day', srcSpan('N18'), '.'),
          el('h3', '', 'For everyone'), el('ul', '',
          el('li', '', 'Baptized, not excommunicated, and in the state of grace at least when the work is completed', srcSpan('N17'), '.'),
          el('li', '', 'Gained for yourself or offered for the dead', srcSpan('N3'), '.'),
          el('li', '', 'A church visit required on a given day may be made from noon the day before until midnight', srcSpan('N14'), '; it includes an Our Father and the Creed unless stated otherwise', srcSpan('N19'), '.'),
          el('li', '', 'Confessors may commute the work or the conditions for those legitimately impeded', srcSpan('N24'), '.')))),
      el('section', '', el('h3', '', 'The four general grants'), el('div', '', I.general.map(grant))),
      el('section', '', el('h3', '', 'Every other grant in the Manual'), el('div', '', I.concessions.map(grant))),
      el('p', 'tp-foot', 'Summarized from the ', link('Manual of Indulgences', MANUAL), ' (Apostolic Penitentiary, 4th edition, 1999), with its appended ', link('decree on Divine Mercy', MANUAL + '#divine-mercy'), '. N is a norm and conc. a concession; the Manual has the full texts and prayers.')));
    document.body.append(dlg);
    dlg.showModal(); dlg.scrollTop = 0;
  }

  // ---- The Ordo in plain words (scripts/build_ordo.py) ----
  var ordo = {}, notes = { months: {}, days: {} };
  // The Ordo's own marks. Each tag opens a line saying what it means; Te Deum opens the hymn.
  var DOTS = { White: 'w', Red: 'r', Green: 'g', Violet: 'v', Rose: 'p', Black: 'k' };
  var MEANS = {
    'Pro populo': 'The pastor offers a Mass today for the people of the parish.',
    Solemnity: 'The highest rank of celebration.', Feast: 'The second rank of celebration, below a solemnity.', Memorial: 'A saint’s day that is kept everywhere the calendar gives it.', 'Optional memorial': 'A saint’s day that may be kept or left out.',
    V1: 'Ritual Masses, such as weddings, are allowed. Votive Masses and Masses for particular needs only at the bishop’s direction or with his permission.',
    V2: 'Ritual Masses are allowed. Votive Masses and Masses for particular needs are allowed for a real need, as the pastor or the priest celebrating judges.',
    V3: 'Ritual Masses, votive Masses and Masses for particular needs are all allowed.',
    R1: 'A funeral Mass is allowed. Other Masses for the dead are not.',
    R2: 'A funeral Mass is allowed, and a Mass on news of a death, at the final burial or on the first anniversary.',
    R3: 'All Masses for the dead are allowed, including on an ordinary day.',
    'No funeral Mass': 'A funeral may be held today with a Liturgy of the Word, without Mass.'
  };
  function tagRow(d) {
    var list = (notes.days[d] || [[]])[0];
    if (!list.length) return null;
    var why = el('p', 'tp-why'), row = el('div', 'tp-tags');
    why.hidden = true; why.setAttribute('aria-live', 'polite');
    list.forEach(function (t) {
      if (t === 'Te Deum') {
        var h = button(t, openTeDeum, 'tp-tag'); h.title = 'Read the hymn in Latin and English'; h.setAttribute('aria-haspopup', 'dialog');
        row.append(h); return;
      }
      var c = DOTS[t.split(' (')[0]], m = MEANS[t];
      if (!m) { row.append(el('span', 'tp-tag', c ? dot(c) : null, t)); return; }
      var b = button(t, function () {
        var on = b.getAttribute('aria-expanded') === 'true';
        row.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        b.setAttribute('aria-expanded', String(!on));
        why.hidden = on; why.replaceChildren(el('b', '', t), ' ' + m);
      }, 'tp-tag');
      b.setAttribute('aria-expanded', 'false'); b.title = m; row.append(b);
    });
    return el('div', 'tp-marks', row, why);
  }
  function blurb(d, short) { // the brief card keeps the saints' line for days that are kept as theirs
    var n = notes.days[d], main = (calendar[d] || [])[0];
    if (!n) return null;
    return el('div', 'tp-blurb', el('p', '', n[1]), n[2] && !(short && main && 'SFMUA'.indexOf(main[0]) < 0) ? el('p', '', n[2]) : null);
  }
  function popeBlock(d) {
    var m = notes.months[d.slice(0, 7)];
    return m ? el('div', 'tp-pope', el('h3', 'tp-lab', 'Pope’s ' + fmt(d, { month: 'long' }) + ' intention'), el('p', '', el('b', '', m[0]), m[1] ? ' ' + m[1] : '')) : null;
  }
  function ordoBlock(d) {
    var rows = ordo[d], last = Object.keys(ordo).pop();
    if (!rows && !(last && d > last)) return null;
    var box = el('div', 'tp-ordo', el('div', 'tp-head', el('h3', 'tp-lab', 'Celebrating Mass ' + (d === today ? 'today' : 'this day'))));
    if (!rows) box.append(el('p', 'tp-note', 'The Ordo for this day hasn’t been added yet.'));
    else box.append(tagRow(d) || '', el('dl', '', rows.map(function (r) { return el('div', '', el('dt', '', r[0]), el('dd', '', r[1])); })),
      el('p', 'tp-note', 'Summarized from the Ordo for the Province of Indianapolis.'));
    return box;
  }

  // ---- Readings ----
  function readingBlock(d) {
    var r = readings[d], us = usDiffers(d), box = el('div', 'tp-read'), y = d.slice(0, 4), m = d.slice(5, 7), dd = d.slice(8);
    var vatican = 'https://www.vaticannews.va/en/word-of-the-day/' + y + '/' + m + '/' + dd + '.html', usccb = 'https://bible.usccb.org/bible/readings/' + m + dd + y.slice(2) + '.cfm';
    var full = '/todays-readings/' + (d === today ? '' : '?date=' + d), rows = [];
    if (r && !us) {
      (r.readings || []).forEach(function (b, i) { rows.push([i ? 'Second Reading' : 'First Reading', i ? 'second' : 'first', b]); });
      (r.gospel || []).forEach(function (b) { rows.push(['Gospel', 'gospel', b]); });
      rows = rows.filter(function (x) { return x[2].text && x[2].text.length; });
    }
    box.append(el('div', 'tp-head', el('h3', 'tp-lab', 'Readings'), rows.length ? link('Full text →', full) : null));
    if (rows.length) {
      box.append(el('div', '', rows.map(function (x) {
        var b = x[2], name = b.intro.replace(/^(A|The) reading from (the )?|^From the (holy )?Gospel (according to )?/i, '').replace(/^(First |Second )?Book of (the Prophet )?/i, '$1').replace(/^(First |Second |Third )?Letter of (St\.|Saint) (Paul to the )?/i, '$1');
        return link([el('b', '', x[0]), el('span', '', [name, b.ref].filter(Boolean).join(' '))], full + '#' + x[1], 'rd');
      })), el('p', 'tp-note', 'From Vatican News, Word of the Day'));
    } else box.append(el('p', 'tp-note', us
      ? 'The Church in the United States keeps this day differently from the calendar Vatican News follows. The US readings are at USCCB.'
      : 'The readings for this day aren’t saved here. These links open them.'));
    box.append(el('div', 'tp-links', link('USCCB readings ↗', usccb), us ? null : link('Vatican News ↗', vatican)));
    return box;
  }

  // ---- Roman Martyrology ----
  var norm = function (s) { return s.toLowerCase().replace(/[^a-z]+/g, ' ').trim().replace(/^the /, '').replace(/\blord s resurrection\b/g, 'resurrection of the lord'); };
  var martOpen = false;
  function martyrologyBlock(d) {
    var md = d.slice(5), det = el('details', 'tp-mart'), body = el('div'), filled = false;
    det.append(el('summary', '', el('span', 'tp-lab', 'Roman Martyrology'), 'Saints remembered ' + (d === today ? 'today' : 'this day')), body);
    function fill() {
      if (filled) return; filled = true;
      body.append(el('p', 'tp-note', 'Loading…'));
      Promise.all([load('m' + md.slice(0, 2), MART + 'data/' + md.slice(0, 2) + '.json'), load('moveable', MART + 'data/moveable.json')]).then(function (res) {
        var day = res[0] && res[0][md], main = (calendar[d] || [])[0], n = main ? norm(main[1]) : '';
        body.textContent = '';
        if (day) {
          var mov = (res[1] || []).filter(function (f) { var m = norm(f.t); return m && n && (m === n || (Math.min(m.length, n.length) >= 12 && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0))); });
          body.append(el('ul', '', mov.map(function (f) { return [f.t, f.b]; }).concat(day.e).map(function (x) {
            return el('li', '', x[1] ? el('details', '', el('summary', '', x[0]), el('p', '', x[1])) : x[0]);
          })));
        } else { filled = false; body.append(el('p', 'tp-note', 'The entries could not be loaded here.')); }
        body.append(el('p', '', link('This day in the Roman Martyrology ↗', MART + '#' + md)));
      });
    }
    det.addEventListener('toggle', function () { martOpen = det.open; if (det.open) fill(); });
    if (martOpen) { det.open = true; fill(); }
    return det;
  }

  // ---- Brief card: today only ----
  var open = false;
  function brief(rows) { // the Ordo's sentences, cut down to the choice each one leaves
    var get = {}; rows.forEach(function (x) { get[x[0]] = x[1]; });
    var yes = function (t) { return /^(Funeral Masses are allowed|Allowed)/.test(t) ? 'Allowed' : /^Only for a real need/.test(t) ? 'Only for a real need' : /^Only for a serious/.test(t) ? 'Only with the bishop’s permission' : /, except the ritual/.test(t) ? 'Only the day’s own rite' : 'Not allowed'; };
    var pf = (get.Preface || '').replace(/^No particular preface is assigned.*/, 'Your choice; none is assigned').replace(/ Eucharistic Prayer IV.*/, '').replace(/^Your choice: (.)/, function (_, c) { return c.toUpperCase(); }).replace(/\.$/, '');
    return [['Color', get.Color.replace(/ for the weekday\. If you keep an optional memorial instead: /, '; or, for an optional memorial, ').replace(/\.$/, '')], /^(There is no Mass|Only two)/.test(get.Mass) ? ['Mass', get.Mass.split('. ')[0].replace(/\.$/, '')] : null, pf ? ['Preface', pf] : null,
      ['Ritual Masses', yes(get['Ritual Masses'])], ['Votive Masses', yes(get['Votive Masses'])], ['Funeral Mass', yes(get.Funerals)],
      get['Also today'] ? ['Also today', get['Also today']] : null, get['This evening'] ? ['This evening', get['This evening']] : null].filter(Boolean);
  }
  function drawBrief() {
    var d = today, list = I.forDay(d).filter(function (x) { return x.kind === 'Plenary'; }), rows = ordo[d], read = readingBlock(d);
    var links = read.querySelector('.tp-links'); if (read.querySelector('.rd')) links.remove(); else [].slice.call(links.children, 1).forEach(function (a) { a.remove(); });
    var note = read.querySelector('.tp-note'); if (note) note.remove();
    var ind = el('div', 'tp-ind' + (list.length ? ' has' : ''), el('p', 'tp-lab', 'Indulgences'), el('h3', '', list.length ? 'Plenary indulgence today' : 'No special plenary indulgence today'),
      list.length ? el('ul', 'works', list.map(function (x) { return el('li', '', work(x.work)); })) : el('p', '', 'Any day: half an hour of adoration or Scripture, the Way of the Cross, or the Rosary in church, as a family or with others.'),
      el('p', 'tp-note', 'Under the usual conditions.'));
    var more = button('See the full day and week', function () { open = true; week = 0; sel = today; draw(); root.querySelector('.tp-close').focus({ preventScroll: true }); }, 'tp-all tp-more');
    more.setAttribute('aria-expanded', 'false');
    root.replaceChildren(el('div', 'tp-brief' + (rows ? '' : ' two'), el('div', 'tp-b1', feastBlock(d), read), el('div', 'tp-b1', ind, popeBlock(d)),
      rows ? el('div', 'tp-ordo', el('h3', 'tp-lab', 'Celebrating Mass'), tagRow(d), el('dl', '', brief(rows).map(function (x) { return el('div', '', el('dt', '', x[0]), el('dd', '', x[1])); }))) : null), more);
  }
  function shut() { open = false; week = 0; sel = today; draw(); root.querySelector('.tp-more').focus({ preventScroll: true }); root.scrollIntoView({ block: 'nearest' }); }

  // ---- Full panel ----
  function pick(d, focus) { sel = d; draw(); if (focus) root.querySelector('.tp-tabs [aria-pressed="true"]').focus({ preventScroll: true }); }
  function go(n, label) {
    week = n; sel = add(today, week * 7);
    loadYears().then(function () { draw(); var b = root.querySelector('[aria-label="' + label + '"]') || root.querySelector('.tp-week button'); b.focus({ preventScroll: true }); });
  }
  function draw() {
    if (!open) return drawBrief();
    var days = [0, 1, 2, 3, 4, 5, 6].map(function (k) { return add(today, week * 7 + k); }), short = { month: 'short', day: 'numeric' };
    var old = root.querySelector('.tp-tabs'), left = old ? old.scrollLeft : 0, sameWeek = old && old.dataset.week === String(week);
    var tabs = el('div', 'tp-tabs', days.map(function (d) {
      var l = calendar[d], t = tabLabel(l), b = button('', function () { pick(d, true); });
      b.setAttribute('aria-pressed', String(d === sel));
      if (d === today) b.setAttribute('aria-current', 'date');
      b.append(el('span', 'd', l && l[0][2] ? dot(l[0][2]) : null, d === today ? 'Today' : fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })), el('span', 'n' + (t[1] ? ' lo' : ''), t[0]));
      if (plenary(d)) b.append(el('span', 'tp-chip P', 'Plenary'));
      return b;
    }));
    tabs.dataset.week = week; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Choose a day');
    root.replaceChildren(
      el('div', 'tp-bar', el('p', 'tp-lab', sel === today ? 'Today' : 'The day'),
        el('div', 'tp-week', button('‹ Previous', function () { go(week - 1, 'Previous week'); }, '', 'Previous week'),
          el('span', '', fmt(days[0], short) + ' – ' + fmt(days[6], short)),
          button('Next ›', function () { go(week + 1, 'Next week'); }, '', 'Next week'),
          week || sel !== today ? button('Today', function () { go(0, 'Next week'); }, '', 'Back to today') : null,
          (function () { var b = button('Show less', shut, 'tp-close'); b.setAttribute('aria-expanded', 'true'); return b; })())),
      tabs, el('div', 'tp-day', feastBlock(sel), el('div', 'tp-side', indulgenceBlock(sel), popeBlock(sel)), readingBlock(sel), ordoBlock(sel) || '', martyrologyBlock(sel)));
    if (sameWeek) tabs.scrollLeft = left;
  }

  loadYears().then(draw);
  load('readings', '/data/readings.json').then(function (d) { if (d) { readings = d; loadYears().then(draw); } });
  load('ordo', '/data/ordo.json').then(function (d) { if (d) { ordo = d; loadYears().then(draw); } });
  load('notes', '/data/ordo-notes.json').then(function (d) { if (d) { notes = d; loadYears().then(draw); } });
  // A page left open overnight moves on to the new day.
  document.addEventListener('visibilitychange', function () {
    var n = iso(new Date());
    if (!document.hidden && n !== today) { today = sel = n; week = 0; store.readings = null; loadYears().then(draw); load('readings', '/data/readings.json').then(function (d) { if (d) { readings = d; draw(); } }); }
  });
})();
