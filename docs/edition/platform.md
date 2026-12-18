[Handbook](README.md) / Technical design

# A reader that can move with the edition

**Hosting decision · 18 December 2026.** Build the reader from versioned editorial files in GitHub. Use Cloudflare Workers Static Assets for the generated reader, private R2 for images and Cloudflare Access for reviewers. The [first dashboard deployment](cloudflare.md#first-review-deployment) serves the same static files from private R2 while an authenticated Static Assets deployment remains a separate step. A local build or push to GitHub does not change DNS, upload images or publish a site.

## Hosting decision

| Responsibility | Location | Operating rule |
| --- | --- | --- |
| Text, analysis and software | GitHub | Version TEI, evidence, editorial decisions, code, tests and release records. Keep existing Volume I scans in place pending separate review. Keep further scans outside Git. |
| Reader and data | Workers Static Assets | Stage only `build-private/site/` after inspection. Require Access on the whole review hostname and validate the token in the Worker. |
| Facsimiles | Private R2 Standard bucket | Request one leaf through the Worker. Use the reading copy for ordinary display and original JPEG for detail. Retain the provider notice. Pin a verified image release independently of text releases. |
| Preservation | Institutional storage | Retain the immutable export, recoverable backup, media manifests, TEI versions and reproducible release copies. Test restoration independently of the host. |

The Volume I originals occupy 1.07 GB before derivatives or reader files. This split lets WLS update an English draft without moving the scans. For setup, costs, access tests and rollback see the [Cloudflare procedure](cloudflare.md). Check [Göttingen’s requirements](volume-01.md#image-distribution-needs-a-decision) separately for storage, derivatives, display and distribution. A protected review site and a public edition require separate release decisions.

Preserve provider links alongside the local page map. If a future project uses a provider’s [IIIF Presentation](https://iiif.io/api/presentation/3.0/) manifest or [Image API](https://iiif.io/api/image/3.0/) service, verify the advertised versions, canvas mapping, attribution, access policy, cross-origin behavior, geometry and fallback. Keep the service behind the image resolver. Never depend on personal Transkribus URLs or GitHub raw file delivery for facsimiles.

## Implementation boundary

The [volume build](volume-build.md) uses Python to generate TEI, page HTML, JSON and a static reader. The interactive review site opens with the page map and the opening passage in Latin and English. Additional paired passages load in groups of 32 positions. The first volume-wide text search or linked passage query loads remaining groups and the authority file. The standalone copy includes compressed reading data and can connect to local images. Both use the same passage IDs. The [pilot](pilot.md) remains a separate test.

The shared authority service, project schema and release archive remain planned. [Volume processing](volume-ai.md) validates model proposals and aligned English against the reading text. The [matching pass](volume-entities.md) keeps its evidence separate. The build and URL contracts below describe targets for reuse and public release.

| Path | Responsibility |
| --- | --- |
| `sources/` | Original, dated inputs or permissible inventory references to separately held files |
| `editions/calov-systema/work.json` | Work identity, available volumes, source records, language, navigation, credit, rights, enabled panes and configuration |
| `editions/calov-systema/v01/` | Pilot Latin and English TEI, provenance, decisions and volume AI responses. Full review TEI is generated in the versioned site data directory. |
| `authorities/` | Pinned release of shared identities and concept mappings, eventually maintained across projects |
| `schema/`, `publisher/`, `reader/`, `tests/` | Reusable TEI profile, transformations, interface and regression examples with locked versions |
| `releases/` | Manifests, change notes, redirect tables and durable archive references |
| `build-private/` | Volume site, offline copy and separate review files. Only the inspected `site/` subtree belongs in a protected static upload. |
| `hosting/` | Media preparation, Worker and example configuration. Keep operational settings outside Git. |
| `dist/` | Generated ten-page text pilot for local tests |

Keep typography, colors, search languages, division labels, work identifiers, metadata, image resolver, rights, release links and optional features in configuration. No Calov-specific book count, page offset, title, URL or language assumption belongs in the reader. Introduce a versioned shared package before multiple projects start maintaining separate copies.

## Build contract

1. Pin the input, authority, schema, reader, pipeline and dependency revisions. Check the manifest and expected file hashes. Resolve XML references locally with external entity loading and network fetching disabled. Validate structure, identifiers, annotations and targets before transformation.
2. Generate a stable section outline and one HTML document per manageable section. Give each citable passage its own element ID. Generate a permanent passage route or static landing file that resolves to the section and anchor. Never require a rewrite rule available only on one host.
3. Build the JSON records below from the same source. Version their schema. Check a representative passage, its citation and character spans against the HTML and XML. Emit downloadable, approved TEI and the precise metadata required for reuse.
4. Derive search indexes, coverage and counts from the published reading streams. Load the shell, current section and small work index first. Fetch images, translations, neighboring sections and larger indexes only when needed. A user should not download a 16 MB TEI file or all twelve volumes to read one paragraph.
5. Test at both the domain root and a project path such as `/calov/`. Check plain URLs, refresh, browser history, keyboard operation, no-script reading, image failure, stale caches, direct citation links and missing index parts. Prepare any public release from a separate, reviewed allowlist in a clean output directory. Check the final file list for source media, test cases, private review material, account metadata and service URLs.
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

For example, use `/works/calov-systema/v01/p/cal-v1-p000001/` for a continuing reference and `/releases/<snapshot>/works/calov-systema/v01/p/cal-v1-p000001/` for a frozen one, relative to the configured base. These are route proposals. Select an institutional public base and test persistence before encouraging citation. A frozen route can resolve to an archived edition on another host. Retain its resolver when old builds move to another host.

## Scale search without changing the reader

For multiple volumes, replace the current single-volume loading step with a shared dictionary of IDs, aliases and volume counts. Generate sorted occurrence lists grouped by authority ID and a text index divided by vocabulary range and volume. Store passage references, original range and reading-stream ID in each hit. Fetch only the relevant files. Intersect filters in a background worker. Resolve snippets from the matching passage records. For phrase hits use positions and verify against the selected text. Keep a single result format for text and entity queries.

Index an added volume independently, then rebuild the work manifest, authority counts and any records affected by shared mappings. Switch the snapshot as one unit. Use immutable, content-addressed data under a release path and refresh the small current manifest. Reject mismatched versions. Before adding a database, benchmark a common word, a rare person, a verse range and a broad concept on a phone and desktop with a simulated twelve-volume workload. Record transferred bytes, response times, memory and errors. If static delivery becomes impractical, retain the query fields and response schema and move the expensive part behind a search service. Never drop matches silently.

## Reuse test

For volume 2 add a manifest entry, master, page map and coverage. For Quenstedt create a second work configuration, load a small independent sample, change the division vocabulary and turn off absent features. Verify that the same build produces separate citations and navigation, preserves shared concept identities, and keeps searches inside the selected work unless comparison was requested. The shared reader should require no edits for either test.
