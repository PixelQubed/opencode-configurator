# Releasing

A release is published to npm by the [`Publish to npm`](../.github/workflows/publish.yml) workflow, never from a
laptop. The workflow has two jobs:

- **qualify** installs from the lockfile with no install scripts, runs `bun run check`, checks that the committed GUI
  bundle is reproduced byte for byte, audits production dependencies, packs the tarball and verifies its contents.
  It has read-only repository rights.
- **publish** runs only when asked, only on `main`, in the `npm-publish` environment. It downloads the tarball the
  qualify job verified, checks its SHA-256 and publishes it with an npm trusted-publishing token and provenance. It
  runs none of the repository's code.

The dist-tag follows the version: a version with a hyphen (`1.1.0-rc.1`) goes to `next`, any other to `latest`.

## One-time setup

These steps are done once, by the owner, in this order. Nothing here has been done yet.

### 1. The GitHub repository

Create `PixelQubed/opencode-configurator` (public), push `main` and the release tag, and add an environment named
`npm-publish` under **Settings → Environments**. Limiting the environment to the `main` branch, and adding yourself
as a required reviewer, means a publish needs your approval even when the workflow is started.

### 2. Hold the package name with a placeholder

npm lets you configure a trusted publisher only for a package that already exists. The `staging/` folder holds a
placeholder with no code: version `0.0.0-staging.1`, a README that says what it is, and the licence.

```powershell
cd staging
```

```powershell
npm publish --access public --tag staging
```

npm asks for your second factor. Publish it from your own account; the workflow cannot, because it has no trusted
publisher yet.

npm points `latest` at the first version a package has, whatever tag it was published under. Until 1.0.0 is
published, `npm install @pixelqubed/opencode-configurator` without a version therefore resolves to the placeholder,
which installs nothing usable. The README and the installation guide always name the version, and step 5 tidies this
up.

### 3. Configure the trusted publisher

On npmjs.com, open the package, then **Settings → Trusted publishing**, choose **GitHub Actions** and enter:

| Field | Value |
| --- | --- |
| Organization or user | `PixelQubed` |
| Repository | `opencode-configurator` |
| Workflow filename | `publish.yml` |
| Environment name | `npm-publish` |

Then, under **Publishing access**, choose to require two-factor authentication and disallow tokens. The workflow
does not need a token: trusted publishing uses a short-lived one minted for the run.

## Each release

1. On a feature branch, set the version in `package.json` (and `package-lock.json`), add the changelog entry, and
   update `docs/qualification.md` with what was checked.
2. Run the checks and pack the revision locally:

   ```powershell
   npm run check
   ```

   ```powershell
   node scripts/pack.mjs HEAD
   ```

   The pack goes to `release/` with its SHA-256 beside it. Optionally repeat the build on Linux (see
   [qualification.md](qualification.md)); the hash must match.
3. Merge to `main` and tag the merge commit `v<version>`. Push both.
4. Qualify without publishing, and read the tarball's SHA-256 from the run summary:

   ```powershell
   gh workflow run publish.yml --repo PixelQubed/opencode-configurator --ref main -f publish=false
   ```

5. Publish that exact tarball:

   ```powershell
   gh workflow run publish.yml --repo PixelQubed/opencode-configurator --ref main -f publish=true -f sha256=<sha256 from step 4>
   ```

   Approve the `npm-publish` deployment if you made yourself a required reviewer. The run fails rather than publish if
   the Linux pack differs from the hash given, or if the version is already on npm.
6. Attach the tarball and its `.sha256` from the run's artefact to a GitHub release for the tag.

After the first real release, retire the placeholder:

```powershell
npm deprecate @pixelqubed/opencode-configurator@0.0.0-staging.1 "Placeholder only. Install 1.0.0 or later."
```

```powershell
npm dist-tag rm @pixelqubed/opencode-configurator staging
```

## Check a release

```powershell
npm view @pixelqubed/opencode-configurator dist-tags
```

`latest` must name the new version. The package page on npmjs.com shows a provenance badge that links to the
workflow run. Download the tarball (`npm pack @pixelqubed/opencode-configurator@<version>`) and compare its SHA-256
with the one the workflow verified.
