/* Shared by the private reader and its publisher. The input pair is the
   current, trusted edition. Only the seven plain fields below come from the
   editor. Return a display copy, retaining the original transcription,
   provenance, image coordinates, and stable annotation and reference IDs. */
(() => {
  'use strict';
  const fields = ['volume','leaf','passage','baseLatin','baseEnglish','latin','english'];
  const clone = value => JSON.parse(JSON.stringify(value));
  function requireThat(ok, message) {
    if (!ok) throw new Error(message);
  }

  function checkText(s, language) {
    requireThat(typeof s === 'string' && s.length <= 32000 && s.trim(),
      'Enter nonempty ' + language + ' text of at most 32,000 characters.');
    requireThat(!/[<>\x00-\x09\x0b-\x1f\x7f-\x9f\u2028\u2029\p{Cf}\ud800-\udfff]/u.test(s),
      'Use plain ' + language + ' text without markup, controls or invalid Unicode.');
  }

  // Align whole words so an added letter cannot silently shorten an entity
  // anchor. Token lengths and all published positions are UTF-16 code units.
  // Trim common edges first. Bound both the work table and the edit budget.
  function changes(before, after, language) {
    if (before === after) return [];
    const small = 'Make a shorter ' + language + ' correction (up to 240 changed characters) or request source review.';
    requireThat(Math.abs(after.length - before.length) <= 240, small);
    const tokens = s => s.match(/[\p{L}\p{M}\p{N}]+|[^\S\n]+|./gsu);
    const a = tokens(before), b = tokens(after);
    let i = 0, position = 0, n = a.length, m = b.length;
    while (i < n && i < m && a[i] === b[i]) position += a[i++].length;
    let j = i;
    while (n > i && m > j && a[n-1] === b[m-1]) { n--; m--; }

    // Longest common subsequence of the changed region. Multiple independent
    // corrections can surround a link without replacing everything between.
    requireThat((n-i+1)*(m-j+1) <= 2000000, small);
    const width = m-j+1, scores = new Uint16Array((n-i+1)*width);
    const origin = i;
    const at = (x,y) => (x-origin)*width + y-origin;
    for (let x=n-1; x>=i; x--) {
      for (let y=m-1; y>=j; y--) {
        scores[at(x,y)] = a[x] === b[y] ? scores[at(x+1,y+1)]+1 :
          Math.max(scores[at(x+1,y)],scores[at(x,y+1)]);
      }
    }
    const result = [];
    let cost = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) {
        position += a[i++].length;
        j++;
        continue;
      }
      const start = position;
      let added = 0;
      while ((i < n || j < m) && (i === n || j === m || a[i] !== b[j])) {
        if (j === m || (i < n && scores[at(i+1,j)] >= scores[at(i,j+1)])) {
          position += a[i++].length;
        } else added += b[j++].length;
      }
      cost += Math.max(position-start, added);
      requireThat(cost <= 240, small);
      result.push({start,end:position,delta:added-(position-start)});
    }
    return result;
  }

  function projection(before, after, language) {
    const edits = changes(before,after,language);
    const error = what => 'Keep the ' + language + ' ' + what + ' intact. Edit the surrounding wording or request source review.';
    // Two edits separated only by spaces are one replacement for purposes
    // of line and style boundaries. A shared space cannot anchor a new line.
    const bridges = [];
    for (let i=1; i<edits.length; i++) {
      const left = edits[i-1].end, right = edits[i].start;
      if (/^[^\S\n]+$/.test(before.slice(left,right))) bridges.push([left,right]);
    }
    function boundary(index,right,what) {
      requireThat(!bridges.some(([a,z]) => a <= index && index <= z), error(what));
      return point(index,right,what);
    }
    // At a pure insertion, text on the right moves and the run ending
    // immediately on the left stays put.
    function point(index, right, what) {
      requireThat(Number.isInteger(index) && index >= 0 && index <= before.length, error(what));
      let next = index;
      for (const {start,end,delta} of edits) {
        requireThat(index <= start || index >= end, error(what));
        if (index > start || (right && index === start && start === end)) next += delta;
      }
      return next;
    }
    function protect(start,end,what,quote) {
      const lo = point(start,true,what), hi = point(end,false,what);
      const old = before.slice(start,end);
      requireThat(start < end && (quote === undefined || old === quote) &&
        after.slice(lo,hi) === old && !edits.some(e => e.start < end && e.end > start), error(what));
      return [lo,hi];
    }
    // Include the marker before a numeral, even where only the number itself
    // is clickable. Also cover unresolved, repeated and unlinked locators.
    const markers = /(?:\b(?:pp?\.|pag\.?|pages?)\s*)?\p{N}+|¬|\n/giu;
    const seen = [...before.matchAll(markers)], now = [...after.matchAll(markers)];
    requireThat(seen.length === now.length, error('numbers and line breaks'));
    seen.forEach((match,k) => {
      const [lo] = protect(match.index,match.index+match[0].length,'printed references and line breaks');
      requireThat(now[k].index === lo && now[k][0] === match[0], error('printed references and line breaks'));
    });
    return {boundary,protect,error};
  }

  function reflow(b,t,c) {
    const la = projection(b.text,c.latin,'Latin');
    const en = projection(t.text,c.english,'English');
    const protectLatin = la.protect;
    // Question ordinals, and the locator prefix detached at a column break.
    if (b.part === 'index' || b.part === 'errata') {
      for (const [text,alignment] of [[b.text,la],[t.text,en]]) {
        for (const cue of text.matchAll(/\b[IVXLCDM]+\.|\bp\.$/gu)) {
          alignment.protect(cue.index,cue.index+cue[0].length,'printed locator');
        }
      }
    }
    const protectEvidence = (quote,what) => {
      if (!quote) return;
      const start = b.text.indexOf(quote);
      requireThat(start >= 0, la.error(what));
      protectLatin(start,start+quote.length,what,quote);
    };
    for (const topic of b.topics || []) {
      for (const item of [topic,...(topic.additionalEvidence || [])]) protectEvidence(item.evidence,'topic evidence');
    }
    protectEvidence(b.indexTerm,'index heading');
    const collections = [
      ['mentions','form','marked term'], ['phrases','form','marked phrase'],
      ['supersededPatterns','form','citation evidence'], ['discourse','evidence','argument cue'],
      ['links','quote','printed locator']
    ];
    for (const [key,field,what] of collections) {
      for (const mark of b[key] || []) {
        [mark.start,mark.end] = protectLatin(mark.start,mark.end,what,mark[field]);
        if (typeof mark.prefix === 'string') mark.prefix = [...c.latin.slice(0,mark.start)].slice(-24).join('');
        if (typeof mark.suffix === 'string') mark.suffix = [...c.latin.slice(mark.end)].slice(0,24).join('');
        if ('enStart' in mark || 'enEnd' in mark) {
          [mark.enStart,mark.enEnd] = en.protect(mark.enStart,mark.enEnd,'erratum locator');
        }
      }
    }
    for (const ref of b.englishLinks || []) {
      [ref.start,ref.end] = en.protect(ref.start,ref.end,'printed locator');
    }
    for (const ref of b.unresolvedPages || []) {
      [ref.start] = protectLatin(ref.start,ref.start+ref.form.length,'unresolved locator',ref.form);
    }
    for (const ref of b.otherPages || []) {
      const quote = String(ref[1]);
      [ref[0]] = protectLatin(ref[0],ref[0]+quote.length,'secondary locator',quote);
    }
    for (const run of b.styles || []) {
      run[0] = la.boundary(run[0],true,'style boundary');
      run[1] = la.boundary(run[1],false,'style boundary');
      requireThat(run[0] < run[1] && c.latin.slice(run[0],run[1]).trim(), la.error('styled text'));
    }
    if ('lineEnd' in b) {
      const start = b.text.lastIndexOf(' ',b.lineEnd-1)+1;
      const [,end] = protectLatin(start,b.text.length,'word continued on the next leaf or column');
      requireThat(end === c.latin.length, la.error('word continued on the next leaf or column'));
      b.lineEnd = la.boundary(b.lineEnd,false,'continuation');
    }
    const lines = b.lines || [];
    for (const line of lines) {
      const old = line[0];
      if (!old) continue;
      // A printed line can begin *at* a space or in the middle of a word.
      if (line[3]) {
        const end = b.text.indexOf(' ',old);
        protectLatin(b.text.lastIndexOf(' ',old-1)+1,end < 0 ? b.text.length : end,'divided word');
      }
      line[0] = la.boundary(old,true,'printed line boundary');
      if (/\s/.test(b.text[old])) {
        requireThat(/\s/.test(c.latin[line[0]]), la.error('space at a printed line boundary'));
      }
    }
    for (let i=0; i<lines.length; i++) {
      const end = lines[i+1]?.[0] ?? b.lineEnd ?? c.latin.length;
      requireThat(lines[i][0] < end && c.latin.slice(lines[i][0],end).trim(), la.error('printed lines'));
    }
    b.text = c.latin;
    t.text = c.english;
    return {block:b,translation:t};
  }

  function apply(b,t,c) {
    requireThat(c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length === fields.length &&
      fields.every(k => Object.prototype.hasOwnProperty.call(c,k)), 'Reopen the passage to prepare a complete correction.');
    requireThat(Number.isSafeInteger(c.volume) && c.volume > 0 && Number.isSafeInteger(c.leaf) && c.leaf > 0 &&
      typeof c.passage === 'string' && c.passage.startsWith('cal-v'+c.volume+'-') &&
      b?.volume === c.volume && b.seq === c.leaf && b.id === c.passage &&
      t?.seq === b.seq && t.id === 'en-'+b.id && Array.isArray(t.ids) && t.ids.length === 1 && t.ids[0] === b.id,
      'The volume, leaf or passage does not match this translation. Reopen the intended passage.');
    requireThat(c.baseLatin === b.text && c.baseEnglish === t.text,
      'The passage has changed. Reload both languages and reapply your correction.');
    for (const field of ['baseLatin','latin','baseEnglish','english']) {
      checkText(c[field],field.toLowerCase().endsWith('latin') ? 'Latin' : 'English');
    }
    requireThat(c.latin !== b.text || c.english !== t.text, 'Change at least one word or punctuation mark before saving.');
    return reflow(clone(b),clone(t),c);
  }

  globalThis.CalovCorrections = Object.freeze({apply});
})();
