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
  const shorten = s => s.slice(0, 10);
  let live, basis, current, chunk, remoteOK = false, busy = false, loading = false;
  let file, expected, publishPair;

  // Keep proposals in this tab. A published or fetched source is never mutated.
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
      throw Error('Unrecognized corrections file. Check its format before editing.');
    const rows = new Map();
    for (const c of source.changes) {
      const where = locations.get(c?.passage);
      if (!where || where.v.volume !== c.volume || where.page.seq !== c.leaf ||
          !where.page.blocks.includes(c.passage) || rows.has(c.passage) ||
          Object.keys(c).length !== keys.length || keys.slice(3).some(k => typeof c[k] !== 'string'))
        throw Error('A correction has missing, duplicate or unexpected data. Check the source file.');
      rows.set(c.passage, c);
    }
    return rows;
  }
  async function request(path, payload) {
    const options = {credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', redirect: 'error'};
    if (payload) {
      options.method = 'POST';
      options.headers = {'Content-Type':'application/json', 'X-Calov-Editor':'1'};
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
  async function snapshot(path, payload) {
    const {version, source} = await request(path, payload);
    if (typeof version !== 'string' || !version) throw Error('Missing source version. Reload before continuing.');
    return {version, rows: sourceRows(source)};
  }
  function updateControls() {
    const waiting = loading || busy || !current;
    for (const id of ['save', 'publish', 'refresh']) $(id).disabled = waiting;
    $('preview').disabled = waiting;
    $('volume').disabled = loading;
    $('pick').disabled = loading || !current?.page.blocks.length;
    $('prev').disabled = loading || !current || current.page.seq <= 1;
    $('next').disabled = loading || !current || current.page.seq >= current.v.pages.length;
  }
  function setBusy(value) {
    busy = value;
    updateControls();
  }
  function status() {
    const draft = proposed();
    const delta = changed(live.rows, basis.rows).length;
    const origin = basis === live ? 'Live reader' : 'GitHub main';
    $('source').textContent = origin + ' · ' + shorten(basis.version) +
      (remoteOK ? (delta ? ' · ' + count(delta, 'passage') + (delta === 1 ? ' differs' : ' differ') + ' from the reader' : ' · Matches live reader')
                : ' · GitHub comparison pending');
    $('draftCount').textContent = count(edits.size, 'local edit') + ' · ' + count(draft.size, 'correction') + ' in file';
    $('draftInfo').textContent = edits.size
      ? 'Your edits stay in this tab. Save the complete file before leaving the editor.'
      : 'Choose any corrected passage to inspect or restore its base text.';
    const list = $('list');
    list.replaceChildren();
    for (const id of new Set([...edits.keys(), ...draft.keys()])) {
      const edit = edits.get(id);
      const issue = conflict(id) ? 'Conflict' : edit?.error ? 'Check text' : '';
      const label = issue || (edit ? edit.value ? 'Edited' : 'Restored' : '');
      const btn = node('button', id + (label ? ' · ' + label : ''));
      if (issue) btn.dataset.level = 'error';
      if (id === current?.id) btn.setAttribute('aria-current', 'true');
      btn.onclick = () => jump(id);
      list.append(btn);
    }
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
      if (isConflict) compare($('theirs'), basis.rows.get(id), edit.value, 'GitHub', 'Your draft');
      $('reset').disabled = !edit;
      $('revert').disabled = $('latin').value === block.text && $('english').value === translation.text;
      $('hint').textContent = edit ? 'Changes are in this tab. Compare both languages before saving.'
        : basis.rows.has(id) ? 'This passage has a correction. Restore base text to remove it from the file.'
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
    if (loading) return;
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
    $('file').hidden = mode !== 'save';
    $('confirm').hidden = mode !== 'publish';
    $('agree').checked = false;
    $('send').disabled = true;
    message('result', '');
    $('review').showModal();
    $('review').scrollTop = $('comparison').scrollTop = 0;
  }
  $('close').onclick = () => $('review').close();
  $('review').oncancel = e => { if ($('close').disabled) e.preventDefault(); };
  $('preview').onclick = () => {
    const editsHere = reviewChanges(live.rows, proposed(), 'Live reader', 'Working file', current.id);
    openDialog('Preview · ' + current.id, editsHere ? 'Compare the complete readings for this passage.'
      : 'The working text matches the live reader for this passage.');
  };

  // Keep unrelated changes made on main. Never resolve a competing change
  // to the same passage by time or by the order in which requests finished.
  function reconcile(next) {
    const old = basis.rows.get(current?.id);
    basis = next;
    for (const [id, item] of edits) {
      if (equal(item.value, basis.rows.get(id))) edits.delete(id);
    }
    if (!current) return;
    if (!edits.has(current.id) && !equal(old, next.rows.get(current.id))) fill();
    else reflect();
  }
  async function sync(mode) {
    if (busy) return;
    setBusy(true);
    message('problem', '');
    message('notice', 'Checking GitHub main…');
    try {
      if (mode === 'publish') live = await snapshot('/edition.json');
      let latest;
      try {
        latest = await snapshot('/editor/github');
        remoteOK = true;
      } catch (e) {
        remoteOK = false;
        status();
        if (mode === 'publish') throw e;
        message('notice', 'GitHub could not be checked. You can keep editing this copy. Compare the complete file with main before committing. ' + e.message, 'warn');
      }
      if (latest) {
        reconcile(latest);
        message('notice', same(live.rows, latest.rows) ? '' :
          'This editor shows GitHub main with your local edits. The private reader has a different version.', 'warn');
      }
      const flagged = [...edits].find(([id, entry]) => conflict(id) || entry.error);
      if (flagged) {
        const id = flagged[0];
        if (mode !== 'check') await jump(id);
        throw Error('Review ' + id + ' before continuing. ' + (conflict(id) ?
          'Choose between the competing versions in that passage.' : flagged[1].error));
      }
      if (mode === 'save') presentFile();
      if (mode === 'publish') presentPublication();
    } catch (e) {
      if ($('notice').textContent === 'Checking GitHub main…') message('notice', '');
      message('problem', e.message);
    } finally {
      setBusy(false);
    }
  }
  $('refresh').onclick = () => sync('check');
  $('save').onclick = () => sync('save');
  $('publish').onclick = () => sync('publish');

  function presentFile() {
    const draft = proposed();
    const text = JSON.stringify({format:1, changes:[...draft.values()]}, null, 2) + '\n';
    if (draft.size > 300 || size(text) > 900000)
      throw Error('This file exceeds 300 corrections or 900,000 UTF-8 bytes. Review the working file before saving.');
    file = text;
    expected = basis;
    const net = reviewChanges(basis.rows, draft, remoteOK ? 'GitHub main' : 'Loaded file', 'Working file');
    $('json').value = file;
    $('github').hidden = !remoteOK;
    $('checkout').hidden = $('checkoutHint').hidden = !remoteOK || !window.showOpenFilePicker;
    openDialog('Save corrections.json', count(net, 'local edit') + ' · ' + count(draft.size, 'correction') +
      ' in the complete file. ' + (remoteOK ? 'Compared with GitHub main at ' + shorten(basis.version) + '.'
      : 'Unverified copy. Check GitHub before replacing a file. Direct saving is unavailable.'), 'save');
  }
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(file);
      message('result', 'Copied the complete file. Commit it on main before publishing.');
    } catch {
      $('json').focus();
      $('json').select();
      message('result', 'The browser could not copy automatically. Use Copy on the selected JSON.', 'error');
    }
  };
  $('download').onclick = () => {
    const href = URL.createObjectURL(new Blob([file], {type:'application/json'}));
    const a = document.createElement('a');
    a.href = href;
    a.download = 'corrections.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
    message('result', 'Download requested. Compare with GitHub main before replacing corrections.json.');
  };
  $('checkout').onclick = async () => {
    $('checkout').disabled = $('close').disabled = true;
    try {
      const [handle] = await window.showOpenFilePicker({multiple:false, types:[
        {description:'Calov corrections.json', accept:{'application/json':['.json']}}
      ]});
      if (handle.name !== 'corrections.json') throw Error('Choose the existing corrections.json in the Calov checkout.');
      const latest = await snapshot('/editor/github');
      if (latest.version !== expected.version || !same(latest.rows, expected.rows))
        throw Error('GitHub has changed. Close this dialog and check GitHub again before saving.');
      const existing = await handle.getFile();
      const rows = sourceRows(JSON.parse(await existing.text()));
      if (!same(rows, latest.rows)) throw Error('This checkout differs from GitHub. Compare the files before replacing anything.');
      if (!window.confirm('Replace the selected corrections.json in editions/calov-systema with the complete file shown here?')) return;
      const check = await handle.getFile();
      if (check.size !== existing.size || check.lastModified !== existing.lastModified ||
          !same(sourceRows(JSON.parse(await check.text())), latest.rows))
        throw Error('The selected file changed. Check your local changes before saving.');
      const stream = await handle.createWritable();
      try {
        await stream.write(file);
        await stream.close();
      } catch (e) {
        await stream.abort().catch(() => {});
        throw e;
      }
      message('result', 'Saved the local file. Commit and push to main before rebuilding.');
    } catch (e) {
      message('result', e.name === 'AbortError' ? 'Save canceled.' : e.message, 'error');
    } finally {
      $('checkout').disabled = $('close').disabled = false;
    }
  };

  function presentPublication() {
    if (edits.size)
      throw Error('Your working file differs from GitHub main. Save, commit and push your edits, or reset them before rebuilding.');
    const diff = changed(live.rows, basis.rows);
    const files = new Set();
    for (const id of diff) {
      const a = live.rows.get(id), b = basis.rows.get(id);
      if (a && b && (a.baseEnglish !== b.baseEnglish || a.baseLatin !== b.baseLatin))
        throw Error('The base text changed for ' + id + '. Check the source before publishing.');
      const {v, page} = locations.get(id);
      if (b) files.add(pagePath(v, page));
    }
    if (files.size > 15) throw Error('Changes span more than 15 reader data files. Commit and publish in smaller batches.');
    reviewChanges(live.rows, basis.rows, 'Live reader', 'GitHub main');
    publishPair = {version:live.version, github:basis.version};
    openDialog('Rebuild & publish', diff.length ?
      count(diff.length, 'changed passage') + ' · Reader ' + shorten(live.version) +
      ' → GitHub main ' + shorten(basis.version) + '. This updates the private reader for every reviewer.' :
      'The live reader already matches GitHub main. There is nothing to publish.', diff.length ? 'publish' : '');
  }
  $('agree').onchange = () => { $('send').disabled = !$('agree').checked; };
  $('send').onclick = async () => {
    if (!publishPair || !$('agree').checked || busy) return;
    setBusy(true);
    $('close').disabled = $('agree').disabled = $('send').disabled = true;
    message('result', 'Publishing the reviewed version…');
    try {
      const published = await snapshot('/editor/publish', publishPair);
      if (!same(published.rows, basis.rows)) throw Error('The returned reader version differs from GitHub. Check both again.');
      live = published;
      status();
      $('review').close();
      message('notice', 'Published to the private reader. Open or reload the reader to see the corrected text.');
    } catch (e) {
      message('result', e.message + ' Close this dialog and compare both versions again.', 'error');
      $('confirm').hidden = true;
    } finally {
      publishPair = null;
      $('close').disabled = $('agree').disabled = false;
      setBusy(false);
    }
  };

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
      live = basis = await snapshot('/edition.json');
      $('work').hidden = false;
      const query = new URLSearchParams(location.search);
      const id = query.get('passage') || location.hash.slice(1);
      const where = locations.get(id);
      const v = where?.v || volumes.get(Number(query.get('volume'))) || catalog[0];
      const page = where?.page || v.pages[Number(query.get('leaf')) - 1] || opening(v);
      await visit(v, page, id);
      message('notice', '');
      if (current) {
        await sync('check');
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
