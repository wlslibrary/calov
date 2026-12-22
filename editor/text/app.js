(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const node = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const message = (id, text, level = '') => {
    const el = $(id);
    el.hidden = !text;
    el.textContent = text;
    el.dataset.level = level;
  };
  const volumes = new Map(), locations = new Map(), edits = new Map();
  const keys = ['volume', 'leaf', 'passage', 'baseLatin', 'baseEnglish', 'latin', 'english'];
  const equal = (a, b) => a === b || (!a && !b) || (a && b && keys.every(k => a[k] === b[k]));
  const same = (a, b) => a.size === b.size && [...a].every(([id, x]) => equal(x, b.get(id)));
  const pagePath = (v, p) => v.base + 'part-' + Math.floor((p.seq - 1) / v.chunkSize) + '.json';
  const at = (v, id) => (v.volume === 1 ? '/' : '/v' + String(v.volume).padStart(2, '0') + '/') + '#' + id;
  const count = (n, term) => n + ' ' + term + (n === 1 ? '' : 's');
  const size = text => new TextEncoder().encode(text).length;
  const when = value => {
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d.toLocaleString(undefined, {dateStyle:'medium',timeStyle:'short'}) : '';
  };
  let live, basis, current, chunk, reviewAction, busy = false, loading = false;
  const roles = {admin:'Administrator', publisher:'Publisher', editor:'Editor'};
  // Unsaved work stays in memory. Store a separate prior value for every edit
  // so refreshing a revision can't silently replace it.
  const changed = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(id => !equal(a.get(id), b.get(id)));
  const conflict = id => edits.has(id) && !equal(edits.get(id).prior, basis.rows.get(id));
  function proposed() {
    const out = new Map(basis.rows);
    for (const [id, edit] of edits) {
      if (edit.value) out.set(id, edit.value);
      else out.delete(id);
    }
    return out;
  }
  function sourceRows(source) {
    if (source?.format !== 1 || !Array.isArray(source.changes) || Object.keys(source).length !== 2)
      throw Error('Could not read the saved corrections. Contact the edition administrator.');
    const rows = new Map();
    for (const c of source.changes) {
      const where = locations.get(c?.passage);
      if (!where || where.v.volume !== c.volume || where.page.seq !== c.leaf ||
          !where.page.blocks.includes(c.passage) || rows.has(c.passage) ||
          Object.keys(c).length !== keys.length || keys.slice(3).some(k => typeof c[k] !== 'string'))
        throw Error('A correction has missing, duplicate or unexpected data. Check the edition with an administrator.');
      rows.set(c.passage, c);
    }
    return rows;
  }
  async function request(path, payload) {
    const options = {credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', redirect: 'error'};
    if (payload) {
      options.method = 'POST';
      options.headers = {'Content-Type':'application/json', 'X-Calov-Editor':'1'};
      if (basis) options.headers['X-Calov-Account'] = basis.email;
      options.body = JSON.stringify(payload);
    }
    const controller = new AbortController();
    options.signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), payload ? 90000 : 20000);
    try {
      const reply = await fetch(path, options);
      const data = await reply.json();
      if (!reply.ok) throw Error(data.error || 'Request failed. Retry after checking your access.');
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw Error('Request timed out. Check the current versions again.');
      if (error instanceof TypeError || error instanceof SyntaxError)
        throw Error('Unable to load the edition. Check your connection and sign-in.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  async function reader(payload) {
    const {version, source} = await request(payload ? '/editor/publish' : '/edition.json', payload);
    if (typeof version !== 'string' || !version) throw Error('Missing reader version. Refresh before continuing.');
    return {version, rows: sourceRows(source)};
  }
  async function draft(payload, path = '/editor/draft') {
    const {version, base, source, baseSource, saved, ready, pending, email, role, submitted} = await request(path, payload);
    if (typeof version !== 'string' || typeof base !== 'string' || !base ||
        !Object.hasOwn(roles,role) || typeof email !== 'string' || !email || typeof submitted !== 'string' ||
        typeof ready !== 'boolean' || typeof pending !== 'boolean')
      throw Error('Unable to verify the draft. Please refresh before continuing.');
    if (basis && email !== basis.email)
      throw Error('The signed-in account changed. Sign back in with your original account before continuing.');
    return {version, base, rows:sourceRows(source), before:baseSource ? sourceRows(baseSource) : null,
      saved, ready, pending, email, role, submitted};
  }
  function updateControls() {
    const waiting = loading || busy || !current;
    const locked = waiting || basis?.pending;
    $('save').disabled = locked || (!edits.size && !basis?.stale);
    const unavailable = waiting || !!edits.size || !basis?.version || basis.stale ||
      (!basis.pending && same(live.rows,basis.rows));
    $('publish').disabled = unavailable || basis.role === 'editor' || !basis.ready;
    $('submit').disabled = unavailable || basis.role !== 'editor' || basis.pending || !!basis.submitted;
    $('refresh').disabled = $('preview').disabled = waiting;
    $('volume').disabled = loading || busy;
    $('pick').disabled = waiting || !current.page.blocks.length;
    $('prev').disabled = waiting || current.page.seq <= 1;
    $('next').disabled = waiting || current.page.seq >= current.v.pages.length;
    $('latin').readOnly = $('english').readOnly = !!locked;
    $('reset').disabled = $('take').disabled = waiting || !edits.has(current.id);
    $('keep').disabled = locked || !conflict(current.id);
    const published = live?.rows.get(current?.id);
    $('restore').hidden = !published;
    $('restore').disabled = locked || !published ||
      ($('latin').value === published.latin && $('english').value === published.english);
    $('revert').disabled = locked || !current.block ||
      ($('latin').value === current.block.text && $('english').value === current.translation.text);
  }
  function setBusy(value) {
    busy = value;
    updateControls();
  }
  function status() {
    const pending = new Set(changed(basis.pending && basis.before ? basis.before : live.rows,basis.rows));
    const dirty = edits.size || basis.stale;
    const editor = basis.role === 'editor';
    const origin = basis.submitted ? 'Submitted for review · ' + when(basis.submitted) :
      basis.saved ? 'Draft saved privately · ' + when(basis.saved) : 'No saved draft';
    $('source').textContent = (edits.size ? count(edits.size, 'unsaved passage') + ' · ' : '') + origin;
    $('source').dataset.dirty = String(!!dirty);
    $('source').dataset.submitted = String(!!basis.submitted && !dirty);
    message('state', basis.pending ?
      (editor ? 'The administrator is publishing this draft. Refresh to check whether publication is complete.' :
      'Publication is unfinished. Choose Publish to review and resume this saved draft. Editing will reopen when it is complete.') :
      basis.stale ? 'The reader changed since this draft was saved. Compare the draft with the reader, resolve any conflicts and save again.' :
      basis.submitted && dirty ? 'Saving will withdraw the submitted draft. Submit the revised draft again when it is ready.' :
      !editor && !basis.ready ? 'You can save a private draft. Publishing is unavailable until an administrator connects the edition. Refresh to check again.' : '');
    const ids = new Set([...edits.keys(), ...pending]);
    $('draftCount').textContent = count(ids.size, 'passage');
    $('draftInfo').textContent = basis.pending ?
      (editor ? 'This draft is locked during publication.' : 'Review this draft and resume publication to finish updating the reader.') : dirty ?
      'Save your draft before leaving. Choose a passage below to review its wording.' :
      basis.submitted ? 'The administrator can review and publish this draft. Saving changes will withdraw it from review.' :
      editor && ids.size ? 'Submit the entire draft for review when all listed changes are ready.' :
      ids.size ? 'Your draft is private. Publishing will apply every change listed here.' :
      'Your text matches the live reader. New edits will appear here.';
    for (const [target, passages] of [['list',ids], ['readings',live.rows.keys()]]) {
      const list = $(target);
      list.replaceChildren();
      for (const id of passages) {
        const edit = target === 'list' && edits.get(id);
        const issue = edit && (conflict(id) ? 'Conflict' : edit.error ? 'Check text' : '');
        const label = target === 'list' ? issue || (edit ? 'Unsaved' : 'Saved') : '';
        const btn = node('button', id + (label ? ' · ' + label : ''));
        if (issue) btn.dataset.level = 'error';
        if (id === current?.id) btn.setAttribute('aria-current', 'true');
        btn.onclick = () => jump(id);
        list.append(btn);
      }
    }
    $('published').hidden = !live.rows.size;
    updateControls();
  }

  // Show the entire before and after readings. Mark the shortest single
  // span covering all edits, without splitting a Unicode code point.
  function diff(container, language, a, b, oldTitle, newTitle) {
    if (a === b) return;
    const left = Array.from(a), right = Array.from(b);
    const shortest = Math.min(left.length, right.length);
    let i = 0, j = 0;
    while (i < shortest && left[i] === right[i]) i++;
    while (i + j < shortest && left[left.length - 1 - j] === right[right.length - 1 - j]) j++;
    const section = document.createElement('div');
    section.className = 'diff';
    section.append(node('h3', language === 'la' ? 'Latin' : 'English'));
    for (const [text, title, tag] of [[left, oldTitle, 'del'], [right, newTitle, 'ins']]) {
      const line = document.createElement('p');
      line.lang = language;
      line.append(text.slice(0, i).join(''), node(tag, text.slice(i, text.length - j).join('')),
                  text.slice(text.length - j).join(''));
      section.append(node('b', title), line);
    }
    container.append(section);
  }
  function compare(container, one, two, oldTitle, newTitle) {
    const base = one || two;
    diff(container, 'la', one?.latin ?? base.baseLatin, two?.latin ?? base.baseLatin, oldTitle, newTitle);
    diff(container, 'en', one?.english ?? base.baseEnglish, two?.english ?? base.baseEnglish, oldTitle, newTitle);
  }
  function reviewChanges(before, after, left, right, selected) {
    const ids = changed(before, after).filter(id => !selected || id === selected);
    const comparison = $('comparison');
    comparison.replaceChildren();
    for (const id of ids) {
      const original = before.get(id), next = after.get(id);
      const {v, page} = locations.get(id);
      const group = document.createElement('details');
      group.open = ids.length <= 3;
      const verb = !next ? 'Restore' : original ? 'Revise' : 'Add';
      group.append(node('summary', verb + ' · Volume ' + v.roman + ' · Leaf ' + page.seq + ' · ' + id));
      compare(group, original, next, left, right);
      comparison.append(group);
    }
    return ids.length;
  }

  function reflect() {
    const {id, block, translation} = current;
    if (block) {
      const edit = edits.get(id);
      const isConflict = conflict(id);
      message('invalid', edit?.error || '');
      for (const field of ['latin', 'english']) $(field).setAttribute('aria-invalid', String(!!edit?.error));
      $('conflict').hidden = !isConflict;
      $('theirs').replaceChildren();
      const newer = basis.stale ? 'Live reader' : 'Saved draft';
      $('take').textContent = 'Use ' + newer.toLowerCase();
      if (isConflict) compare($('theirs'), basis.rows.get(id), edit.value, newer, 'Your version');
      $('hint').textContent = edit ? 'Changes are in this tab. Compare both languages before saving.'
        : !equal(live.rows.get(id),basis.rows.get(id)) ? 'This passage is in your saved draft. Preview the difference against the reader.'
        : basis.rows.has(id) ? 'This reading is published. Restore the base text to propose undoing the correction.'
        : 'Make small wording changes. Preserve line breaks, printed numbers and linked references.';
    }
    status();
  }
  function fill() {
    const {block, translation, id} = current;
    if (block) {
      const c = edits.has(id) ? edits.get(id).value : basis.rows.get(id);
      $('latin').value = c?.latin ?? block.text;
      $('english').value = c?.english ?? translation.text;
    }
    reflect();
  }
  function editPassage() {
    const {block, translation, v, id} = current;
    const latin = $('latin').value, english = $('english').value;
    const baseLatin = block.text, baseEnglish = translation.text;
    const value = latin === baseLatin && english === baseEnglish ? null :
      {volume:v.volume, leaf:block.seq, passage:id, baseLatin, baseEnglish, latin, english};
    const prior = edits.has(id) ? edits.get(id).prior : basis.rows.get(id);
    message('notice', '');
    let error = '';
    if (value) {
      try { window.CalovCorrections.apply(block, translation, value); }
      catch (e) { error = e.message; }
    }
    if (equal(value, basis.rows.get(id))) edits.delete(id);
    else edits.set(id, {prior, value, error});
    reflect();
  }
  $('latin').oninput = $('english').oninput = editPassage;
  $('reset').onclick = $('take').onclick = () => { edits.delete(current.id); fill(); };
  $('keep').onclick = () => { edits.get(current.id).prior = basis.rows.get(current.id); reflect(); };
  $('restore').onclick = () => {
    const published = live.rows.get(current.id);
    $('latin').value = published.latin;
    $('english').value = published.english;
    editPassage();
  };
  $('revert').onclick = () => {
    $('latin').value = current.block.text;
    $('english').value = current.translation.text;
    editPassage();
  };

  function zoom(level) {
    $('viewer').dataset.zoom = level;
    $('zoomOut').disabled = level === 1;
    $('zoomIn').disabled = level === 5;
    if (level === 1) $('viewer').scrollTop = $('viewer').scrollLeft = 0;
  }
  $('zoomIn').onclick = () => zoom(Number($('viewer').dataset.zoom) + 1);
  $('zoomOut').onclick = () => zoom(Number($('viewer').dataset.zoom) - 1);
  $('fit').onclick = () => zoom(1);
  $('scan').onerror = () => { $('scan').hidden = true; $('unavailable').hidden = false; };
  function showPage(v, page, id, items, translations) {
    const block = items.find(b => b.id === id) || items.find(b => b.part === 'body') || items[0];
    const translation = block && translations.find(t => t.ids[0] === block.id);
    if (items.length !== page.blocks.length || items.some((b, i) => b.id !== page.blocks[i]) ||
        (block && (!translation || translation.seq !== page.seq || block.volume !== v.volume)))
      throw Error('The passage and its translation do not match this leaf. Reload the editor.');
    const newLeaf = page !== current?.page;
    id = block?.id || page.id;
    current = {v, page, id, block, translation};
    $('volume').value = v.volume;
    $('leaf').value = page.seq;
    $('leaf').max = v.pages.length;
    $('total').textContent = 'of ' + v.pages.length;
    $('code').value = id;
    $('pick').replaceChildren();
    items.forEach((b, i) => {
      const excerpt = b.text.replace(/\s+/gu, ' ').slice(0, 85);
      $('pick').add(new Option((i + 1) + ' · ' + excerpt, b.id));
    });
    if (!block) $('pick').add(new Option('No transcription', id));
    $('pick').value = id;
    const caption = 'Volume ' + v.roman + ' · Leaf ' + page.seq + (page.printed ? ' · Printed ' + page.printed : '');
    if (newLeaf) {
      zoom(1);
      $('unavailable').hidden = true;
      $('scan').hidden = false;
      $('scan').alt = 'Facsimile of ' + caption;
      const url = '/media/v' + String(v.volume).padStart(2, '0') + '/' + String(page.seq).padStart(4, '0') + '/full.jpg';
      $('scanLink').href = $('scan').src = url;
      $('caption').textContent = caption;
    }
    $('identifier').textContent = id;
    $('context').textContent = [page.label, block?.role?.replaceAll('-', ' ')].filter(Boolean).join(' · ');
    $('position').textContent = caption;
    $('reader').href = at(v, id);
    $('empty').hidden = !!block;
    $('fields').hidden = !block;
    $('originalLatin').textContent = block?.text || '';
    $('originalEnglish').textContent = translation?.text || '';
    $('translator').textContent = translation?.note || '';
    $('base').open = false;
    const query = new URLSearchParams({volume:v.volume, passage:id});
    history.replaceState(null, '', '/editor/text/?' + query);
    fill();
  }
  async function visit(v, page, id) {
    if (loading || busy) return;
    if (!page || !v) return message('problem', 'Choose a leaf within the selected volume.');
    loading = true;
    updateControls();
    message('problem', '');
    $('passage').setAttribute('aria-busy','true');
    try {
      let items = [], translations = [];
      if (page.blocks.length) {
        const path = pagePath(v, page);
        if (chunk?.path !== path) chunk = {path, data:await request(path)};
        items = chunk.data.items.filter(b => b.seq === page.seq);
        translations = chunk.data.translations;
      }
      showPage(v, page, id, items, translations);
      $('retry').hidden = true;
    } catch (e) {
      chunk = null;
      message('problem', e.message);
      if (current) {
        $('volume').value = current.v.volume;
        $('leaf').value = current.page.seq;
        $('pick').value = current.id;
        $('code').value = current.id;
      }
      $('retry').hidden = false;
      $('retry').onclick = () => visit(v, page, id);
    } finally {
      loading = false;
      $('passage').removeAttribute('aria-busy');
      updateControls();
    }
  }
  async function jump(id) {
    const place = locations.get(id);
    if (!place) return message('problem', 'No passage or page matches that ID. Check the volume number and spelling.');
    await visit(place.v, place.page, id);
    $('passage').focus();
  }
  const opening = v => v.pages.find(page => page.blocks.length && String(page.printed) === '1')
    || v.pages.find(page => page.blocks.length) || v.pages[0];
  $('volume').onchange = () => {
    const v = volumes.get(Number($('volume').value));
    visit(v, opening(v));
  };
  $('jumpLeaf').onsubmit = e => {
    e.preventDefault();
    const v = volumes.get(Number($('volume').value));
    visit(v, v.pages[Number($('leaf').value) - 1]);
  };
  $('jumpId').onsubmit = e => { e.preventDefault(); jump($('code').value.trim().replace(/^#/, '')); };
  $('pick').onchange = () => visit(current.v, current.page, $('pick').value);
  $('prev').onclick = () => visit(current.v, current.v.pages[current.page.seq - 2]);
  $('next').onclick = () => visit(current.v, current.v.pages[current.page.seq]);

  function openDialog(title, summary, mode) {
    $('title').textContent = title;
    $('summary').textContent = summary;
    if (!mode) reviewAction = null;
    $('confirm').hidden = !mode;
    $('agree').checked = false;
    $('send').disabled = true;
    message('result', '');
    $('review').showModal();
    $('review').scrollTop = $('comparison').scrollTop = 0;
  }
  $('close').onclick = () => $('review').close();
  $('review').oncancel = e => { if ($('close').disabled) e.preventDefault(); };
  $('preview').onclick = () => {
    const editsHere = reviewChanges(live.rows, proposed(), 'Live reader', 'Your draft', current.id);
    openDialog('Preview · ' + current.id, editsHere ? 'Compare the complete readings for this passage.'
      : 'The text matches the live reader for this passage.');
  };

  // For a stale saved draft, replay just its edits onto the new edition.
  // Overlapping changes require a choice. Freshness is checked again by
  // the server on save and on publication.
  function adopt(next, record) {
    if (!record.version && (record.base !== next.version || !same(next.rows,record.rows)))
      throw Error('The reader changed while loading. Refresh to compare versions.');
    const stale = record.base !== next.version && !record.pending;
    if (stale && (!basis?.stale || record.version !== basis.version || next.version !== live.version)) {
      const before = record.before || next.rows;
      for (const id of changed(before, record.rows)) {
        if (edits.has(id) || equal(next.rows.get(id), record.rows.get(id))) continue;
        // A missing base snapshot is ambiguous, so require a manual comparison.
        const prior = record.before ? before.get(id) : {};
        edits.set(id, {prior, value:record.rows.get(id), error:''});
      }
    }
    live = next;
    basis = {...record, stale, rows: stale ? live.rows : record.rows};
    $('account').textContent = roles[basis.role] + ' · ' + basis.email;
    $('team').hidden = basis.role !== 'admin';
    $('submit').hidden = $('submitHelp').hidden = basis.role !== 'editor';
    $('publish').hidden = $('publishHelp').hidden = basis.role === 'editor';
    for (const [id,item] of edits) if (equal(item.value,basis.rows.get(id))) edits.delete(id);
    if (current) fill();
  }
  async function refresh() {
    const [next, record] = await Promise.all([reader(), draft()]);
    adopt(next, record);
  }
  function validate() {
    for (const [id,entry] of edits) {
      if (conflict(id) || entry.error)
        throw Error('Review ' + id + ' in the draft list before saving. ' +
          (conflict(id) ? 'Choose which reading to keep.' : entry.error));
    }
    const rows = proposed();
    // Restoring a deleted correction can change Map insertion order. Reuse
    // published rows (and order) so undoing all edits clears the draft.
    const order = new Set([...live.rows.keys(),...rows.keys()]);
    const changes = [...order].filter(id => rows.has(id)).map(id =>
      equal(rows.get(id),live.rows.get(id)) ? live.rows.get(id) : rows.get(id));
    const source = {format:1, changes};
    if (rows.size > 300 || size(JSON.stringify(source)) > 900000)
      throw Error('This draft exceeds the edition limit. Ask the administrator for a full rebuild.');
    return source;
  }
  async function sync(mode) {
    if (busy || loading || !current) return;
    setBusy(true);
    message('problem', '');
    message('notice', mode === 'save' ? 'Saving privately…' : 'Checking the latest draft and reader…');
    try {
      if (mode === 'save') {
        if (basis.pending || (!basis.stale && !edits.size)) throw Error('There are no new edits to save.');
        const source = validate();
        let saved;
        try {
          saved = await draft({base:live.version, version:basis.version, source});
          if (saved.base !== live.version || !same(saved.rows,proposed()))
            throw Error('The returned draft differs from your edits.');
        } catch (error) {
          try { await refresh(); } catch { /* Keep this tab's edits. */ }
          throw Error(error.message + ' Check your draft before trying again.');
        }
        adopt(live, saved);
        message('notice', !basis.version ? 'Draft cleared. The reader is unchanged.' :
          basis.role === 'editor' ? 'Draft saved privately. Submit it for review when all changes are ready.' :
          'Draft saved privately. You can return later or review it for publication.');
      } else {
        const expected = {base:live.version,version:basis.version};
        await refresh();
        message('notice','');
        if (mode === 'publish' || mode === 'submit') {
          if (live.version !== expected.base || basis.version !== expected.version)
            throw Error('The draft or reader changed. Check the latest readings before continuing.');
          presentReview(mode);
        }
      }
    } catch (e) {
      message('notice', '');
      message('problem', e.message);
    } finally {
      setBusy(false);
    }
  }
  $('refresh').onclick = () => sync('check');
  $('save').onclick = () => sync('save');
  $('publish').onclick = () => sync('publish');
  $('submit').onclick = () => sync('submit');

  function presentReview(mode) {
    const submitting = mode === 'submit';
    if (!basis.version || basis.stale || edits.size || (submitting ?
        basis.role !== 'editor' || basis.submitted || basis.pending :
        basis.role === 'editor' || !basis.ready))
      throw Error('Check your role and the current saved draft. Refresh before continuing.');
    const before = basis.pending && basis.before ? basis.before : live.rows;
    const ids = changed(before, basis.rows);
    if (!ids.length && !basis.pending) throw Error('The reader already matches your draft.');
    const files = new Set();
    for (const id of ids) {
      const a = before.get(id), b = basis.rows.get(id);
      if (a && b && (a.baseEnglish !== b.baseEnglish || a.baseLatin !== b.baseLatin))
        throw Error('The base text changed for ' + id + '. Ask an administrator to review this passage.');
      const {v, page} = locations.get(id);
      if (b) files.add(pagePath(v, page));
    }
    if (files.size > 15) throw Error('The changes span too many sections. Save a smaller batch.');
    reviewChanges(before, basis.rows, basis.pending ? 'Before publication' : 'Live reader', 'Saved draft');
    reviewAction = {mode, pair:{version:basis.version, base:basis.pending ? basis.base : live.version}};
    $('send').textContent = submitting ? 'Submit for review' : basis.pending ? 'Resume publication' : 'Publish corrections';
    $('consequence').textContent = submitting ? 'The administrator can review and publish these changes.' :
      'Publishing makes the original and corrected passages public.';
    $('agreement').textContent = submitting ? 'I reviewed all changes and am ready to submit this draft.' :
      'I reviewed all changes and approve them for publication.';
    openDialog($('send').textContent,
      (ids.length ? count(ids.length,'changed passage') + ' across the edition. ' : '') +
      (submitting ? 'Check every change. Submitting leaves the public reader unchanged.' :
       basis.pending ? 'Review this saved draft to finish publication.' :
       'Check every change. Publishing saves the corrections to the public source record and updates the public reader.'), mode);
  }
  $('agree').onchange = () => { $('send').disabled = !$('agree').checked; };
  $('send').onclick = async () => {
    if (!reviewAction || !$('agree').checked || busy || edits.size) return;
    const {mode, pair} = reviewAction;
    const submitting = mode === 'submit';
    setBusy(true);
    $('close').disabled = $('agree').disabled = $('send').disabled = true;
    message('result', submitting ? 'Submitting for review…' : 'Publishing and rebuilding the reader…');
    try {
      if (submitting) {
        const submitted = await draft(pair, '/editor/submit');
        if (!submitted.submitted || submitted.base !== pair.base || !same(submitted.rows, basis.rows))
          throw Error('Unable to verify the submitted changes.');
        adopt(live,submitted);
        $('review').close();
        message('notice', 'Submitted for review. The administrator can now review this draft. The reader is unchanged.');
        return;
      }
      const published = await reader(pair);
      if (!same(published.rows, basis.rows)) throw Error('The updated reader differs from your draft.');
      adopt(published,{version:'',base:published.version,rows:published.rows,ready:true,pending:false,
        email:basis.email,role:basis.role,submitted:''});
      $('review').close();
      message('notice', 'Published. Open or reload the reader to check the corrected text.');
      try { await refresh(); }
      catch { message('problem', 'Published successfully. Refresh to check for newer changes before editing.'); }
    } catch (e) {
      try { await refresh(); } catch { /* The saved draft and its identifiers are retained. */ }
      message('result', e.message + ' Close this dialog and refresh to check the draft status.', 'error');
      $('confirm').hidden = true;
    } finally {
      reviewAction = null;
      $('close').disabled = $('agree').disabled = false;
      setBusy(false);
    }
  };

  let historyPage = 0, hasOlder = null;
  const historyItems = [];
  function filterHistory() {
    if (hasOlder === null) return;
    const query = $('historyFilter').value.trim().toLowerCase();
    let matches = 0;
    for (const {item, fields} of historyItems) {
      item.hidden = !fields.includes(query);
      if (!item.hidden) matches++;
    }
    const total = historyItems.length;
    const result = !total ? (hasOlder ? 'No activity on these pages. Check older activity.' : 'No activity to show.') :
      !query ? total + (total === 1 ? ' event loaded.' : ' events loaded.') :
      matches ? 'Showing ' + matches + ' of ' + total + ' loaded.' :
      'No matches in loaded activity.' + (hasOlder ? ' Check older activity.' : '');
    message('historyMatches',result);
  }
  $('historyFilter').oninput = filterHistory;
  async function loadHistory(cursor = '') {
    const page = ++historyPage;
    $('more').hidden = true;
    message('auditState','Loading private history…');
    try {
      const reply = await request('/editor/audit' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
      if (page !== historyPage) return;
      const fragment = document.createDocumentFragment();
      const batch = [];
      for (const entry of reply.items) {
        const item = document.createElement('li');
        const head = document.createElement('div');
        head.className = 'bar';
        const time = node('time',when(entry.time));
        time.dateTime = entry.time;
        head.append(node('strong',entry.action),time);
        const publication = ['Started publication','Committed corrections','Published'].includes(entry.action);
        item.append(head,node('p',entry.owner && entry.actor !== entry.owner
          ? 'Editor · ' + entry.owner + (publication ? '  /  Publisher · ' : '  /  Reviewer · ') + entry.actor
          : publication ? 'Editor and publisher · ' + entry.actor : entry.actor));
        if (entry.startedBy && entry.startedBy !== entry.actor)
          item.append(node('small','Publication started by ' + entry.startedBy));
        if (publication && entry.draft) item.append(node('small','Correction reference · ' + entry.draft));
        const cases = document.createElement('div');
        cases.className = 'cases';
        for (const id of entry.passages || []) {
          if (!locations.has(id)) { cases.append(node('span',id+' ')); continue; }
          const btn = node('button',id);
          btn.onclick = () => { $('audit').close(); jump(id); };
          cases.append(btn);
        }
        item.append(cases);
        if (typeof entry.commit === 'string' && /^[a-f\d]{40}$/.test(entry.commit)) {
          const link = node('a','GitHub commit ' + entry.commit.slice(0,10) + ' ↗');
          link.href = 'https://github.com/wlslibrary/calov/commit/' + entry.commit;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          const revision = document.createElement('small');
          revision.append(link);
          item.append(revision);
        }
        const fields = [entry.actor,entry.owner,entry.startedBy,entry.draft,...(entry.passages || [])]
          .join('\n').toLowerCase();
        batch.push({item,fields});
        fragment.append(item);
      }
      $('events').append(fragment);
      historyItems.push(...batch);
      hasOlder = !!reply.cursor;
      filterHistory();
      message('auditState','');
      $('more').hidden = !hasOlder;
      $('more').textContent = 'Show older activity';
      $('more').onclick = () => loadHistory(reply.cursor);
    } catch (error) {
      if (page !== historyPage) return;
      message('auditState',error.message);
      $('more').hidden = false;
      $('more').textContent = 'Try again';
      $('more').onclick = () => loadHistory(cursor);
    }
  }
  $('history').onclick = () => {
    historyItems.length = 0;
    hasOlder = null;
    $('historyFilter').value = '';
    message('historyMatches','');
    $('events').replaceChildren();
    $('audit').showModal();
    $('audit').scrollTop = 0;
    loadHistory();
  };
  $('dismiss').onclick = () => $('audit').close();

  async function start() {
    $('retry').hidden = true;
    message('problem', '');
    message('notice', 'Loading the edition…');
    try {
      if (!window.CalovCorrections?.apply) throw Error('The text checker did not load. Reload the page to try again.');
      const catalog = await request('/editor/catalog.json');
      volumes.clear();
      locations.clear();
      $('volume').replaceChildren();
      for (const v of catalog) {
        if (!/^\/(?:v\d\d\/)?data\/[a-zA-Z0-9_-]+\/$/.test(v.base) || !v.pages.length || !(v.chunkSize > 0))
          throw Error('Invalid reader data path. Verify the current edition.');
        volumes.set(v.volume, v);
        $('volume').add(new Option('Volume ' + v.roman, v.volume));
        for (const page of v.pages) {
          for (const id of [page.id, ...page.blocks]) locations.set(id, {v, page});
        }
      }
      await refresh();
      $('work').hidden = false;
      const query = new URLSearchParams(location.search);
      const id = query.get('passage') || location.hash.slice(1);
      const where = locations.get(id);
      const v = where?.v || volumes.get(Number(query.get('volume'))) || catalog[0];
      const page = where?.page || v.pages[Number(query.get('leaf')) - 1] || opening(v);
      await visit(v, page, id);
      message('notice', '');
      if (current) {
        if (query.get('view') === 'history') $('history').click();
        if (id && !where) message('problem', 'That passage does not exist. Showing the first available text in this volume.');
      }
    } catch (e) {
      message('notice', '');
      message('problem', e.message);
      $('retry').hidden = false;
      $('retry').onclick = start;
    }
  }
  window.addEventListener('beforeunload', e => {
    if (!edits.size) return;
    e.preventDefault();
    e.returnValue = '';
  });
  start();
})();
