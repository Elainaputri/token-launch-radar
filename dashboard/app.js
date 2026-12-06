// Token Radar's page: the ranked board, the filters and the detail view.
// It reads window.RADAR, written beside dashboard/ by main.ts, and renders every figure from it.
// No framework and no network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !DATA.rows) {
    app.textContent = 'No radar data: data.js is missing beside this page.';
    app.setAttribute('aria-busy', 'false');
    return;
  }

  var state = { q: '', category: 'all', chain: 'all', tvl: 'all', conf: 'all', sort: 'implied', dir: -1, tab: 'pre', selected: null };
  var bySlug = {};
  DATA.rows.forEach(function (r) { bySlug[r.slug] = r; });
  var refs = {};

  // ---------------------------------------------------------------- formatting

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtExact(n) {
    return n === null || n === undefined || !isFinite(n) ? 'n/a' : '$' + Math.round(n).toLocaleString('en-US');
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.round(d) + 'd';
  }
  function fmtMult(n) { return 'x' + Number(n).toFixed(3); }

  // ---------------------------------------------------------------- DOM

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  function frag(children) {
    var f = document.createDocumentFragment();
    children.forEach(function (c) { if (c) f.appendChild(c); });
    return f;
  }

  // ---------------------------------------------------------------- state in the URL hash

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    ['q', 'category', 'chain', 'tvl', 'conf', 'sort', 'tab'].forEach(function (k) { if (p.get(k)) state[k] = p.get(k); });
    if (p.get('dir')) state.dir = Number(p.get('dir')) < 0 ? -1 : 1;
    if (p.get('p')) state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    ['category', 'chain', 'tvl', 'conf'].forEach(function (k) { if (state[k] !== 'all') p.set(k, state[k]); });
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.dir !== -1) p.set('dir', String(state.dir));
    if (state.tab !== 'pre') p.set('tab', state.tab);
    if (state.selected) p.set('p', state.selected);
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  // ---------------------------------------------------------------- filtering and sorting

  function inTvl(t) {
    if (state.tvl === 'lt25') return t < 25e6;
    if (state.tvl === '25to100') return t >= 25e6 && t < 100e6;
    if (state.tvl === '100to1b') return t >= 100e6 && t < 1e9;
    if (state.tvl === 'gte1b') return t >= 1e9;
    return true;
  }
  function inConf(c) {
    if (state.conf === 'hi') return c >= 70;
    if (state.conf === 'mid') return c >= 50 && c < 70;
    if (state.conf === 'lo') return c < 50;
    return true;
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (!inTvl(r.tvl_usd) || !inConf(r.confidence)) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category || '', r.chains.join(' '), r.comparable_label].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sortValue(r, key) {
    if (key === 'name') return r.name.toLowerCase();
    if (key === 'rank') return r.rank;
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'growth') return r.change_7d === null ? -Infinity : r.change_7d;
    if (key === 'age') return r.age_days === null ? Infinity : r.age_days;
    if (key === 'conf') return r.confidence;
    if (key === 'ratio') return r.comparable_ratio;
    if (key === 'effort') return r.effort;
    return r.implied_value_usd;
  }
  function liveFiltered() {
    var q = state.q.trim().toLowerCase();
    return DATA.live.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (!inTvl(r.tvl_usd)) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category || '', r.chains.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sorted(list) {
    return list.slice().sort(function (a, b) {
      var av = sortValue(a, state.sort);
      var bv = sortValue(b, state.sort);
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.rank - b.rank;
    });
  }

  // ---------------------------------------------------------------- header, summary, controls

  var RADAR_MARK = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="#2a3a4f"/><circle cx="16" cy="16" r="8" fill="none" stroke="#1d2836"/><path d="M16 16 L26.5 10.5" stroke="#5eead4" stroke-width="1.6"/><circle cx="16" cy="16" r="1.6" fill="#5eead4"/><circle cx="22.5" cy="12.2" r="2" fill="#7dd3fc"/></svg>';

  function topbar() {
    return el('header', { class: 'topbar' },
      el('div', { class: 'brand' },
        el('span', { html: RADAR_MARK }),
        el('div', null,
          el('div', { class: 'brand-name', text: 'Token Radar' }),
          el('div', { class: 'brand-tag', text: 'pre-token launch intelligence' })
        )
      ),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Model ', el('b', { text: DATA.model.version })),
        el('span', null, el('b', { text: String(DATA.summary.board_size) }), ' ranked'),
        el('span', { class: 'pill', text: 'records no token only' })
      )
    );
  }

  function stat(label, value, note, small) {
    return el('div', { class: 'stat' },
      el('div', { class: 'stat-label', text: label }),
      el('div', { class: 'stat-value', style: small ? 'font-size:17px' : null, text: value }),
      el('div', { class: 'stat-note', html: note })
    );
  }
  function summaryCards() {
    var s = DATA.summary;
    return el('section', { class: 'summary', 'aria-label': 'Summary' },
      stat('Protocols ranked', String(s.board_size), '<b>' + s.watchlist_covered + '/' + s.watchlist_size + '</b> watchlist &middot; <b>' + s.early_size + '</b> early'),
      stat('Total implied value', fmtUsd(s.total_implied_usd), 'median <b>' + fmtUsd(s.median_implied_usd) + '</b>'),
      stat('Mean confidence', s.mean_confidence + '/100', 'pools: ' + s.pools.category + ' category &middot; ' + s.pools.family + ' family &middot; ' + s.pools.global + ' global'),
      stat('Top category', s.top_category, '<b>' + s.top_category_count + '</b> rows &middot; ' + fmtUsd(s.top_category_implied_usd), s.top_category.length > 14),
      stat('Comparables', String(s.live_size), 'token-bearing &middot; global <b>' + fmtMult(s.global_median) + '</b>')
    );
  }

  function option(value, label, current) {
    return el('option', { value: value, text: label, selected: value === current ? 'selected' : null });
  }
  function field(label, control, cls) {
    var lab = el('label', { text: label });
    if (control.id) lab.setAttribute('for', control.id);
    return el('div', { class: 'field' + (cls ? ' ' + cls : '') }, lab, control);
  }
  function poolKey(level, letter, label) {
    return el('span', { class: 'key' }, el('span', { class: 'pool ' + level }, el('b', { text: letter })), label);
  }
  function modelStrip() {
    var m = DATA.model;
    var s = DATA.summary;
    return el('div', { class: 'model-strip' },
      el('div', { class: 'ms-item wide' },
        el('b', { text: 'Model ' + m.version }),
        el('span', { class: 'formula-line', text: 'implied = TVL x comparable x size x growth x age x chains' })
      ),
      el('div', { class: 'ms-item' },
        el('b', { text: 'Pool' }),
        poolKey('category', 'C', 'category'),
        poolKey('family', 'F', 'family'),
        poolKey('global', 'G', 'market')
      ),
      el('div', { class: 'ms-item' },
        el('b', { text: 'Separated' }),
        el('span', { text: s.live_size + ' token-bearing comparables' })
      ),
      el('div', { class: 'ms-item' },
        el('b', { text: 'Confidence' }),
        el('span', { text: 'pool, sample, spread, fields' })
      )
    );
  }

  function controls() {
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); syncChips(); renderTable(); });

    var cat = el('select', { id: 'category', 'aria-label': 'Filter by category' }, el('option', { value: 'all', text: 'All categories' }),
      DATA.summary.categories.map(function (c) { return option(c.name, c.name + ' (' + c.count + ')', state.category); }));
    cat.addEventListener('change', function () { state.category = cat.value; writeHash(); syncChips(); renderTable(); });

    var chain = el('select', { id: 'chain', 'aria-label': 'Filter by chain' }, el('option', { value: 'all', text: 'All chains' }),
      DATA.summary.chains.map(function (c) { return option(c.name, c.name + ' (' + c.count + ')', state.chain); }));
    chain.addEventListener('change', function () { state.chain = chain.value; writeHash(); syncChips(); renderTable(); });

    var tvl = el('select', { id: 'tvl', 'aria-label': 'Filter by TVL' },
      option('all', 'Any TVL', state.tvl), option('lt25', 'Under $25M', state.tvl), option('25to100', '$25M to $100M', state.tvl),
      option('100to1b', '$100M to $1B', state.tvl), option('gte1b', '$1B and up', state.tvl));
    tvl.addEventListener('change', function () { state.tvl = tvl.value; writeHash(); syncChips(); renderTable(); });

    var conf = el('select', { id: 'conf', 'aria-label': 'Filter by confidence', disabled: state.tab === 'live' ? 'disabled' : null, title: state.tab === 'live' ? 'Confidence filters the pre-token board only' : null },
      option('all', 'Any confidence', state.conf), option('hi', 'High (70+)', state.conf), option('mid', 'Medium (50-69)', state.conf), option('lo', 'Low (under 50)', state.conf));
    conf.addEventListener('change', function () { state.conf = conf.value; writeHash(); syncChips(); renderTable(); });

    var sort = el('select', { id: 'sort', 'aria-label': 'Sort by' },
      option('implied', 'Implied value', state.sort), option('tvl', 'TVL', state.sort), option('growth', '7-day growth', state.sort),
      option('age', 'Age', state.sort), option('conf', 'Confidence', state.sort), option('ratio', 'Comparable multiple', state.sort),
      option('effort', 'Effort', state.sort), option('name', 'Name', state.sort));
    sort.addEventListener('change', function () { state.sort = sort.value; writeHash(); renderTable(); });

    var reset = el('button', { type: 'button', class: 'ghost', text: 'Reset' });
    reset.addEventListener('click', function () {
      state.q = ''; state.category = 'all'; state.chain = 'all'; state.tvl = 'all'; state.conf = 'all';
      writeHash(); renderShell(); renderTable();
    });

    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre' ? 'true' : 'false', text: 'Pre-token ' + DATA.rows.length });
    pre.addEventListener('click', function () { state.tab = 'pre'; writeHash(); renderShell(); renderTable(); });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Token trades ' + DATA.live.length });
    live.addEventListener('click', function () { state.tab = 'live'; writeHash(); renderShell(); renderTable(); });

    refs.showing = el('span', { class: 'showing' });
    return el('div', { class: 'controls' },
      field('Search', search, 'search'),
      field('Category', cat), field('Chain', chain), field('TVL', tvl), field('Confidence', conf), field('Sort', sort),
      el('div', { class: 'field' }, el('span', { text: 'Set' }), el('div', { class: 'tabs' }, pre, live)),
      el('div', { class: 'spacer' }),
      refs.showing,
      reset
    );
  }

  // ---------------------------------------------------------------- chips: what is filtering

  var CONF_LABEL = { hi: 'High 70+', mid: 'Medium 50-69', lo: 'Low under 50' };
  var TVL_LABEL = { lt25: 'Under $25M', '25to100': '$25M to $100M', '100to1b': '$100M to $1B', gte1b: '$1B and up' };
  function chip(label, value, clear) {
    var b = el('button', { type: 'button', 'aria-label': 'Clear ' + label, text: 'x' });
    b.addEventListener('click', clear);
    return el('span', { class: 'chip' }, label + ': ', el('b', { text: value }), b);
  }
  function syncChips() {
    if (!refs.chips) return;
    refs.chips.textContent = '';
    if (state.q) refs.chips.appendChild(chip('Search', state.q, function () { state.q = ''; writeHash(); renderShell(); renderTable(); }));
    if (state.category !== 'all') refs.chips.appendChild(chip('Category', state.category, function () { state.category = 'all'; writeHash(); renderShell(); renderTable(); }));
    if (state.chain !== 'all') refs.chips.appendChild(chip('Chain', state.chain, function () { state.chain = 'all'; writeHash(); renderShell(); renderTable(); }));
    if (state.tvl !== 'all') refs.chips.appendChild(chip('TVL', TVL_LABEL[state.tvl] || state.tvl, function () { state.tvl = 'all'; writeHash(); renderShell(); renderTable(); }));
    if (state.conf !== 'all') refs.chips.appendChild(chip('Confidence', CONF_LABEL[state.conf] || state.conf, function () { state.conf = 'all'; writeHash(); renderShell(); renderTable(); }));
  }

  // ---------------------------------------------------------------- the board table

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
        writeHash(); renderTable();
      } }, label, state.sort === key ? el('span', { class: 'arrow', text: state.dir < 0 ? 'v' : '^' }) : null)
    );
  }

  function boardTable() {
    var list = sorted(filtered());
    var body;
    if (list.length === 0) {
      body = el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches these filters' }),
        el('p', { text: 'Clear a filter or search for another name, category or chain.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.tvl = 'all'; state.conf = 'all'; writeHash(); renderShell(); renderTable(); } })
      );
      return el('div', { class: 'panel' }, body);
    }
    var maxHigh = list.reduce(function (m, r) { return Math.max(m, r.range_high_usd); }, 1);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var tr = el('tr', {
        'data-slug': r.slug,
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        'aria-label': r.name + ', rank ' + r.rank,
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'rank' }, el('b', { class: 'num', text: String(r.rank) })),
        el('td', null, el('div', { class: 'proto' },
          el('b', { text: r.name }),
          r.parent_hint ? el('span', { class: 'hint', title: r.parent_hint.reason, text: 'parent token?' }) : null,
          el('span', { text: (r.category || 'Other') + ' \u00b7 ' + (r.chains.length ? r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') : 'no chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('span', { class: 'cmp' }, poolBadge(r), el('span', { class: 'num', text: fmtMult(r.comparable_ratio) }))),
        el('td', null, el('div', { class: 'conf' },
          el('span', { class: 'meter' + (r.confidence < 50 ? ' warm' : ''), title: 'Confidence ' + r.confidence + '/100: pool level, sample size, spread and missing fields' }, el('i', { style: 'width:' + r.confidence + '%' })),
          el('span', { class: 'num', text: String(r.confidence) })
        )),
        el('td', null, el('div', { class: 'implied' },
          rangeBar(r, maxHigh),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, effortBadge(r.effort))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            sortHeader('rank', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'), sortHeader('growth', '7d'),
            sortHeader('age', 'Age'), sortHeader('ratio', 'Cmp'), sortHeader('conf', 'Conf'), sortHeader('implied', 'Implied value'), sortHeader('effort', 'Effort')
          )),
          tbody
        )
      )
    );
  }

  function poolBadge(r) {
    var letter = r.comparable_level === 'category' ? 'C' : r.comparable_level === 'family' ? 'F' : 'G';
    return el('span', { class: 'pool ' + r.comparable_level, title: 'Pool: ' + r.comparable_label },
      el('b', { text: letter }),
      el('span', { text: String(r.comparable_n) })
    );
  }

  function rangeBar(r, maxHigh) {
    var left = Math.max(0, (r.range_low_usd / maxHigh) * 100);
    var right = Math.min(100, (r.range_high_usd / maxHigh) * 100);
    var mark = Math.min(100, Math.max(0, (r.implied_value_usd / maxHigh) * 100));
    return el('span', { class: 'rangebar', 'aria-hidden': 'true' },
      el('i', { class: 'span', style: 'left:' + left + '%;width:' + Math.max(2, right - left) + '%' }),
      el('i', { class: 'mark', style: 'left:' + mark + '%' })
    );
  }

  function effortBadge(score) {
    var bars = [];
    for (var i = 1; i <= 5; i++) bars.push(el('i', { class: i <= score ? 'on' : null }));
    return el('span', { class: 'effort', title: 'Effort score ' + score + ' of 5' }, bars, el('span', { text: score + '/5' }));
  }

  // ---------------------------------------------------------------- the live-token table

  function liveTable() {
    var tbody = el('tbody');
    var list = liveFiltered();
    list.forEach(function (r, i) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'rank' }, el('b', { class: 'num', text: String(i + 1) })),
        el('td', null, el('div', { class: 'proto' }, el('b', { text: r.name }), el('span', { text: (r.category || 'Other') + ' on ' + (r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.ratio === null ? 'n/a' : fmtMult(r.ratio) }),
        el('td', null, el('span', { class: 'pill', text: 'token trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'These protocols already record a token: their market cap is the market\'s own figure, not the model\'s. Their multiples are what the board\'s comparables are drawn from. ' + list.length + ' of ' + DATA.live.length + ' shown.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: '#' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }),
            el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap/TVL' }), el('th', { scope: 'col', text: 'Status' })
          )),
          tbody
        )
      )
    );
  }

  // ---------------------------------------------------------------- detail view

  var drawer = null;
  var backdrop = null;

  function openDetail(slug) {
    var r = bySlug[slug];
    if (!r) return;
    removeDrawer();
    state.selected = slug;
    writeHash();
    renderTable();
    backdrop = el('div', { class: 'backdrop', onclick: closeDetail });
    drawer = el('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'detail-title', tabindex: '-1' }, detailHead(r), detailBody(r));
    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);
    drawer.focus();
  }
  function removeDrawer() {
    if (backdrop) backdrop.remove();
    if (drawer) drawer.remove();
    backdrop = null;
    drawer = null;
  }
  function closeDetail() {
    var slug = state.selected;
    removeDrawer();
    if (slug) {
      state.selected = null;
      writeHash();
      renderTable();
      var row = document.querySelector('tr[data-slug="' + slug + '"]');
      if (row) row.focus();
    }
  }

  function detailHead(r) {
    return el('div', { class: 'drawer-head' },
      el('div', null,
        el('span', { class: 'rank-badge', text: 'Rank ' + r.rank + ' of ' + DATA.summary.board_size }),
        el('h2', { id: 'detail-title', text: r.name }),
        el('p', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains.length ? r.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', text: 'Close', onclick: closeDetail })
    );
  }

  function detailBody(r) {
    return el('div', { class: 'drawer-body' },
      el('div', { class: 'hero' },
        el('div', null,
          el('div', { class: 'sub', text: 'Implied value' }),
          el('div', { class: 'big num', text: fmtExact(r.implied_value_usd) }),
          el('div', { class: 'range' }, 'P25-P75 ', el('b', { text: fmtExact(r.range_low_usd) }), ' to ', el('b', { text: fmtExact(r.range_high_usd) }))
        ),
        el('div', { class: 'conf-badge' },
          el('div', { class: 'n num', text: String(r.confidence) }),
          el('div', { class: 'l', text: 'confidence / 100' })
        )
      ),
      whySection(r),
      el('div', { class: 'detail-cols' },
        el('div', { class: 'detail-col' }, workingSection(r), peersSection(r)),
        el('div', { class: 'detail-col' }, planSection(r), confidenceSection(r), parentSection(r), effortSection(r))
      ),
      el('p', { class: 'disclaimer', html: 'The snapshot <b>records no token</b> for this protocol: that is its record, not proof it has none. The implied value is this entry\'s claim from the snapshot\'s figures, <b>not a price</b>, and it predicts neither whether nor when a token is issued.' })
    );
  }

  function whySection(r) {
    var n = DATA.summary.board_size;
    var above = r.rank - 1;
    var below = n - r.rank;
    var pct = Math.max(1, Math.round((100 * (n - r.rank + 1)) / n));
    var up = DATA.rows[r.rank - 2];
    var down = DATA.rows[r.rank];
    var neighbours = up && down
      ? ' It sits between <b>' + up.name + '</b> (' + fmtUsd(up.implied_value_usd) + ') and <b>' + down.name + '</b> (' + fmtUsd(down.implied_value_usd) + ').'
      : r.rank === 1
        ? ' It is the top of the board' + (down ? ', ahead of <b>' + down.name + '</b> (' + fmtUsd(down.implied_value_usd) + ').' : '.')
        : ' It is the last row of the board.';
    var html = 'Rank <b>' + r.rank + '</b> of ' + n + ': <b>' + above + '</b> above and <b>' + below + '</b> below, the <b>' + pct + 'th</b> percentile. ' +
      'Its multiple is <b>' + fmtMult(r.comparable_ratio) + '</b> from the <b>' + r.comparable_level + '</b> pool (' + r.comparable_label + '), ' +
      'applied to <b>' + fmtUsd(r.tvl_usd) + '</b> of TVL, a seven-day change of <b>' + fmtPct(r.change_7d) + '</b>, ' +
      '<b>' + (r.age_days === null ? 'an unlisted age' : r.age_days + ' days') + '</b> with no token, and <b>' + r.chains.length + '</b> chains.' + neighbours;
    return el('section', { class: 'section' }, el('h3', { text: 'Why this rank' }), el('p', { class: 'why', html: html }));
  }

  function parentSection(r) {
    if (!r.parent_hint) return null;
    return el('section', { class: 'section' },
      el('h3', { text: 'Possible parent token' }),
      el('div', { class: 'parent-box' },
        el('b', { text: 'Heuristic flag: ' + r.parent_hint.kind }),
        el('p', { text: r.parent_hint.reason + '.' }),
        el('p', { text: 'The snapshot still records no token for it, and the watchlist requires the row, so it stays on the board with a 12-point lower confidence. Treat this as a hint to check, never as a fact.' })
      )
    );
  }

  function confidenceSection(r) {
    var lines = [el('div', null, el('span', { text: 'starts at' }), el('span', { class: 'base', text: '92' }))];
    r.confidence_parts.forEach(function (part) {
      lines.push(el('div', null, el('span', { text: part.label }), el('span', { class: 'd', text: (part.delta > 0 ? '+' : '') + part.delta })));
    });
    lines.push(el('div', null, el('span', { text: 'confidence' }), el('span', { class: 'num', text: r.confidence + ' / 100' })));
    return el('section', { class: 'section' },
      el('h3', { text: 'Confidence: how the score was reached' }),
      el('div', { class: 'conf-list' }, lines)
    );
  }

  function workingSection(r) {
    var body = el('tbody');
    r.steps.forEach(function (s) {
      body.appendChild(el('tr', null,
        el('td', { class: 'num', text: String(s.n) }),
        el('td', { text: s.label }),
        el('td', { class: 'num', text: s.value }),
        el('td', { text: s.detail })
      ));
    });
    return el('section', { class: 'section' },
      el('h3', { text: 'The working, step by step' }),
      el('table', { class: 'step-table' }, body)
    );
  }

  function peersSection(r) {
    var body = el('tbody');
    r.peers.forEach(function (p) {
      body.appendChild(el('tr', null,
        el('td', null, el('b', { text: p.name }), p.symbol ? el('span', { class: 'dim', text: ' ' + p.symbol }) : null),
        el('td', { class: 'dim', text: p.category || 'Other' }),
        el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }),
        el('td', { class: 'num', text: fmtMult(p.ratio) }),
        el('td', null, el('span', { class: 'pool ' + (p.source === 'market' ? 'global' : p.source) }, el('b', { text: p.source === 'category' ? 'C' : p.source === 'family' ? 'F' : 'M' })))
      ));
    });
    return el('section', { class: 'section' },
      el('h3', { text: 'Peers: nearest by category or family, then by TVL' }),
      el('table', { class: 'peers' },
        el('thead', null, el('tr', null, el('th', { text: 'Protocol' }), el('th', { text: 'Category' }), el('th', { text: 'TVL' }), el('th', { text: 'Mcap' }), el('th', { text: 'Mcap/TVL' }), el('th', { text: 'Pool' }))),
        body
      ),
      el('p', { class: 'sub', text: 'A token that already trades is a market fact, so these set the multiple; they are never ranked on the board.' })
    );
  }

  function splitStep(text) {
    var m = /^(.*?)\s*Cost:\s*(.*?)\s*Time:\s*(.*?)\s*Risk:\s*(.*)$/.exec(text);
    if (!m) return { action: text, cost: null, time: null, risk: null };
    return { action: m[1], cost: m[2], time: m[3], risk: m[4] };
  }

  function planSection(r) {
    var items = r.farm_steps.map(function (text) {
      var s = splitStep(text);
      return el('li', null,
        el('div', null,
          el('div', { class: 'act', text: s.action }),
          el('div', { class: 'meta' },
            s.cost ? el('span', { class: 'tag cost', text: 'Cost ' + s.cost }) : null,
            s.time ? el('span', { class: 'tag time', text: 'Time ' + s.time }) : null,
            s.risk ? el('span', { class: 'tag risk', text: 'Risk ' + s.risk }) : null
          )
        )
      );
    });
    return el('section', { class: 'section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'plan' }, items)
    );
  }

  function effortSection(r) {
    return el('section', { class: 'section' },
      el('h3', { text: 'Effort and exposure' }),
      el('div', { class: 'effort-row' },
        el('div', { class: 'score num', text: String(r.effort) }, el('span', { text: '/ 5 effort' })),
        effortBadge(r.effort),
        el('span', { class: 'tag cost', text: 'Capital ~' + fmtExact(r.capital_usd) }),
        el('span', { class: 'tag time', text: 'Hold ' + r.hold_days + ' days' }),
        el('span', { class: 'tag', text: r.chains.length + ' chains' })
      ),
      el('div', { class: 'risks', style: 'margin-top:10px' }, r.risks.map(function (x) { return el('span', { class: 'tag risk', text: x }); }))
    );
  }

  // ---------------------------------------------------------------- model note and footer

  function modelNote() {
    var m = DATA.model;
    return el('details', { class: 'model-note' },
      el('summary', null, el('b', { text: 'How the implied value is computed' }), 'the same function scores every protocol; no name is special-cased'),
      el('div', { class: 'model-body' },
        el('div', { class: 'formula', text:
          'multiple = median(mcap/TVL of token-bearing peers, IQR-trimmed, shrunk to global)\n' +
          'implied  = round( TVL x multiple\n' +
          '                 x (TVL/100M)^' + m.size_elasticity + '\n' +
          '                 x (1 + ' + m.growth_weight + ' x tanh(clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_ceiling + ') / ' + m.growth_damping + '))\n' +
          '                 x (' + m.age_floor + ' + ' + m.age_range + ' x min(1, log1p(age)/log1p(' + m.age_full_days + ')))\n' +
          '                 x (1 + ' + m.chain_weight + ' x ln(chains)) )'
        }),
        el('div', { class: 'model-grid' },
          el('div', null, el('b', { text: 'Comparable multiple' }), el('span', { text: 'Token-bearing protocols of the same category, their market cap over TVL, outliers trimmed by IQR; a thin category borrows its family, then the whole market. The median is shrunk toward the global one by sample size.' })),
          el('div', null, el('b', { text: 'Documented adjustments' }), el('span', { text: 'Size damps the multiple with TVL; seven-day growth is tanh-damped; age is log-scaled from listed_at; chain spread is log-weighted and capped.' })),
          el('div', null, el('b', { text: 'Range and confidence' }), el('span', { text: 'The P25-P75 spread of the pool is applied around the multiple; confidence falls with fallback level, thin samples, wide spread and missing fields.' }))
        )
      )
    );
  }
  function footer() {
    return el('footer', { class: 'footer' },
      el('span', null, el('b', { text: 'Snapshot ' }), DATA.as_of + ' \\u00b7 ' + DATA.summary.board_size + ' ranked of ' + DATA.summary.live_size + ' token-bearing and the rest read'),
      el('span', null, el('b', { text: 'Wording: ' }), 'the snapshot says a protocol records no token; this page never says it has none'),
      el('span', null, el('b', { text: 'Claim: ' }), 'implied value is this entry\\u2019s own model, not a price and not a launch prediction')
    );
  }

  // ---------------------------------------------------------------- render

  function renderShell() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(topbar());
    shell.appendChild(summaryCards());
    refs.chips = el('div', { class: 'chips' });
    shell.appendChild(refs.chips);
    shell.appendChild(controls());
    shell.appendChild(modelStrip());
    refs.tableWrap = el('div');
    shell.appendChild(refs.tableWrap);
    shell.appendChild(modelNote());
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    syncChips();
  }
  function renderTable() {
    if (!refs.tableWrap) return;
    refs.tableWrap.textContent = '';
    refs.tableWrap.appendChild(state.tab === 'pre' ? boardTable() : liveTable());
    var n = state.tab === 'pre' ? filtered().length : liveFiltered().length;
    if (refs.showing) refs.showing.innerHTML = '<b>' + n + '</b> ' + (state.tab === 'pre' ? 'of ' + DATA.rows.length + ' protocols' : 'token-bearing protocols');
  }

  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.selected) closeDetail(); });
  readHash();
  renderShell();
  renderTable();
  if (state.selected && bySlug[state.selected]) openDetail(state.selected);
})();
