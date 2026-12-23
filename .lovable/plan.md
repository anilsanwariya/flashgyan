# Plan: Patch two transitive dependencies

## Scope

Change only `package.json` (if overrides are necessary), `bun.lock`, and `package-lock.json`. Do not change application code, tests, documentation, or any other dependency versions.

Current verified state:
- `bun.lock` has `@xmldom/xmldom` 0.8.13 and `es-toolkit` 1.47.1.
- `package-lock.json` has `@xmldom/xmldom` 0.8.13 and `es-toolkit` 1.49.0.
- `package.json` keeps Mammoth at `^1.12.3`, Mermaid at `^11.16.1`, and SheetJS at the pinned CDN tarball `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`.
- `package-lock.json` is stale and still records SheetJS 0.18.5. The update must not reintroduce that npm release; the existing pinned CDN build remains the SheetJS dependency.

## Dependency updates

1. Use package-manager commands scoped to `@xmldom/xmldom` and `es-toolkit`, without adding either as a direct application dependency.
2. Resolve `@xmldom/xmldom` to exactly 0.8.15, remaining on 0.8.x and within Mammoth's accepted `^0.8.6` range.
3. Resolve `es-toolkit` to 1.54.0 or a later 1.x release, remaining within Mermaid's accepted `^1.45.1` range.
4. First attempt lockfile-only transitive updates. If either package does not move to the required version, add only the needed override to `package.json`:
   - `"@xmldom/xmldom": "0.8.15"`
   - `"es-toolkit": "^1.54.0"`
   Then update both lockfiles with the package managers.
5. Do not run a general dependency upgrade. Review both lockfile diffs and remove unrelated resolution churn. Keep Mammoth, Mermaid, and all other direct dependency specifications unchanged. Preserve the existing SheetJS 0.20.3 CDN tarball in the manifest and lockfiles rather than replacing it with an npm release.

## Verification

1. Inspect the installed dependency tree and both lockfiles to confirm:
   - `@xmldom/xmldom` is 0.8.15 everywhere.
   - `es-toolkit` is at least 1.54.0 and below 2.0.0 everywhere.
   - Mammoth and Mermaid retain their existing manifest versions.
   - SheetJS remains `xlsx` 0.20.3 from the exact pinned CDN URL.
2. Run the dependency advisory scan and confirm the two requested advisories no longer apply; do not alter unrelated findings.
3. Run `oj typecheck -b --noEmit` and confirm it passes.
4. Run `bun run build` and confirm the production build passes.
5. Review `git diff --check` and the final diff to ensure only the permitted manifest/lockfile changes are present, then commit those changes with a message describing the two transitive security updates.
