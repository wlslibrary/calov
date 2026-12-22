[Handbook](README.md) / [Platform](platform.md) / Hosting

# Public reader and private editorial tools

## Current reading edition and private tools

Complete the [editorial and reading builds](editor.md) first. The earlier configurations below are retained solely to reproduce historical releases. The reading release has a new set of routes. Do not deploy the old review files into the reader.

- Readers use `/`, `/v02/` and `/v03/`. Their files contain the curated apparatus, the base texts, and the approved reading data at `/edition.json`. The fallback HTML also uses published corrections. Each loaded tab retains a consistent revision. Reload old tabs after an update.
- Editorial staff use `/editor/` and `/editor/text/`. The administrator uses **Team & submissions** at `/editor/team/`. Every private request checks the signed Access assertion and an edition-local role. The user guide covers [adding and removing individual accounts](editor.md#set-up-an-individual-account). No reader link is required.
- The dashboard stores its case decisions in private R2 at `calov/editor/decisions-v1.json`. A conditional write protects each update. Historical snapshots include pre-publication attempts and do not themselves indicate approval. Keep exports private. The active reading set is tied to the base release under `calov/reading/active/`. The Worker uses a private GitHub App to publish the fixed corrections file. Editor browsers receive no repository credentials.
- The public reader serves only GET and HEAD for the three volumes, their current data and basic HTML, published readings and the approved media paths. The editor requires a signed Access identity on `/editor` and its descendants. Keep preview access restricted and the raw R2 bucket private. The Access application and Worker must agree on host, team, audience and eligible accounts.
- Check [Göttingen attribution](../../README.md#facsimiles) on each volume. Public scan responses include a source link and shelfmark. For future volumes extend the published route list, verified METS keys, counts, source links and tests together. No legacy R2 import runs on a public request.
- Run `node tests/public-reader.mjs` before deploying. Test all three readers, their About panels, facsimiles and published data without sign-in. Check that a signed-out request for the editor is challenged and that temporary staging URLs are closed. Keep all Worker configuration, transferred packets, journal and snapshots private.

### Edition access and future hostnames

Use a dedicated Cloudflare Access application for the exact Calov hostname and the `/editor` path with its descendants. The Library administrator policy is shared with a separate service. Never add ordinary editors to it. Only the separate **Calov reviewers** policy should admit invited editor addresses. Enable the email PIN identity provider for that application. Do not use wildcard email, public bypass or a common policy across unrelated editions.

The signed token supplies identity. The private roster at `calov/editor/team-v1.json` supplies the role, checked on every private request. The original configured administrator stays fixed, including for setup. A missing roster gives access only to that administrator. A roster update uses a conditional write and records the latest administrator action with a snapshot. Set `EDITOR_POLICY_URL` inside the private Worker's existing settings to the exact Cloudflare policy edit URL for the Calov-only policy. The admin page uses this shortcut and never receives a Cloudflare API key. An operator must still save address changes in both places.

For the planned `calov.editions.wls.edu` cutover, configure its DNS, TLS, Worker routing and a dedicated exact-host Access application for `/editor` under the same Access team. Apply the Calov policies and confirm path coverage before activation. Set the production Worker variable `CALOV_CUSTOM_AUD` to that application's audience. The alternate host stays disabled until this value is set. Preserve the original `REVIEW_HOST`, which is also the encryption context for the installed GitHub App. The two addresses share only this edition's team and records. Check signed-out denial, email sign-in, publication verification and reader URLs on the new host before retiring the old address. Remove the variable and route to back out of a failed cutover.

Each different edition needs a separate deployment, its own explicit host and Access application audience, policy, administrator, private storage namespace, publishing credentials and fixed source target. Adapt the Calov-specific code and tests before reusing it. No parent-domain membership is inferred from a hostname or request parameter. An editor of two editions must be approved independently in both.

### Publishing and recovery

The [editor workflow](editor.md) distinguishes **Editor** (save and submit), **Publisher** (can publish personal drafts), and the fixed **Administrator** (also reviews submitted drafts, manages the roster and maintains the GitHub connection). All can review shared cases. Keep the account, email and notes private.

- **Private state.** Each draft is an immutable object under `calov/editor/drafts/`. A conditional update of `calov/editor/journal-v1.json` links it to the verified editor, records the event and arbitrates the single pending publication. The original inline administrator draft remains usable until its next transition. Older events are under `calov/editor/audit/`. The private record distinguishes the editor, approving account, and any recovery actor. The app includes the server-generated draft UUID in the public commit message as `Correction-Ref`. The public correction schema is unchanged. Case decisions record their actor separately, with earlier states linked under `calov/editor/decisions/`.
- **Source access.** The private app is installed on `wlslibrary/calov` only. It has Contents read/write and metadata read. The Worker requests a short-lived repository token on the server and fixes the branch to `main` and file to `editions/calov-systema/corrections.json`. GitHub authorizes repository contents as a whole. The Worker enforces the narrower path and seven-field record format. The commit uses the app identity. Private audit details stay out of the commit.
- **Recovery.** On each publication the Worker validates the exact saved draft, checks the current reader and source, records intent, conditionally commits against the expected file revision, checks the resulting file again and conditionally activates the reader. If a response is lost, the editor can resume the same draft. If an independent source edit intervened, inspect the file history and the private journal. Preserve both versions. Reconcile by a reviewed revert of the interfering change or a full reviewed build. Never silently overwrite a newer source or discard a pending publication. If write permission is revoked or branch rules change, restore approved access or use the institutional review process.
- **Backups.** Preserve the roster, private journal, per-user draft objects, linked audit pages, immutable history snapshots, active reading set, decisions and their earlier states in the protected backup. The dashboard’s decision export covers case decisions only. A snapshot alone does not establish publication. Keep private keys, the encryption secret and connection records out of the public repository. Reinstall from the owner account if credentials are lost.

### One-time administrator setup

The existing connection persists across releases. Do this only when establishing an installation.

1. Protect the editor and all descendants with Cloudflare Access and keep preview access disabled. Configure a fresh random 32-byte value, encoded as 64 lowercase hex characters, as the production-only Worker secret `CALOV_APP_WRAP`. Preserve this binding on later releases. Changing it without a migration makes the encrypted key unreadable.
2. Sign in to the private site as its authorized Library administrator and to GitHub as the repository owner. Visit `/editor/setup`, prepare registration and create the private app. A short-lived registration challenge ties the callback to the administrator. The Worker wraps the app credential using AES-GCM and stores only the sealed credential in private R2 at `calov/editor/connection-v1.json`.
3. Choose **Only select repositories** and select just `wlslibrary/calov`. Verify metadata read and Contents write access. Leave webhooks disabled. Choose **Verify connection** on return. This checks the installation, token scope and current source against the live reader without publishing an edit. Use the same verification after each release. Never commit or paste credentials into source files.

### Updating the editor without replacing the reading data

Run `python3 tests/editor-fixture.py` and `node tests/github-app.mjs`. For editor-only updates, `python3 hosting/editor_bundle.py` writes a replacement script section to standard output. Use it only when the reading files, validator and shared compilation code are unchanged. The inline bundle includes the HTML, scripts and styles for the dashboard, text editor and team page. Use a full release for changes to other assets.

Preserve the current Worker source privately. Copy the existing volume array and release string verbatim into the template placeholders `/* VOLUMES */[]` and `/* BUILD */''`. Replace the section starting with `// BEGIN CALOV EDITOR BUNDLE` up to the line preceding `return serve;` in the reading closure. For the first upgrade only the previous marker is `// Included by edition.py`. If the active Worker still has the temporary Göttingen reader credit overlay, preserve its entire section from the TEI preservation comment through the final asset response in serve. Retire that overlay only when the next full build contains the credited pages. Verify the full result, original reader revision, R2 binding, secret and access controls before deployment. Keep the previous version for rollback.

### Full release

Run the following from the repository root with a fresh destination outside the checkout.

```sh
PRIVATE_STAGE="$(mktemp -d)"
python3 hosting/edition.py --out "$PRIVATE_STAGE"
node tests/edition.mjs "$PRIVATE_STAGE"
```

1. Finish pending publications and reconcile every editor’s draft and submission. Freeze publishing while packaging and deploying the release. Confirm that the checked-out correction file agrees with the intended GitHub revision and any already published changes. A full release packages that file. Resolve any discrepancy first. Record and retain the current known-good deployment, including configured media handler and private settings, outside Git.
2. Assemble the temporary transfer Worker by replacing the single `export default {` of that current production module with `stage.fragment`. First restore temporary whole-host Access for staging, including authenticated transfer paths. Deploy under those restrictions. Use the signed-in `/stage` form for every numbered packet, in full. Confirm its Stored receipt. Keep the earlier reader live during the transfer. An interruption calls for restoring the preceding production deployment.
3. Independently assemble the final Worker from the original known-good production module. Replace the complete section from `// BEGIN CALOV EDITION` through `const previousCalov = {` inclusive with `edition.fragment`. For the first migration only, the old marker is `// BEGIN CALOV SERIES`. Keep the preceding authenticated configuration and following media handler intact. Never embed a transfer Worker in the production bundle.
4. Restore the public reader only after the production module is active and editor protection is confirmed. Check all reading routes, distant references, facsimiles, glossary and cross-volume destinations. Check the dashboard count, a private case and paired text in the editor. Verify the publishing connection and private history. Check that Save draft and Publish remain separate. Exercise publication and conflict handling with the isolated test fixture. Avoid introducing synthetic edits into production. Verify the temporary transfer paths return 404 and unauthorized requests cannot reach the private register.
5. Restore the preceding production version if any check fails. Retain earlier R2 objects. Preserve the source commit, version, checks and a separate decision backup privately. For a correction-only rollback, restore the intended reading as a new draft, review and publish through the dashboard.

## Historical configurations

The remaining examples describe previous private releases. Follow the public release instructions above for the current site.

## Earlier combined Review 3 installation

The [series build](review-3.md) creates the three private sites together. The root serves Volume I. The paths `/v02/` and `/v03/` serve II and III. Each data revision has its own URL. Earlier data paths continue to work for readers with a previously loaded page. Keep Access on the entire hostname and keep the existing signed-assertion, audience, host and reviewer checks.

Run this from the repository root after the full build, using a fresh private directory outside the checkout.

```sh
PRIVATE_STAGE="$(mktemp -d)"
python3 hosting/series.py --out "$PRIVATE_STAGE"
node tests/series.mjs "$PRIVATE_STAGE"
```

The generator checks the declared build inputs and asset hashes, then compresses each asset independently. The test uses a synthetic reviewer, rejects unauthorized and damaged transfers, and reconstructs every static response. The new text sits in immutable, digest-addressed R2 packets. These files contain private reading data. Keep them and the configured Worker outside Git.

1. Record the current read-only version for rollback. Verify the active editor matches that version. Preserve the existing protected three-volume media and earlier reader module. For a new volume, first extend and verify its private image mapping under the same checks. The series generator handles only the reading files.
2. For the first update replace the single `export default {` in that trusted module with `stage.fragment`. For later releases start with the current module and replace the complete wrapper from `// BEGIN CALOV SERIES` through `const previousCalov = {` inclusive. Preserve any earlier data routes still in use, or schedule the refresh and tell reviewers to reload. Construct staging and final versions independently. Never nest a staging wrapper inside a final deployment.
3. Deploy the staging version. The preceding base reader stays online. Use the protected `/stage` page to paste each numbered text file in full. Verify the corresponding Stored receipt for every packet. The form accepts only this release's exact digest and length at each position. No image writes are part of this update.
4. Deploy the independently assembled `read-only.fragment` version. Test every Contents menu, a distant section, bilingual links, cross-volume navigation, the image viewer and the source notice. Confirm `/stage` and `/_import` are closed. Verify that sign-in still protects media as well as text. Restore the previous read-only deployment if any check fails, including an interrupted transfer.
5. Record the active version, release fingerprints and checks privately. Keep earlier objects for rollback. Retain independent backups of all scans. I and II have a pinned GitHub fallback for missing originals. III requires restoration to R2. No change to reviewer access or source retention is implicit in a series update.

## Earlier three-volume installation · Review 2

The same protected Worker serves the first volume at the root, [Volume II](volume-02.md) under `/v02/` and [Volume III](volume-03.md) under `/v03/`. The Contents menu links all three. Search and Index apply to the open volume. Keep Access in place across the entire installation, including media and staging paths.

Build all three readers. Run the [Volume III checks](volume-03.md#rebuild-and-check) and confirm that the first two data revisions agree with their review receipts. The first volume uses an earlier data prefix on the running installation, as described below. Verify it against the current module. Keep the trusted read-only deployment for rollback. Use a fresh private directory outside the checkout.

```sh
python3 publisher/volume.py --site-only
python3 publisher/volume_two.py --site-only
python3 hosting/add-volume.py --volume 3 --site build-private/v03/site \
  --first-site build-private/site --second-site build-private/v02/site \
  --first-data-prefix 9a30c66a5862ab25069f --out "$PRIVATE_STAGE"
```

The third-volume generator produces two fragments, each to replace the single `export default {` in the same trusted two-volume read-only module. Build each version from that baseline independently. It requires the existing private R2 images at the Volume III METS fingerprint. It never imports images.

1. Deploy the temporary staging version under the existing Access checks. The two earlier readers remain available. Use the protected transfer page for the numbered reader packets. Check every receipt.
2. Deploy the read-only version. Check all three Contents menus, a distant text section, a scan and an index link. Confirm the temporary paths `/stage` and `/_import` return 404 to an authorized reviewer. Keep the route protected against anonymous requests.
3. If a check fails, restore the saved read-only deployment. Retain earlier text and image objects for rollback. Keep generated modules, storage packets and review copies outside Git.

## Earlier two-volume installation


The protected dashboard Worker serves Volume I at the root and [Volume II](volume-02.md) under `/v02/`. Both use Reader 0.5.0 and private R2 storage. Select a volume in Contents. Search and Index apply to the open volume. Keep the same Access rules across all paths.

[Volume I Review 2](volume-01-review-2.json) was built with reader version 0.4.0. The later 0.5.0 build included that version number in the data fingerprint. Its prefix is `9a30c66a5862ab25069f`. Changing just that field in the Review 2 data reproduces the deployed revision. Use the running reader's data path when linking the volumes. An incorrect path lets the opening page display while later sections fail to load.

Run the [Volume II build and checks](volume-02.md#rebuild-and-check) and build the Volume I site. Run `node tests/add-volume.cjs`. Keep all generated deployment files outside the repository. Set `PREVIOUS` to the trusted read-only module and `PRIVATE_STAGE` to a new private directory.

```sh
python3 hosting/add-volume.py --site build-private/v02/site \
  --first-site build-private/site --previous "$PREVIOUS" --out "$PRIVATE_STAGE"
```

With `--previous`, the generator reads the active Volume I data path, preserves both current readers during transfer and checks for a recognized revision. For a fragment-only build, omit `--previous` and supply `--first-data-prefix` with the 20 hexadecimal characters from the original Volume I directory. The fragments require the original dashboard module and its Access checks. The new menu overlays the first-volume entry page, manifest and an empty text section for the two closing images. All previous text and image objects stay in place.

1. Keep the working read-only release for rollback. Activate the temporary module only on the protected installation. Use the authenticated transfer form and confirm each numbered storage receipt. Existing verified packets with identical hashes can be reused.
2. Activate the read-only module. Check that the temporary `/stage` and `/_import` routes return 404 for an authorized reviewer. Check that anonymous requests cannot reach the reader.
3. Follow both volume links. In Volume I, open the index of authors on leaf 1296 and run a full Latin search. In Volume II, search English for “middle knowledge,” open the question on printed page 516, and compare the Latin, English and scan on leaf 678, and follow an erratum on leaf 720 to its proposed destination and back. Confirm that moving panes leaves the scan on the same page.

## Original Volume I hosting plan

**Design adopted 18 December 2026.** Keep versioned TEI, translations, authority records, build code, tests and manifests in GitHub. Use Cloudflare Workers Static Assets for the generated reader and a dedicated private R2 Standard bucket for the images. The browser requests one page at a time. The Worker reads images through a private binding. Only WLS-approved reviewers may reach the reader, its data or its images.

The files in [hosting](../../hosting/) are deployment inputs. Committing them does not provision a bucket, change DNS, change GitHub visibility, pay for a plan or publish an edition. The [Göttingen review](volume-01.md#image-distribution-needs-a-decision) covers the existing GitHub deposit, hosting, derivatives, reuse and public release separately. Confirm authorization for private cloud storage before uploading scans. Preserve the notice, still at local sequence 0001, with every collection. Keep the source package and its checksums in a separate institutional backup.

## Sizes and costs

The source inventory contains 1,346 JPEGs totaling 1,067,702,128 bytes. Across the ten reading samples, the average transfer falls from 983 KB for the original to 243 KB for a 960-pixel WebP. Use the 180-pixel thumbnail for lists and the original JPEG on zoom. Compare fine type, Greek and Hebrew against the original. Retain uncropped coordinates for highlighting.

At those sample derivative sizes, estimate 1.4 GB per volume including the originals. Twelve similar volumes would use about 17 GB for one set. A conservative budget of $0.0185/GB-month allows about $0.32/month for 17 GB before any free allowance. This estimate excludes extra retained sets, other account usage, request overages, domain costs and optional paid plans. Each successive media release stores a complete set. Reuse the same set for text-only changes.

Check [R2 prices](https://developers.cloudflare.com/r2/pricing/) and [Worker quotas](https://developers.cloudflare.com/workers/platform/limits/) before deployment. R2 Standard currently includes 10 GB-month, one million Class A operations and ten million Class B operations per month. Internet egress is free. Other WLS projects may already use these allowances. Workers Free allows 20,000 static files per version, 25 MiB per file and 100,000 Worker requests per day. **Every private request runs the Worker**, including static assets, so monitor the shared daily budget. A future authorized public build could use direct static delivery and caching under separate configuration and permissions.

## First review deployment

The private review runs on a dedicated `workers.dev` hostname with Access covering the entire Worker. Preview URLs are off. A separate Access application uses the existing Library administrator policy and 24-hour sessions. The Worker also requires the exact host, a valid signed application assertion from the expected team, and the approved Library email address. Preserve both checks. No link from a public site, shared bucket, public object endpoint or change to a different library service is needed.

The first installation used the dashboard. It serves the **same 1,394 generated files** from a compressed copy in private R2 through [the dashboard adapter](../../hosting/dashboard.mjs). This installation has no Static Assets binding. The [Wrangler configuration](../../hosting/wrangler.example.jsonc) below is the preferred path when an authenticated build environment is available. Its custom-domain example is a separate deployment choice. Do not run that template unchanged against the review Worker. When moving the existing hostname to Static Assets, retain its Access application and Worker name, enable only that protected route, keep previews disabled, preserve the email restriction and recheck every access path. The generic Worker relies on the application's allowlist for reviewer selection.

**Images.** The initial set uses original JPEGs only. When a smaller reading copy is missing the protected request redirects to the full JPEG. The importer fixes the Git source commit, METS fingerprint, filenames, file lengths and historical MD5 values. It refuses a conflicting stored copy. Each missing original is copied once to `calov/<METS-SHA256>/v01/<sequence>/full.jpg`. A complete import lets the reader retrieve existing objects without fetching the originals from GitHub. A missing object can still trigger a recovery read from the pinned GitHub source. Keep the separate institutional backup. The derivative workflow below uses its own manifest fingerprint and requires an explicit change of media release. Avoid keeping duplicate release sets longer than the approved rollback window.

### Reproduce a dashboard installation

Run the following in a complete checkout after building Volume I. Supply the exact deployment values privately. Keep the generated scripts, packet files and review URL outside public version control.

```sh
umask 077
STAGE=$(mktemp -d)
python3 hosting/import_scans.py --output "$STAGE/import-scans.mjs"
python3 hosting/dashboard.py --importer "$STAGE/import-scans.mjs" \
    --team "$ACCESS_TEAM" --aud "$ACCESS_AUD" --host "$REVIEW_HOST" \
    --email "$REVIEW_EMAIL" --out "$STAGE/release"
node tests/import-scans.cjs
node tests/dashboard.cjs --importer "$STAGE/import-scans.mjs"
```

1. Check the deployment account, review hostname, private bucket and `SCANS` binding. Verify signed-out denial before sending content. Record the previous read-only Worker version and its media namespace. Leave the original sources intact.
2. Deploy the generated `worker.mjs` privately. An authenticated Library reviewer can paste each numbered text packet into `/stage`. Check the receipt for each number. The Worker requires the same origin, exact length and SHA-256 for every packet. Only the fixed content-addressed keys can be written. The first build uses 41 packets. Retry the same packet if needed.
3. Deploy `read-only.mjs` immediately after staging. This removes the packet form and disables client writes. The protected reader can fill a missing original on first use. For a new image set the optional command below builds a temporary Worker to copy and verify all originals in advance. Its protected `/_import` page processes up to three groups of five at a time. Stop on a checksum conflict. Observe any source rate limit before resuming at the first incomplete group. Save the final count privately and restore `read-only.mjs` when finished.

```sh
python3 hosting/scan-stage.py --importer "$STAGE/import-scans.mjs" \
    --bundle "$STAGE/release/read-only.mjs"
node --check "$STAGE/release/import-only.mjs"
```

4. Test the signed-out paths described below. In the authorized session check a distant scan, an untranscribed leaf, the basic HTML fallback, the page selector, TEI downloads and whole-volume search. A changed, incomplete or failed section must never yield a false zero. For this revision a Latin search for *cognitionis* with default folding finds 19 matches. The proposed *Eternal salvation* record links 89 passages. These counts describe this version of the data.
5. Archive the build receipt for the actual deployment, full manifest, verified generated files and deployment record. To roll back, use the prior read-only version with its own stored objects. Do not roll back to an import form. Removing a live route does not purge previous code versions or private R2 data.

## Updating a protected reader

[Review 2](volume-01-review-2.json) uses 65 compressed packets for the 1,394 site assets. [Review 1](volume-01-review-1.json) uses 41. The 1,346 original scans are shared across both. This is a text update. Keep the existing Access application, reviewer allowlist, Worker, binding, hostname and media release unchanged. Ensure preview URLs remain disabled. A commit to this repository does not deploy the site.

1. Follow the generation commands above in a new private folder. For a running site retain the previous trusted read-only module and generate a temporary update module with the following command.

```sh
python3 hosting/stage-update.py --previous "$PREVIOUS/read-only.mjs" --release "$STAGE/release"
```

2. Run the dashboard test above. It verifies that the previous landing page works before and after the new packets are stored. The helper refuses a change to access settings, scan inventory, or serving code. Handle any such migration separately.
3. In the existing protected Worker deploy only the generated `stage-update.mjs` for the transfer. Verify that the current reader is still available. The signed-in staging form accepts only the numbered packets whose lengths and checksums match the new build. Check the receipt for every number. If interrupted, return to the previous read-only module. Staged objects use immutable content keys and may be retried.
4. After all receipts, deploy the **new** `read-only.mjs`. Confirm the form is unavailable. Reopen the reader and check the revision in About against the build receipt. Review 2 has 8,896 drafts on 1,331 leaves. Test an English search outside the pilot, related concepts, a distant scan and the basic HTML. Verify signed-out denial. Avoid caching the prior shell in a long-lived browser tab by reloading it after the switch.
5. Keep the new and previous read-only modules, private deployment identifiers and object sets available for rollback. Never commit generated deployment modules. The underlying versioned English and annotation files in Git are publicly readable.

## Static Assets and optimized image preparation

Run from the root of the existing GitHub Desktop checkout. Use Python 3.11+, ImageMagick 7 with WebP support and Node.js 22+. No service credentials are required for these local steps.

```sh
python3 publisher/volume.py
python3 tests/test_media.py
node tests/worker.cjs
python3 hosting/media.py prepare --pilot
python3 hosting/media.py prepare
```

The optional pilot generates 33 objects in `build-private/media-pilot/`. The complete command checks the pinned METS, file order and historical JPEG digests, then generates 4,038 objects and `build-private/media/manifest.json`. It copies the originals unchanged and computes SHA-256 for each object. The manifest SHA-256 identifies the set. Missing or mismatched scans stop the process. These checks concern JPEGs. The historical PAGE XML checksum discrepancies remain a separate [editorial issue](pilot.md). Keep the resulting media manifest, the static file hashes, Git revision and tool versions with the release record. Run the full preparation only when the image set changes.

## Private infrastructure and upload

1. In the WLS account, choose a dedicated, unused review hostname in a Cloudflare zone. Configure a [Cloudflare Access self-hosted application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) for **the entire hostname** before routing any traffic. Use an explicit allowlist of reviewers with an approved sign-in provider. Check for bypass policies or more specific applications. Record the team slug and the application's audience tag. Keep the public and review environments separate.
2. Create a dedicated private R2 Standard bucket in the default jurisdiction. Keep public access, `r2.dev`, bucket domains and automatic expiration off. Use a [bucket-scoped Object Read & Write token](https://developers.cloudflare.com/r2/api/tokens/) for ingestion. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` in the local environment through a secure credential manager. Keep credentials outside Git, the build output and command history. The Worker requires only the bucket binding.
3. Install the [S3 client](https://developers.cloudflare.com/r2/examples/aws/boto3/) in a local virtual environment and run the uploader. Substitute the private bucket name. Record the installed package versions, then clear the upload credentials when finished.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install "boto3>=1.36,<2"
.venv/bin/python hosting/media.py upload --bucket YOUR_PRIVATE_BUCKET
```

The uploader validates all 1,346 JPEGs against the source and all staged files against the manifest. It writes only under `calov/<MEDIA_RELEASE>/v01/` with [conditional creation](https://developers.cloudflare.com/r2/api/s3/api/#object-level-operations). An interrupted run can be repeated with the same staged bytes. The uploader verifies every object by reading it back, including any pre-existing key. It never deletes or replaces objects. Stop on a checksum failure. Use only a **verified** release hash for deployment.

## Deploy, check and restore

1. Copy the template with `cp hosting/wrangler.example.jsonc build-private/wrangler.jsonc` for the first deployment. Set the private bucket name, the same bare hostname in both places, the team slug, Access application AUD and verified media release hash. Give other editions distinct Worker names, application audiences and storage. Keep the config in the ignored folder. Inspect the generated `build-private/site/` file list. Only this directory is part of the static deployment. Keep the image staging tree, private logs, secrets and tools outside it.
2. Leave `workers_dev` and `preview_urls` disabled. Keep [Worker-first routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) enabled. Confirm Access protects the hostname and that no extra routes, branch previews or cache rules expose the review build. The Worker verifies the [signed Access assertion](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) against the team's keys and checks the audience, issuer, expiry and user identity. It permits GET and HEAD only. Missing credentials, invalid signatures and expired tokens fail closed.
3. Use an authenticated, WLS-approved [Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/) installation. Check the account, project, bindings and assets using `wrangler deploy --dry-run --config build-private/wrangler.jsonc`. A real deployment creates a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) and DNS records. When authorized, run `wrangler deploy --config build-private/wrangler.jsonc`. Archive the version ID, asset hashes, config and matching media manifest. Deploy directly from the verified build folder. This avoids cloning the historical image repository on every deployment.
4. From a signed-out browser, test the home page, one actual data file and `/media/v01/0050/reading.webp`. Expect an Access challenge or denial for all three. Also check HEAD. No alternate URL should serve the data. From an allowed account confirm pages 1 and 2, full-resolution zoom, the source notice, the search index and the blank leaf. Verify that `/media/v01/` cannot list objects. Compare the served scan with the manifest. Run the [reader checks](reader.md#reader-checks-for-every-edition).
5. For rollback, restore the previous [Worker version](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) or redeploy its saved static tree and configuration. Retain its corresponding R2 prefix. Verify Access, DNS and storage separately because restoring a Worker does not restore external infrastructure. Repeat the signed-out and signed-in checks. If privacy is in doubt, deny access first and restore only after verification.

For subsequent volumes, add the appropriate METS fingerprint, page count, volume route and tests. Use release-specific media keys and include only approved outputs. Keep review assets inaccessible to anonymous readers even after an independently approved public edition launches.
