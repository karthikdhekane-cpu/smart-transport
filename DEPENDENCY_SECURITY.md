# Task 01F dependency security assessment

npm audit and npm audit --omit=dev both exited 1 before and after the compatible updates. Counts are npm package findings and include propagated dependency findings.

- Full audit moved from 38 packages (2 critical, 16 high, 19 moderate, 1 low) to 32 packages (1 critical, 13 high, 17 moderate, 1 low).
- Production dependency audit moved from 27 packages (2 critical, 7 high, 17 moderate, 1 low) to 22 packages (1 critical, 6 high, 14 moderate, 1 low).

## Compatible updates

- Next.js and eslint-config-next moved from 14.2.3 to 14.2.35. CVE-2025-29927 was fixed in 14.2.25. Next.js 14 is outside the supported release range, and separate advisories remain. [Vercel advisory](https://github.com/vercel/next.js/security/advisories/GHSA-f82v-jwr5-mffw) · [Support policy](https://nextjs.org/support-policy)
- Updated compatible lockfile resolutions for websocket-driver 0.8.1, node-forge 1.4.4, protobufjs 7.6.6, nanoid 3.3.20, source-map-js 1.2.4, @grpc/grpc-js 1.9.16 and 1.14.7 in their respective trees, and top-level postcss 8.5.34. Next.js still pins its nested PostCSS to 8.4.31.

## Exposure and migration

- Next.js runs the application router, protected layouts, middleware and image optimization configuration. The remaining package findings cover several different deployment or feature conditions. The local run used macOS and loopback, and did not establish whether a future deployment meets every affected condition.
- Firebase 10.14.1 supplies browser Auth and Firestore. Admin 12.7.0 supplies API Auth and Firestore. The production tree includes Node transports and Firebase compat, Functions, Storage, and Realtime Database code. CampBus application paths use modular Auth and Firestore. Paths such as server-side gRPC hosting and Storage are not exercised by the app integration tests.
- React and React DOM are 18.3.1 and had no separate entries in the final npm audit. Next.js still has React Server Component advisories.
- Proposed pinned migration baseline is Next.js 16.4.6 and matching eslint-config-next, React and React DOM 19.3.1, Firebase 13.4.0 and Firebase Admin 14.5.1. These were the stable versions reported by the registry during Task 01F. Confirm a rules-testing library release with a matching Firebase peer before updating. Move lint to the ESLint CLI, migrate async cookies and route params, review middleware-to-proxy behavior and cache semantics, and reverify Mapbox, particle integrations, Firebase session/Firestore SDK behavior, and all emulator and browser suites. Re-audit the target lockfile before approving release. [Next.js 16 migration guide](https://nextjs.org/docs/app/guides/upgrading/version-16)

## Remaining npm findings by installed dependency path

- **@firebase/auth** — moderate, production dependency tree. `node_modules/@firebase/auth-compat/node_modules/@firebase/auth`, `node_modules/firebase/node_modules/@firebase/auth`. Advisory IDs or dependency causes are undici.
- **@firebase/auth-compat** — moderate, production dependency tree. `node_modules/@firebase/auth-compat`. Advisory IDs or dependency causes are @firebase/auth, undici.
- **@firebase/firestore** — high, production dependency tree. `node_modules/@firebase/firestore`. Advisory IDs or dependency causes are @grpc/grpc-js, undici.
- **@firebase/firestore-compat** — high, production dependency tree. `node_modules/@firebase/firestore-compat`. Advisory IDs or dependency causes are @firebase/firestore.
- **@firebase/functions** — moderate, production dependency tree. `node_modules/@firebase/functions`. Advisory IDs or dependency causes are undici.
- **@firebase/functions-compat** — moderate, production dependency tree. `node_modules/@firebase/functions-compat`. Advisory IDs or dependency causes are @firebase/functions.
- **@firebase/rules-unit-testing** — high, full audit only. `node_modules/@firebase/rules-unit-testing`. Advisory IDs or dependency causes are firebase.
- **@firebase/storage** — moderate, production dependency tree. `node_modules/@firebase/storage`. Advisory IDs or dependency causes are undici.
- **@firebase/storage-compat** — moderate, production dependency tree. `node_modules/@firebase/storage-compat`. Advisory IDs or dependency causes are @firebase/storage.
- **@google-cloud/firestore** — moderate, production dependency tree. `node_modules/@google-cloud/firestore`. Advisory IDs or dependency causes are google-gax.
- **@google-cloud/storage** — moderate, production dependency tree. `node_modules/@google-cloud/storage`. Advisory IDs or dependency causes are retry-request, teeny-request.
- **@grpc/grpc-js** — high, production dependency tree. `node_modules/@grpc/grpc-js`. Advisory IDs or dependency causes are GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4.
- **@next/eslint-plugin-next** — high, full audit only. `node_modules/@next/eslint-plugin-next`. Advisory IDs or dependency causes are glob.
- **baseline-browser-mapping** — moderate, full audit only. `node_modules/baseline-browser-mapping`. Advisory IDs or dependency causes are GHSA-w5vr-8v7q-w6rv.
- **brace-expansion** — high, full audit only. `node_modules/brace-expansion`. Advisory IDs or dependency causes are GHSA-3jxr-9vmj-r5cp, GHSA-mh99-v99m-4gvg, GHSA-rgw5-rvv9-x895, GHSA-q2hr-2g5m-vwhr, GHSA-qhr7-859c-m2p7, GHSA-6j4f-fj2g-mc7p.
- **browserslist** — high, full audit only. `node_modules/browserslist`. Advisory IDs or dependency causes are GHSA-c83g-rgw3-j3cx, GHSA-73wf-gq98-2v4g.
- **eslint-config-next** — high, full audit only. `node_modules/eslint-config-next`. Advisory IDs or dependency causes are @next/eslint-plugin-next.
- **fast-xml-parser** — low, production dependency tree. `node_modules/fast-xml-parser`. Advisory IDs or dependency causes are GHSA-474x-hrwr-fgx4.
- **firebase** — high, production dependency tree. `node_modules/firebase`. Advisory IDs or dependency causes are @firebase/auth, @firebase/auth-compat, @firebase/firestore, @firebase/firestore-compat, @firebase/functions, @firebase/functions-compat, @firebase/storage, @firebase/storage-compat.
- **firebase-admin** — moderate, production dependency tree. `node_modules/firebase-admin`. Advisory IDs or dependency causes are @google-cloud/firestore, @google-cloud/storage, uuid.
- **gaxios** — moderate, production dependency tree. `node_modules/gaxios`. Advisory IDs or dependency causes are uuid.
- **glob** — high, full audit only. `node_modules/glob`. Advisory IDs or dependency causes are GHSA-5j98-mcp5-4vw2, GHSA-3g3m-2fjr-6pw4, minimatch.
- **google-gax** — moderate, production dependency tree. `node_modules/google-gax`. Advisory IDs or dependency causes are retry-request, uuid.
- **js-yaml** — high, full audit only. `node_modules/js-yaml`. Advisory IDs or dependency causes are GHSA-h67p-54hq-rp68, GHSA-52cp-r559-cp3m, GHSA-5p4m-2wfm-xmqj, GHSA-2883-xcg3-v3hh.
- **minimatch** — moderate, full audit only. `node_modules/glob/node_modules/minimatch`. Advisory IDs or dependency causes are GHSA-g3hv-75wg-m249.
- **next** — critical, production dependency tree. `node_modules/next`. Advisory IDs or dependency causes are GHSA-9g9p-9gw9-jx7f, GHSA-h25m-26qc-wcjf, GHSA-ggv3-7p47-pfv8, GHSA-3x4c-7xq6-9pq8, GHSA-q4gf-8mx6-v5v3, GHSA-8h8q-6873-q5fj, GHSA-3g8h-86w9-wvmq, GHSA-ffhc-5mcf-pf4q, GHSA-vfv6-92ff-j949, GHSA-gx5p-jg67-6x7h, GHSA-h64f-5h5j-jqjh, GHSA-c4j6-fc7j-m34r, GHSA-wfc6-r584-vfw7, GHSA-36qx-fr4f-26g5, GHSA-m99w-x7hq-7vfj, GHSA-89xv-2m56-2m9x, GHSA-68g3-v927-f742, GHSA-4633-3j49-mh5q, GHSA-4c39-4ccg-62r3, GHSA-p9j2-gv94-2wf4, GHSA-955p-x3mx-jcvp, GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4, GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r, GHSA-pc58-hwjq-p385, postcss.
- **postcss** — high, production dependency tree. `node_modules/next/node_modules/postcss`. Advisory IDs or dependency causes are GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-r28c-9q8g-f849.
- **postcss-selector-parser** — moderate, full audit only. `node_modules/postcss-selector-parser`. Advisory IDs or dependency causes are GHSA-w9m9-85wc-3x92, GHSA-rj75-hqrm-r3gf.
- **retry-request** — moderate, production dependency tree. `node_modules/retry-request`. Advisory IDs or dependency causes are teeny-request.
- **teeny-request** — moderate, production dependency tree. `node_modules/teeny-request`. Advisory IDs or dependency causes are uuid.
- **undici** — high, production dependency tree. `node_modules/undici`. Advisory IDs or dependency causes are GHSA-c76h-2ccp-4975, GHSA-g9mf-h72j-4rw9, GHSA-cxrh-j4jr-qwg3, GHSA-f269-vfmq-vjvj, GHSA-2mjp-6q6p-2qxm, GHSA-vrm6-8vpv-qv8q, GHSA-v9p9-hfj2-hcw8, GHSA-4992-7rv2-5pvq, GHSA-p88m-4jfj-68fv, GHSA-g8m3-5g58-fq7m, GHSA-8xcm-r25x-g524, GHSA-m8rv-5g2x-5cg5, GHSA-v3r7-h72x-cjcm, GHSA-35p6-xmwp-9g52, GHSA-r53p-7pc4-xj5r, GHSA-rfgv-xxqx-mfg5, GHSA-4qv8-2p9j-2685, GHSA-2m5v-pch6-74hx, GHSA-qrxm-fqhp-jwvm, GHSA-9fm3-97px-rjf6, GHSA-vxpw-j846-p89q.
- **uuid** — moderate, production dependency tree. `node_modules/firebase-admin/node_modules/uuid`, `node_modules/uuid`. Advisory IDs or dependency causes are GHSA-w5hq-g745-h8pq.


## Task 01F.1 audit and migration

The production audit taken against the starting checkpoint on 8 December 2026 reported 23 findings (1 critical, 7 high, 15 moderate and 0 low). The prior Task 01F audit reported 22. The migrated production tree has **0 findings** and the command exited 0. The final full audit exited 1 for **one moderate development-only** finding, `postcss-selector-parser@6.1.2` at `node_modules/postcss-selector-parser` (GHSA-rj75-hqrm-r3gf, with the low advisory GHSA-w9m9-85wc-3x92 in the same package). The thresholds are 6.1.5 and 6.1.3 respectively. The selector parser is used by the CSS build tooling.

### Previously critical or high production paths

- **@firebase/firestore (high)** — `node_modules/@firebase/firestore@4.7.3`. Audit entries or dependency causes are @grpc/grpc-js, undici. Upgraded with Firebase to 4.17.2 and applied the scoped gRPC override. CampBus uses modular Firestore.
- **@firebase/firestore-compat (high)** — `node_modules/@firebase/firestore-compat@0.3.38`. Audit entries or dependency causes are @firebase/firestore. Upgraded with Firebase. The previously flagged transport chain is remediated. CampBus imports modular Firestore.
- **@grpc/grpc-js (high)** — `node_modules/@grpc/grpc-js@1.9.16`. Audit entries or dependency causes are GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4. A Firestore-only override selects 1.14.7, above the 1.13.6 patch threshold. Firebase Firestore 4.17.2 otherwise requests ~1.9.0. The override uses the same gRPC major as the existing Admin transport. Firebase emulator integration exercises the client and Admin Firestore paths. Production Firestore was not contacted.
- **firebase (high)** — `node_modules/firebase@10.14.1`. Audit entries or dependency causes are @firebase/auth, @firebase/auth-compat, @firebase/firestore, @firebase/firestore-compat, @firebase/functions, @firebase/functions-compat, @firebase/storage, @firebase/storage-compat. Upgraded to 12.19.0 with the Firestore transport override. CampBus uses Firebase Auth and Firestore.
- **next (critical)** — `node_modules/next@14.2.35`. Audit entries or dependency causes are GHSA-9g9p-9gw9-jx7f, GHSA-h25m-26qc-wcjf, GHSA-ggv3-7p47-pfv8, GHSA-3x4c-7xq6-9pq8, GHSA-q4gf-8mx6-v5v3, GHSA-8h8q-6873-q5fj, GHSA-3g8h-86w9-wvmq, GHSA-ffhc-5mcf-pf4q, GHSA-vfv6-92ff-j949, GHSA-gx5p-jg67-6x7h, GHSA-h64f-5h5j-jqjh, GHSA-c4j6-fc7j-m34r, GHSA-wfc6-r584-vfw7, GHSA-36qx-fr4f-26g5, GHSA-m99w-x7hq-7vfj, GHSA-89xv-2m56-2m9x, GHSA-68g3-v927-f742, GHSA-4633-3j49-mh5q, GHSA-4c39-4ccg-62r3, GHSA-p9j2-gv94-2wf4, GHSA-955p-x3mx-jcvp, GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4, GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r, GHSA-pc58-hwjq-p385, postcss. Next.js 16.5.1 replaces the affected framework release. CampBus exercises the App Router, proxy, and server rendering. Advisory-specific conditions such as Windows hosting and image formats were not reproduced.
- **postcss (high)** — `node_modules/next/node_modules/postcss@8.4.31`. Audit entries or dependency causes are GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-r28c-9q8g-f849. The nested 8.4.31 release disappeared with the Next.js upgrade. The remaining installed PostCSS is 8.5.34. This dependency is used to process application styles.
- **undici (high)** — `node_modules/undici@6.19.7`. Audit entries or dependency causes are GHSA-c76h-2ccp-4975, GHSA-g9mf-h72j-4rw9, GHSA-cxrh-j4jr-qwg3, GHSA-f269-vfmq-vjvj, GHSA-2mjp-6q6p-2qxm, GHSA-vrm6-8vpv-qv8q, GHSA-v9p9-hfj2-hcw8, GHSA-4992-7rv2-5pvq, GHSA-p88m-4jfj-68fv, GHSA-g8m3-5g58-fq7m, GHSA-8xcm-r25x-g524, GHSA-m8rv-5g2x-5cg5, GHSA-v3r7-h72x-cjcm, GHSA-35p6-xmwp-9g52, GHSA-r53p-7pc4-xj5r, GHSA-rfgv-xxqx-mfg5, GHSA-4qv8-2p9j-2685, GHSA-2m5v-pch6-74hx, GHSA-qrxm-fqhp-jwvm, GHSA-9fm3-97px-rjf6, GHSA-vxpw-j846-p89q. The affected 6.19.7 package was removed by the SDK upgrade. CampBus uses Firebase Auth and Firestore, with Node-side SDK behavior exercised locally.
- **websocket-driver (high)** — `node_modules/websocket-driver@0.8.1`. Audit entries or dependency causes are GHSA-j7r2-xppq-m353, GHSA-mxfr-rg9v-vp3c, GHSA-pgmr-8h6h-x8vv. Updated to 0.8.3. This is in the Firebase dependency tree. CampBus does not use the Realtime Database transport directly.

Compatible tooling updates also resolved the audit entries for cross-spawn, brace-expansion and Browserslist. No force, legacy peer mode, production dependency reclassification or advisory suppression was used.

Sources: [Next.js support policy](https://nextjs.org/support-policy), [Next.js 15 migration](https://nextjs.org/docs/app/guides/upgrading/version-15), [Next.js 16 migration](https://nextjs.org/docs/app/guides/upgrading/version-16), [Next.js advisories](https://github.com/vercel/next.js/security/advisories), [Firebase JS releases](https://firebase.google.com/support/release-notes/js), and [Firebase Admin Node releases](https://firebase.google.com/support/release-notes/admin/node). Stable versions and peer constraints were checked against npm. The patched installed Next.js package also contains the framework guides required by AGENTS.md.

## Task 01F.2 selector parser update

The existing compatible range resolved `postcss-selector-parser` from 6.1.2 to 6.1.6, clearing GHSA-rj75-hqrm-r3gf and GHSA-w9m9-85wc-3x92. The full and production audits both exited 0 with zero findings at every severity. Framework and Firebase versions were unchanged.
