[Handbook](README.md) / Research

# How does systematic theology work as language?

Build two connected research outputs. A **corpus** lets scholars test descriptions of words, grammar, discourse and reasoning. A **public vocabulary and ontology** lets different editions refer to the same entities and concepts, while preserving disagreements over their meanings. The passage, speaker and actual wording are the common evidence.

Use [AI enrichment](enrichment.md) for the first pass at entities, references, terminology, larger semantic units and relationships. Extend this work to linguistic analysis with suitable tools and human evaluation. Keep model proposals, accepted interpretations and the original human transcription separately identifiable in every dataset.

## Start with a question we can test

On volume 1, printed page 1, the export reads *Theologia est Habitus Practicus …*. The margin names the function of the sentence. Does Calov regularly introduce definitions with a nominative followed by *est* and a genus, then qualify the genus with modifiers and clauses? Do similar constructions also occur in material he rejects?

1. Mark a reviewed set of definitions independently of this formula. Include implicit definitions, negative examples and passages with *est* that do other work. Record the defined expression, proposed genus, qualifications, source of knowledge and end where supported. Let editors leave a role unset.
2. Retrieve forms of *esse* and other definitional formulas, including *dicitur*, *definitur* and *intelligitur*. Compare agreement, dependencies, word order and qualifying clauses. Record counterexamples. Estimate how many genuine definitions the pattern misses and how often it misleads.
3. Compare didactic propositions with polemical questions, objections, replies and reported views. Stratify by volume, section and speaker. Keep embedded quotations and marginal labels available for separate analysis.
4. Repeat on matched passages of Quenstedt and on comparable Latin prose outside systematic theology. Match period, genre, text quality and sample size as far as possible. A pattern in one book is evidence about that book. A claim about the theological register needs a broader comparison.

| Further question | Annotation needed | Useful result |
| --- | --- | --- |
| Which expressions acquire technical senses? | Form, lemma, phrase boundaries, syntactic context, sense, concept | Concordances, competing senses, collocations, dispersion across sections and authors |
| How does a distinction resolve an objection? | Argument spans, discourse markers, attributed voice, negation, links between question, objection, concession, distinction and response | Recurring sequences with counterexamples and passage links |
| How does Scripture function in an argument? | Explicit citation, possible allusion, quotation, speaker, source, proposition and relation such as support, interpretation or challenge | Compare cited verses with passages actually expounded or used as premises |
| What counts as a recurring rule? | Predictors, scope, positive and negative cases, held-out texts | A qualified generalization with exceptions, uncertainty and reproducible examples |

## Produce a reproducible corpus

1. Freeze the edition and a documented text stream. For the first Latin analysis use the continuous reading, select one branch of each `choice`, retain lexical hyphens and remove discretionary division. Store display text and NFC analysis text separately with a mapping. Separate apparatus, marginalia, supplied material, translations, indexes and quotations. Quarantine uncertain joins for review.
2. Segment passages, sentences, clauses and tokens without losing original offsets. Record language per span. Define handling of enclitics, contractions, Roman numerals, abbreviations, biblical sigla and early modern punctuation. Evaluate different punctuation and spelling policies. A token may span several lines, a printed abbreviation several tokens.
3. Store token ID, passage and release, displayed form, analysis form, lemma, universal part of speech, morphology, head, dependency relation, language, tool, confidence and review. Export [CoNLL-U](https://universaldependencies.org/format.html) with sentence IDs and a sidecar mapping word numbers to persistent evidence. Respect [Latin Universal Dependencies](https://universaldependencies.org/la/) and document local departures. Use separate pipelines for Greek, Hebrew and German, or mark them unprocessed.
4. Annotate phrases and senses above the token level. Add spans for definition, division, thesis, proof, objection, reply, concession, inference and conclusion only as warranted. Connect spans by relations such as *supports*, *rebuts*, *qualifies*, *defines* and *quotes*. Permit nested voices and multiple analyses. Keep relations attributed to the editor making the analysis.
5. Pilot a Latin tool such as [LatinCy](https://spacy.io/universe/project/latincy). Log model version, license, training domain, parameters, runtime and data hashes. Test on this seventeenth-century print. [EvaLatin](https://aclanthology.org/2022.lt4hala-1.29/) is a useful evaluation precedent. Its published scores do not measure this material.

### Quality and inference

For a first trial, sample whole passages across didactic and polemical material, marginal notes, citations, multilingual passages and difficult print. Have two readers independently mark a shared subset, reconcile disagreements, update a codebook and reserve untouched sections for evaluation. Keep repeated quotations and near duplicates in the same split. Record counts, class imbalance, agreement and remaining uncertainty.

Report sentence and token boundary precision, recall and F1, lemma and part-of-speech accuracy, morphological feature scores, labeled attachment score for syntax, exact-span F1 per entity type, linking accuracy including unresolved cases, and agreement on concepts, voices and argument relations. Separate errors inherited from transcription from model errors. Publish denominators and examples for each stratum. Decide with the editor which layers can support public filters. Keep weaker layers available as clearly labeled experiments.

Publish counts alongside rates, dispersion across volumes and results with and without quoted voices. Separate absence of evidence from unreviewed text. Choose the denominator before comparing groups. Report uncertainty by sampling passages or sections where words are dependent. Release the queries, corpus manifest, exclusions, evaluation set where permitted, codebook, tool versions and documented limitations.

## Build linked data from evidence

Keep six objects distinct. The example below is conceptual, with no assertion that these phrases occur in this volume.

| Object | Example | Identity rule |
| --- | --- | --- |
| Surface occurrence | *fidem* at a particular span | Preserve spelling and specific versioned location |
| Lexical entry or multiword term | *fides*, *fides qua creditur*, *fides quae creditur* | Identify a lexeme or expression independently of inflection |
| Sense | What this expression means here | Allow ambiguity and author-specific usage |
| Concept | Faith as the act of believing, or the content believed | Distinguish referents even when the same word occurs |
| Discussion | A passage that develops the distinction | Link an explicit mention or an independently justified implicit treatment |
| Attributed claim | A speaker affirms, quotes, questions or rejects a proposition | Record the source, speaker, proposition, polarity, modality and editor separately |

An occurrence is evidence of usage. It is insufficient by itself to establish agreement, synonymy or a universal doctrinal relation. A polemical report may contain a quotation within a quotation. If the speaker is uncertain, keep that uncertainty in the graph.

### Publication path

- **Shared identifiers.** Choose an institutionally stewarded HTTPS namespace independent of the Calov site and of the current host. Reserve opaque persistent IDs by class. Keep an internal registry until that namespace is approved. Resolve each published ID to a human-readable page with machine-readable alternatives. Never make a local section title the global key.
- **Vocabulary.** Start with [SKOS](https://www.w3.org/TR/skos-reference/). Record preferred Latin and English labels where supported, historical and language variants, scope, definition, evidence passages, broader, narrower and related concepts, editorial status and history. Model editorial topic hierarchies separately from each author's outline. Use [OntoLex-Lemon](https://www.w3.org/2016/05/ontolex/) for richer lexical entries, forms and senses. Link verified Latin lemmas to [LiLa](https://lila-erc.eu/data-page/) where appropriate.
- **Assertions.** Issue a resource for each claim or mapping with the cited release and passage, source words, speaker, relation, target, qualification, editor and review. Use [Web Annotation](https://www.w3.org/TR/annotation-model/) selectors for text evidence and [PROV-O](https://www.w3.org/TR/prov-o/) for responsibility and derivation. Distinguish approximate matches from exact identity. Keep distinct senses separate even if the English labels coincide.
- **Ontology.** Add typed concepts, properties and constraints when real questions require them. For example, can we find where one author reports a definition that another accepts, and retrieve both passages? Can we distinguish opposing uses of the same lemma without inferring that its senses are equivalent? Test proposed [OWL](https://www.w3.org/TR/owl2-primer/) axioms against counterexamples. Use [SHACL](https://www.w3.org/TR/shacl/) to check required evidence and provenance, one preferred label per language where supplied, valid types and resolvable links.
- **Governance and reuse.** Accept a proposal with scope, distinguishing criteria, examples and possible duplicates. Record review and rationale. Retain superseded IDs, replacements, splits and mappings to earlier releases. A second work may reuse, refine or challenge an identification. Publish versioned Turtle and JSON-LD, data dictionary, change log and example queries under an explicit open license for cleared original data. Consider CC0 for original authority data and CC BY for original explanatory prose subject to WLS approval. Track third-party terms separately. Offer downloadable snapshots before considering a hosted SPARQL endpoint.

The first useful output is small. Use the definition on page 1, a person cited under two forms, a Scripture range and an implicit topic to test the entire path from image to passage to annotation to public identifier and back.
