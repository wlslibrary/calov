/* Stateless search over a snapshot. Offsets are half-open UTF-16 ranges into
   passage.text, suitable for String.slice and DOM Range. No network access. */
(() => {
  "use strict";
  const ligatures = {
    "Æ":"AE", "æ":"ae", "Œ":"OE", "œ":"oe", "ſ":"s",
    "ﬀ":"ff", "ﬁ":"fi", "ﬂ":"fl", "ﬃ":"ffi", "ﬄ":"ffl", "ﬅ":"st", "ﬆ":"st"
  };

  function normalizer(q) {
    // A retained division mark inside a word (III, 1118) is transparent
    // to ordinary word search. Keep it for a diplomatic query. The same
    // transform runs per unit to recover the original highlight offsets.
    const ignoreDivision = typeof q.form === "string" && !q.form.includes("¬");
    return source => {
      let text = source.replace(/\s+/gu, " ");
      if (ignoreDivision) text = text.replaceAll("¬", "");
      if (q.fold) {
        text = text.normalize("NFD").replace(/\p{M}+/gu, "")
          .replace(/[ÆæŒœſﬀ-ﬆ]/gu, ch => ligatures[ch]);
      } else text = text.normalize("NFC");
      return q.caseSensitive ? text : text.toLowerCase().replace(/ς/g, "σ");
    };
  }

  // Build a reverse map only for matching passages with nontrivial transforms.
  function originalOffsets(source, normalize) {
    const starts = [], ends = [];
    for (const {0:unit, index} of source.matchAll(/\s+|\P{M}\p{M}*|\p{M}+/gu)) {
      const length = normalize(unit).length;
      for (let n = 0; n < length; n++) {
        starts.push(index);
        ends.push(index + unit.length);
      }
    }
    return (a, b) => [starts[a], ends[b-1]];
  }

  function literalFinder(q, normalize) {
    const word = "[\\p{L}\\p{N}\\p{M}_]";
    const term = normalize(q.form.trim());
    if (!term) return () => [];
    const left = !q.partial && /^[\p{L}\p{N}\p{M}_]/u.test(term) ? "(?<!" + word + ")" : "";
    const right = !q.partial && /[\p{L}\p{N}\p{M}_]$/u.test(term) ? "(?!" + word + ")" : "";
    const pattern = new RegExp(left + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + right, "gu");
    return source => {
      const text = normalize(source);
      const ranges = [];
      let offset = null;
      for (const match of text.matchAll(pattern)) {
        if (offset === null) {
          offset = text.length !== source.length || /[\p{M}İ]/u.test(source) ||
              (q.fold && /[ÆæŒœﬀ-ﬆ]/u.test(source))
            ? originalOffsets(source, normalize) : false;
        }
        const a = match.index, b = a + match[0].length;
        const span = offset ? offset(a, b) : [a, b];
        if (span[0] !== ranges.at(-1)?.[0]) ranges.push(span);
      }
      return ranges;
    };
  }

  // A query can cross a chapter boundary, e.g. scheme:Book.8.30-9.2.
  function scriptureMatcher(value, exact) {
    const match = /^([^:]+):([^.]+)\.(\d+)\.(\d+)(?:[-–](?:(\d+)\.)?(\d+))?$/u.exec(value);
    if (!match) return () => false;
    const [,scheme,book,ch,verse,endCh = ch,endVerse = verse] = match;
    const compare = (c,v,d,w) => Number(c) - Number(d) || Number(v) - Number(w);
    if (compare(ch,verse,endCh,endVerse) > 0) return () => false;
    return m => {
      if (m.scheme !== scheme || m.book !== book || m.openEnded) return false;
      const c = m.endChapter ?? m.chapter, v = m.last ?? m.first;
      return exact
        ? compare(ch,verse,m.chapter,m.first) === 0 && compare(endCh,endVerse,c,v) === 0
        : compare(ch,verse,c,v) <= 0 && compare(endCh,endVerse,m.chapter,m.first) >= 0;
    };
  }

  // Fold the authority vocabulary once, retaining original spellings for display.
  function createIndex(authorities) {
    const fold = normalizer({fold:true});
    const key = text => fold(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const bookKey = text => key(text).replace(/ /g, "");
    const rows = [...authorities].sort((a,b) => a.label.localeCompare(b.label,"en")).map(record => {
      const forms = new Set(record.aliases || []);
      for (const [,form] of record.terms || []) forms.add(form);
      const label = key(record.label);
      const books = record.bible && [bookKey(record.bible.book), bookKey(label.replace(/ \d+.*$/u, ""))];
      return {record, label, books, forms:[...forms].map(form => ({form, value:key(form)}))};
    });

    return (text = "", kind = "") => {
      const needle = key(text);
      // A complete verse reference should match a range, but 16:1 must not match 16:16.
      const ref = /^((?:\d ?)?\p{L}+) (\d+)(?: (\d+)(?: (\d+))?)?$/u.exec(needle);
      const results = [];
      for (const {record,label,books,forms} of rows) {
        if (kind && kind !== record.kind) continue;
        let match = label.includes(needle);
        if (ref && books) {
          const [,book,ch,first,last = first] = ref;
          const b = record.bible;
          match = books.includes(bookKey(book)) && (first
            ? scriptureMatcher(`${b.scheme}:${b.book}.${ch}.${first}-${last}`)(b)
            : String(b.chapter).startsWith(ch));
        }
        const matchedForm = match ? "" : forms.find(f => f.value.includes(needle))?.form;
        if (match || matchedForm) results.push({record, matchedForm});
      }
      return results;
    };
  }

  const included = (item, review) => item.review === "accepted" ||
    (review === "all" && item.review === "candidate");
  const exactSpan = (text, m, quote) => Number.isInteger(m.start) && Number.isInteger(m.end) &&
    m.start >= 0 && m.start < m.end && m.end <= text.length && text.slice(m.start,m.end) === quote;

  // These offsets are in the original reading even when the query is English.
  // Do not promote a stale quotation or infer its position from a similar phrase.
  function roleEvidence(source, review, role) {
    const valid = (source.discourse || []).filter(m =>
      m.role && (!role || m.role === role) && included(m, review) && exactSpan(source.text,m,m.evidence));
    return valid.sort((a,b) => a.start - b.start || b.end - a.end);
  }

  function linkedFinder(q, normalize) {
    const eligible = item => included(item,q.review);
    let matches;
    if (q.lemma) {
      const lemma = normalize(q.lemma.trim());
      matches = m => m.lemma && normalize(m.lemma) === lemma;
    } else if (q.entity) matches = m => m.entity === q.entity;
    else if (q.scripture) matches = scriptureMatcher(q.scripture, q.match === "exact");
    else if (q.concept) matches = m => m.concept === q.concept;
    else matches = () => false;

    return passage => {
      const mode = q.concept ? q.mode || "either" : "mentions";
      const discussion = mode !== "mentions" && (passage.topics || []).some(
        t => eligible(t) && matches(t) && (!q.role || t.role === q.role));
      const ranges = [], ids = new Set();
      if (mode !== "discussion") {
        // A longer phrase may include a linked word. Keep both searchable
        // while leaving the original word as the only inline control.
        const mentions=passage.mentions || [];
        const candidates=passage.phrases?.length
          ? mentions.concat(passage.phrases.filter(m=>exactSpan(passage.text,m,m.form))) : mentions;
        for (const m of candidates) {
          if (!eligible(m) || !matches(m) || ids.has(m.id ?? m)) continue;
          ids.add(m.id ?? m);
          let {start, end} = m;
          if (start == null && m.form) {
            // Do not guess a location for an ambiguous repeated form.
            const find = literalFinder({form:m.form}, normalizer({caseSensitive:true}));
            const possible = find(passage.text);
            if (possible.length !== 1) continue;
            [start, end] = possible[0];
          }
          if (Number.isInteger(start) && Number.isInteger(end) &&
              start >= 0 && start < end && end <= passage.text.length) ranges.push([start,end]);
        }
      }
      ranges.sort((a,b) => a[0] - b[0]);
      const count = mode === "mentions" ? ids.size : Number(discussion || ids.size > 0);
      return {count, ranges};
    };
  }

  // A discourse role filters whole passages. With no other selector, count
  // each passage once even when several Latin cues support the same role.
  function query(corpus, options) {
    const q = {part:"all", ...corpus.defaults, ...options};
    const volumes = q.volumes ? new Set(q.volumes) : null;
    const normalize = normalizer(q);
    const roleOnly = !!q.discourse && !(q.form?.trim() || q.lemma || q.concept || q.entity || q.scripture);
    const literal = !roleOnly && typeof q.form === "string" ? literalFinder(q, normalize) : null;
    const linked = literal || roleOnly ? null : linkedFinder(q, normalize);
    const results = [];
    let hits = 0;
    for (const passage of corpus.passages) {
      const {id,volume,part,text} = passage;
      if (volumes && !volumes.has(volume)) continue;
      if (q.part !== "all" && q.part !== part) continue;
      let ranges, count, evidence, source;
      if (q.discourse) {
        source = q.language === "en" ? passage.latin : passage;
        if (!source || source.id !== id || source.volume !== volume) continue;
        evidence = roleEvidence(source,q.review,q.discourse);
        if (!evidence.length) continue;
      }
      if (roleOnly) {
        ranges = q.language === "en" ? [] : evidence.map(m => [m.start,m.end]);
        count = 1;
      } else if (literal) {
        ranges = literal(text);
        count = ranges.length;
      } else ({count,ranges} = linked(passage));
      if (count) {
        hits += count;
        const result = {id, volume, count, ranges};
        if (evidence) {
          result.discourse = evidence;
          if (source.scope) result.scope = source.scope;
        }
        results.push(result);
      }
    }
    return {hits, passages:results.map(r => r.id), results};
  }
  globalThis.CalovSearch = Object.freeze({query, createIndex, roleEvidence});
})();
