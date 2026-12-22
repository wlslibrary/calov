/* Review decisions are separate from text edits. Never persist a draft in browser storage. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const names = {open:'Open', 'in-progress':'In progress', resolved:'Resolved', deferred:'Deferred'};
  const roles = {admin:'Administrator', editor:'Editor', publisher:'Publisher'};
  const attribution = item => [item.actor ? 'Saved by ' + item.actor : 'Saved without a recorded account',
    new Date(item.updated).toLocaleString()].join(' · ');
  const decisionText = item => [names[item.status], attribution(item), item.note].filter(Boolean).join('\n');
  const roman = n => {
    let value = '';
    for (const [amount, digits] of [[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']]) {
      value += digits.repeat(Math.floor(n / amount));
      n %= amount;
    }
    return value;
  };
  const volumeNumbers = () => [...new Set(rows.map(r => r.vol))].sort((a,b) => a-b);
  const size = 12;
  const count = n => n.toLocaleString('en-US');
  const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const place = row => ['Volume ' + roman(row.vol), row.leaf && 'Leaf ' + row.leaf,
    row.printed && 'p. ' + row.printed].filter(Boolean).join(' · ');
  const filters = ['scope', 'vol', 'kind', 'status', 'query'];
  let rows = [], matches = [], saved, selected, position = 0;
  let previous = {}, busy = false, conflict = false, locked = false, history;
  const entry = row => Object.hasOwn(saved.items, row.id) ? saved.items[row.id] : undefined;
  const current = row => entry(row)?.fingerprint === row.fingerprint ? entry(row) : undefined;
  const status = row => current(row)?.status || 'open';
  const dirty = () => !!selected && (conflict || el('state').value !== status(selected) ||
    el('note').value !== (current(selected)?.note || ''));
  const canLeave = () => !busy && (!dirty() || window.confirm('Discard your unsaved decision and notes?'));
  const narrow = () => window.matchMedia?.('(max-width: 780px)').matches;
  const put = (parent, tag, text, css) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (css) node.className = css;
    parent.append(node);
    return node;
  };
  function tell(message = '', level = 'error') {
    el('feedback').textContent = message;
    el('feedback').dataset.level = level;
  }
  function link(id, path) {
    const node = el(id);
    node.hidden = true;
    node.removeAttribute('href');
    if (!path) return;
    try {
      const url = new URL(path, location.href);
      if (url.origin !== location.origin || !/^\/(?:v\d+\/)?$/.test(url.pathname)) return;
      node.href = url.href;
      node.hidden = false;
    } catch { /* A malformed link must not prevent review of the supplied evidence. */ }
  }
  function progress() {
    const table = el('breakdown');
    table.replaceChildren();
    const tally = (name, set) => {
      const tr = put(table, 'tr', '');
      put(tr, 'th', name).scope = 'row';
      const totals = {open:0, 'in-progress':0, deferred:0, resolved:0};
      for (const row of set) totals[status(row)]++;
      for (const value of Object.values(totals)) put(tr, 'td', count(value));
      return totals;
    };
    for (const n of volumeNumbers())
      tally('Volume ' + roman(n), rows.filter(r => r.vol === n));
    tally('Flagged cases', rows.filter(r => r.group === 'check'));
    tally('Routine checks', rows.filter(r => r.group === 'routine'));
    const totals = tally('All checks', rows);
    el('resolved').textContent = count(totals.resolved) + ' of ' + count(rows.length) + ' resolved';
    el('progress').max = rows.length || 1;
    el('progress').value = totals.resolved;
    el('totals').textContent = ['open','in-progress','deferred']
      .map(key => count(totals[key]) + ' ' + names[key].toLowerCase()).join(' · ');
    const earlier = Object.keys(saved.items).length - rows.filter(r => current(r)).length;
    el('earlier').hidden = !earlier;
    el('earlier').textContent = 'Saved decisions on changed or removed checks excluded from totals · ' + count(earlier);
  }
  function draftState() {
    const changed = dirty();
    el('dirty').dataset.dirty = String(changed);
    el('dirty').textContent = (changed ? 'Unsaved · ' : '') + count(el('note').value.length) + ' / 2,000';
    el('save').disabled = !changed || busy || conflict || locked;
  }
  function resetHistory() {
    const prior = selected && entry(selected)?.prior;
    history = {id:selected?.id, prior, seen:new Set()};
    el('caseHistory').hidden = !prior;
    el('previousDecisions').replaceChildren();
    el('historyStatus').textContent = '';
    const button = el('previousDecision');
    button.disabled = button.hidden = false;
    button.textContent = 'Show previous decision';
  }
  async function previousDecision() {
    const chain = history, button = el('previousDecision');
    if (!chain?.prior || button.disabled || locked) return;
    button.disabled = true;
    el('historyStatus').textContent = 'Loading earlier decision…';
    try {
      const query = new URLSearchParams({case:chain.id, before:chain.prior});
      const {item} = await getJSON('decisions?' + query);
      // Ignore a late reply after changing checks or saving a new version.
      if (chain !== history) return;
      if (!item || !Object.hasOwn(names,item.status) || typeof item.note !== 'string') throw Error();
      const row = put(el('previousDecisions'), 'li', '');
      put(row, 'strong', names[item.status]);
      put(row, 'span', attribution(item));
      if (item.fingerprint !== selected.fingerprint) put(row, 'em', 'Based on earlier evidence');
      if (item.note) put(row, 'p', item.note);
      chain.seen.add(chain.prior);
      chain.prior = item.prior;
      button.hidden = !chain.prior || chain.seen.has(chain.prior);
      button.textContent = 'Show older decision';
      el('historyStatus').textContent = button.hidden ? 'Beginning of recorded history' : '';
    } catch {
      if (chain !== history) return;
      el('historyStatus').textContent = 'Could not load the earlier decision. Your note is unchanged.';
      button.textContent = 'Retry previous decision';
    } finally {
      if (chain === history) button.disabled = false;
    }
  }
  function refreshQueue() {
    const list = el('items');
    const page = Math.floor(position / size);
    list.replaceChildren();
    el('result').textContent = count(matches.length) + (matches.length === 1 ? ' check' : ' checks');
    el('where').textContent = matches.length ? 'Page ' + count(page + 1) + ' of ' + count(Math.ceil(matches.length / size)) : '';
    el('prev').disabled = page === 0;
    el('next').disabled = (page + 1) * size >= matches.length;
    for (const row of matches.slice(page * size, (page + 1) * size)) {
      const button = put(list, 'button', '');
      const meta = put(button, 'span', place(row), 'meta');
      put(meta, 'span', names[status(row)], 'label').dataset.state = status(row);
      put(button, 'span', row.title, 'short');
      if (row === selected) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => {
        if (row !== selected && !move(matches.indexOf(row))) return;
        if (narrow()) el('queue').open = false;
        el('case').focus();
      });
    }
    const active = list.querySelector('[aria-current]');
    if (active) {
      const box = active.getBoundingClientRect(), bounds = list.getBoundingClientRect();
      if (box.top < bounds.top) list.scrollTop += box.top - bounds.top;
      else if (box.bottom > bounds.bottom) list.scrollTop += box.bottom - bounds.bottom;
    }
  }
  function show(index) {
    position = index;
    selected = matches[index];
    conflict = false;
    el('conflict').hidden = true;
    el('case').hidden = !selected;
    el('empty').hidden = !!selected;
    resetHistory();
    refreshQueue();
    if (!selected) return;
    const row = selected;
    el('location').textContent = place(row);
    el('position').textContent = count(index + 1) + ' of ' + count(matches.length);
    el('back').disabled = index === 0;
    el('forward').disabled = index === matches.length - 1;
    el('subject').textContent = row.kind;
    el('reader-note').hidden = !row.note;
    el('title').textContent = row.title;
    el('evidence').replaceChildren();
    for (const text of row.details) put(el('evidence'), 'p', text);
    link('reader', row.url || (row.vol === 1 ? '/' : '/v' + String(row.vol).padStart(2, '0') + '/'));
    link('compare', row.other);
    const params = new URLSearchParams({volume:row.vol});
    if (row.anchor) params.set('passage', row.anchor);
    el('edit').href = '/editor/text/?' + params;
    el('source').textContent = [row.file, 'record ' + row.record, row.anchor].filter(Boolean).join(' · ');
    const prior = entry(row), valid = current(row);
    el('changed').hidden = !prior || !!valid;
    el('changed').textContent = prior && !valid
      ? 'The evidence changed. Review again before replacing the earlier decision.\n' +
        decisionText(prior) : '';
    el('state').value = status(row);
    el('note').value = valid?.note || '';
    el('updated').textContent = valid ? attribution(valid) : '';
    draftState();
  }
  function move(index) {
    if (!matches[index] || !canLeave()) return false;
    tell();
    show(index);
    return true;
  }
  function filter(keep = false) {
    const scope = el('scope').value, vol = el('vol').value;
    const kind = el('kind'), old = kind.value;
    const state = el('status').value, term = fold(el('query').value.trim());
    const base = rows.filter(r => (!vol || r.vol === +vol) &&
      (scope === 'all' || (scope === 'note' ? r.note : r.group === scope)));
    const counts = new Map();
    for (const row of base) counts.set(row.kind, (counts.get(row.kind) || 0) + 1);
    kind.replaceChildren(new Option('All subjects', ''));
    for (const subject of Array.from(counts.keys()).sort())
      kind.add(new Option(subject + ' (' + count(counts.get(subject)) + ')', subject));
    kind.value = counts.has(old) ? old : '';
    previous = Object.fromEntries(filters.map(id => [id, el(id).value]));
    matches = base.filter(r => (!kind.value || kind.value === r.kind) &&
      (!state || status(r) === state) && (!term || r.key.includes(term) ||
      fold(current(r)?.note || '').includes(term) || fold(entry(r)?.actor || '').includes(term)));
    const index = keep ? matches.indexOf(selected) : 0;
    show(index < 0 ? Math.max(0, Math.min(position, matches.length - 1)) : index);
  }
  function changeFilter(event) {
    if (!canLeave()) {
      for (const id of filters) el(id).value = previous[id];
      return;
    }
    if (event.target.id === 'reset') {
      for (const id of filters) el(id).value = id === 'scope' ? 'check' : '';
    }
    tell();
    filter();
  }
  async function getJSON(path, init) {
    const response = await fetch('/editor/' + path, {cache:'no-store', credentials:'same-origin',
      mode:'same-origin', redirect:'error', ...init});
    if (!response.ok) throw new Error('Review service unavailable', {cause:response.status});
    return response.json();
  }
  function decisions(data) {
    if (typeof data?.version !== 'string' || !data.items || typeof data.items !== 'object' || Array.isArray(data.items) ||
        typeof data.email !== 'string' || !data.email || !Object.hasOwn(roles,data.role))
      throw new Error('Unexpected decision file');
    if (saved && saved.email !== data.email) throw new Error('Account changed', {cause:403});
    el('email').textContent = data.email;
    el('role').textContent = roles[data.role];
    el('account').hidden = false;
    el('team').hidden = data.role !== 'admin';
    if (data.role === 'admin') el('team').href = '/editor/team/';
    else el('team').removeAttribute('href');
    return data;
  }
  function accountChanged() {
    locked = true;
    tell();
    el('team').hidden = el('account').hidden = true;
    el('team').removeAttribute('href');
    el('sessionWarning').hidden = false;
    el('state').disabled = el('note').readOnly = true;
  }
  async function load() {
    el('retry').hidden = true;
    tell('Loading checks and decisions…', 'ok');
    try {
      const [queue, data] = await Promise.all([getJSON('queue.json'), getJSON('decisions')]);
      saved = decisions(data);
      rows = queue.map(r => ({...r, key:fold([r.title, ...r.details, r.kind, place(r), r.file, r.anchor, r.id].join(' '))}));
      const numbers = volumeNumbers();
      el('vol').replaceChildren(new Option('All volumes', ''));
      for (const n of numbers) el('vol').add(new Option('Volume ' + roman(n), n));
      if (numbers.length) el('range').textContent = numbers.length === 1 ? 'Volume ' + roman(numbers[0])
        : 'Volumes ' + numbers.map(roman).join(', ');
      progress();
      filter();
      el('work').hidden = false;
      el('export').disabled = false;
      tell();
    } catch {
      tell('Unable to load the private review file. Check your connection and sign-in, then retry.');
      el('retry').hidden = false;
    }
  }
  async function save(event) {
    event.preventDefault();
    if (locked || busy || conflict || !dirty()) return;
    busy = true;
    el('fields').disabled = el('filters').disabled = el('export').disabled = true;
    const locationLabel = place(selected);
    const body = {version:saved.version, id:selected.id, fingerprint:selected.fingerprint,
      status:el('state').value, note:el('note').value};
    tell('Saving decision…', 'ok');
    try {
      const result = await getJSON('decisions', {method:'POST', body:JSON.stringify(body),
        headers:{'Content-Type':'application/json', 'X-Calov-Editor':'1','X-Calov-Account':saved.email}});
      saved = decisions(result);
      progress();
      filter(true);
      tell('Decision saved by ' + saved.email + ' for ' + locationLabel + '.', 'ok');
    } catch (error) {
      if (error.cause === 409) {
        try {
          saved = decisions(await getJSON('decisions'));
          conflict = true;
          progress();
          refreshQueue();
          resetHistory();
          const latest = entry(selected);
          el('updated').textContent = '';
          el('changed').hidden = true;
          el('latest').textContent = latest ? decisionText(latest)
            : 'No decision has been saved for this check.';
          el('conflict').hidden = false;
          tell('Your draft is intact. Compare it with the saved decision below before continuing.');
          el('keep').focus();
        } catch (updatedError) {
          if (updatedError.cause === 403) return accountChanged();
          tell('The review file changed. Your draft is intact. Retry when the connection returns.');
        }
      } else if (error.cause === 403) accountChanged();
      else {
        tell('Save failed. Your draft is intact. Check your connection and sign-in, then try again.');
      }
    } finally {
      busy = false;
      el('fields').disabled = false;
      el('filters').disabled = el('export').disabled = locked;
      draftState();
    }
  }
  function reconcile(keep) {
    const state = el('state').value, note = el('note').value;
    // A newly saved status may no longer satisfy the current filter. Keep
    // the original check selected until the draft is saved or discarded.
    if (keep) {
      show(position);
      el('state').value = state;
      el('note').value = note;
      draftState();
    } else filter(true);
    tell();
  }
  function download() {
    const file = new Blob([JSON.stringify({version:saved.version,items:saved.items}, null, 2) + '\n'], {type:'application/json'});
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Calov-Review-3-decisions-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    tell('Exported the last loaded decisions for all volumes. Unsaved changes stay here.', 'ok');
  }

  for (const [key, label] of Object.entries(names)) {
    el('state').add(new Option(label, key));
    el('status').add(new Option(label, key));
  }
  if (narrow()) el('queue').open = false;
  for (const id of filters) el(id).addEventListener(id === 'query' ? 'input' : 'change', changeFilter);
  el('reset').addEventListener('click', changeFilter);
  el('prev').addEventListener('click', () => move((Math.floor(position / size) - 1) * size));
  el('next').addEventListener('click', () => move((Math.floor(position / size) + 1) * size));
  el('back').addEventListener('click', () => move(position - 1));
  el('forward').addEventListener('click', () => move(position + 1));
  el('decision').addEventListener('submit', save);
  el('state').addEventListener('change', draftState);
  el('note').addEventListener('input', draftState);
  el('use').addEventListener('click', () => reconcile(false));
  el('keep').addEventListener('click', () => reconcile(true));
  el('previousDecision').addEventListener('click', previousDecision);
  el('export').addEventListener('click', download);
  el('retry').addEventListener('click', load);
  window.addEventListener('beforeunload', event => {
    if (busy || dirty()) { event.preventDefault(); event.returnValue = true; }
  });
  load();
})();
