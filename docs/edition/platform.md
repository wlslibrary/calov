[Handbook](README.md) / Technical design

# A reader that can move with the edition

**Proposed decision for the first implementation, 18 December 2026.** Build a static, headless edition. Editors maintain TEI and related data in Git. A reproducible publisher generates complete HTML and a small, documented set of JSON files and indexes. The browser reads those files directly. Another reader, a corpus pipeline or a future API can use the same release without scraping the website. No production service, hosting account or deployment has been configured by this decision.

## Hosting decision

| Option | Fit | Decision trigger |
| --- | --- | --- |
| GitHub Pages | First choice for a public static edition. GitHub Free supports public project repositories. A [custom workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) can publish only built files. | Use if measured output, traffic, build and access needs fit. Keep the publishing repository small and separate if the archival repository grows. |
| Vercel | Can serve the same built reader. Useful for branch previews or optional request-time services. | Check [Hobby terms](https://vercel.com/legal/terms), [plan details](https://vercel.com/docs/plans/hobby) and [team pricing](https://vercel.com/pricing) against WLS use. Do not assume a free institutional team plan. Approve projected costs before switching. |
| Library-managed static host plus optional search or image service | Same public files, with control of retention, access and delivery | Use when institutional continuity, restrictions or measured demand justify operations and storage costs. |

[GitHub's published limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include 1 GB for the published site, a recommended 1 GB for the source repository, a 10-minute deployment timeout and a soft 100 GB/month bandwidth limit. Recheck before launch. The volume 1 JPEGs alone occupy about **1.07 GB decimal**. Keep them out of the Pages artifact. The source repository is already large. A smaller publishing repository or a build from a verified, selective checkout avoids fetching all scans on every change. A free reader host does not guarantee free preservation, facsimile delivery, domain registration or long-term version storage.

For the pilot, publish nothing by default. Use a local preview with the actual matching images. For public use, follow the [image decision](volume-01.md). Test the provider's [IIIF Presentation](https://iiif.io/api/presentation/3.0/) manifest, canvas identifiers and [Image API](https://iiif.io/api/image/3.0/) service versions, access policy, attribution, framing, browser cross-origin access, dimensions, rotation, latency and error handling from the intended origin. Support the version actually offered. Keep the provider link available. Where permitted, a separately managed image service can supply tiles and thumbnails. Never depend on personal Transkribus URLs or GitHub raw file delivery for facsimiles.

## Implementation boundary

Start with a version-locked Python XML build, a pinned TEI schema and validation tools, semantic HTML, CSS and small browser modules. Try an existing facsimile component on the [pilot pages](volume-01.md). Prefer a component that passes the pane, linking, keyboard and licensing tests. If choosing TEI Publisher, Cambridge or EditionCrafter components, isolate adjustments in conversion or view code. Retain the WLS master and identifiers.

The [local pilot](pilot.md) implements the core directories below. The shared authority service, project schema and release archive remain planned. The [AI enrichment step](enrichment.md) reads the same versioned text as the reader and keeps proposals outside the master. [English translation](translation.md) uses this same packet. The publisher checks English alignments and decisions and builds independent search streams for each language.

| Path | Responsibility |
| --- | --- |
| `sources/` | Original, dated inputs or permissible inventory references to separately held files |
| `editions/calov-systema/work.json` | Work identity, available volumes, source records, language, navigation, credit, rights, enabled panes and configuration |
| `editions/calov-systema/v01/` | `source.xml` master, page map, provenance, review records, annotations, translations and alignments |
| `authorities/` | Pinned release of shared identities and concept mappings, eventually maintained across projects |
| `schema/`, `publisher/`, `reader/`, `tests/` | Reusable TEI profile, transformations, interface and regression examples with locked versions |
| `releases/` | Manifests, change notes, redirect tables and durable archive references |
| `dist/` | Generated public artifact only, built into a clean directory and archived per deployment |

Keep typography, colors, search languages, division labels, work identifiers, metadata, image resolver, rights, release links and optional features in configuration. No Calov-specific book count, page offset, title, URL or language assumption belongs in the reader. Introduce a versioned shared package before multiple projects start maintaining separate copies.

## Build contract

1. Pin the input, authority, schema, reader, pipeline and dependency revisions. Check the manifest and expected file hashes. Resolve XML references locally with external entity loading and network fetching disabled. Validate structure, identifiers, annotations and targets before transformation.
2. Generate a stable section outline and one HTML document per manageable section. Give each citable passage its own element ID. Generate a permanent passage route or static landing file that resolves to the section and anchor. Never require a rewrite rule available only on one host.
3. Build the JSON records below from the same source. Version their schema. Check a representative passage, its citation and character spans against the HTML and XML. Emit downloadable, approved TEI and the precise metadata required for reuse.
4. Derive search indexes, coverage and counts from the published reading streams. Load the shell, current section and small work index first. Fetch images, translations, neighboring sections and larger indexes only when needed. A user should not download a 16 MB TEI file or all twelve volumes to read one paragraph.
5. Test at both the domain root and a project path such as `/calov/`. Check plain URLs, refresh, browser history, keyboard operation, no-script reading, image failure, stale caches, direct citation links and missing index parts. Publish only a reviewed allowlist from `dist/`. Check the final file list for source media, test cases, private review material, account metadata and service URLs.
6. Hash and archive the built files. Deploy the identical artifact, verify representative live URLs, then record where and when it was served. Use the [release procedure](releases.md).

### Public data and URL contract

| Generated resource | Minimum content |
| --- | --- |
| Work manifest | Schema version, work ID, snapshot, ordered volume IDs including unavailable slots, edition versions, credit, coverage by layer, index and vocabulary versions |
| Section and passage records | Stable IDs, language, order, ancestors, heading, reading stream, text, page ranges, notes, neighbor and persistent citation links |
| Page map | Surface and milestone IDs, local sequence, printed label, image provider, canvas or external link, dimensions, transforms, passage ranges, availability and credit |
| Entity and concept records | Shared IDs, aliases and senses, reviewed occurrences, topic spans, role, evidence, confidence and related identities |
| Alignment | One or more source passage or span IDs, corresponding translation IDs, direction, translator, version, gaps and review state |
| Release manifest | Exact inputs, component versions, generated file inventory, checksums, archive references and scope of use |

For example, use `/works/calov-systema/v01/p/cal-v1-p000001/` for a continuing reference and `/releases/<snapshot>/works/calov-systema/v01/p/cal-v1-p000001/` for a frozen one, relative to the configured base. These are route proposals. Select an institutional public base and test persistence before encouraging citation. A frozen route can resolve to an archived edition on another host. Retain its resolver when old builds move off Pages.

## Scale search without changing the reader

Start with a shared dictionary of IDs, aliases and volume counts. Generate sorted occurrence lists grouped by authority ID and a text index divided by vocabulary range and volume. Store passage references, original range and reading-stream ID in each hit. Fetch only the relevant files. Intersect filters in a background worker. Resolve snippets from the matching passage records. For phrase hits use positions and verify against the selected text. Keep a single result format for text and entity queries.

Index an added volume independently, then rebuild the work manifest, authority counts and any records affected by shared mappings. Switch the snapshot as one unit. Use immutable, content-addressed data under a release path and refresh the small current manifest. Reject mismatched versions. Before adding a database, benchmark a common word, a rare person, a verse range and a broad concept on a phone and desktop with a simulated twelve-volume workload. Record transferred bytes, response times, memory and errors. If static delivery becomes impractical, retain the query fields and response schema and move the expensive part behind a search service. Never drop matches silently.

## Reuse test

For volume 2 add a manifest entry, master, page map and coverage. For Quenstedt create a second work configuration, load a small independent sample, change the division vocabulary and turn off absent features. Verify that the same build produces separate citations and navigation, preserves shared concept identities, and keeps searches inside the selected work unless comparison was requested. The shared reader should require no edits for either test.
