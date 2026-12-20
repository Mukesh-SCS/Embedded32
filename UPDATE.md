# Embedded32 2.0.0 upgrade and release guide

This change set starts at Git commit `90121da9cacf53bd98b5d2de4feffcf5b6af4b0f`. It prepares the ten public packages for version 2.0.0. A push to GitHub and an npm release are separate operations.

## Apply the update in Windows PowerShell

Start in the root of your existing clone. Save current work before applying anything.

```powershell
git status --short
git rev-parse HEAD
```

If the working tree is clean and the commit matches the one above, use the following commands. The ZIP contains only changed and new files, with no enclosing folder. Keep `.git` and your existing Git remote.

```powershell
git switch -c vehicle-lab-v2
Expand-Archive -LiteralPath "$HOME\Downloads\Embedded32-Updates.zip" -DestinationPath . -Force
git add -A
git diff --cached --stat
git diff --cached --check
```

If your clone has advanced, use the separate patch on a clean branch **instead of extracting the update ZIP**. The check must pass before you apply it.

```powershell
git switch -c vehicle-lab-v2
git apply --check --index "$HOME\Downloads\Embedded32.patch"
if ($LASTEXITCODE -eq 0) { git apply --index "$HOME\Downloads\Embedded32.patch" }
git diff --cached --stat
```

If the patch fails, compare the affected files with the full ZIP and merge your local changes. The full ZIP is a standalone source snapshot without Git history. You only need one update method.

## Verify before merging

Open `apps/site/public/vehicle-lab.html` directly in a browser. For the full check use Node.js 22 or 24 and run the commands one at a time, stopping if a check fails.

```powershell
npm ci
npm run format:check
npm run verify
npm run release:dry-run -- --skip-verify --tag next
```

The dry run builds and inspects the package contents. It does not publish. For the separate browser suite, run `npx playwright install chromium` followed by `npm run test:e2e`. To create an example outside your working tree, run the following command with a new output filename.

```powershell
npx embedded32-tools simulate vehicle/overheat --duration 5 --out "$HOME\Downloads\warning.json"
```

Expect a coolant reading of 112 °C and a warning with SPN 110 and FMI 16. Run `npm run site`, open the demo and import the trace.

The docs checks regenerate TypeDoc output under `docs/api` and Next.js can rewrite `apps/site/next-env.d.ts`. Review the staged source separately. Avoid staging build products or traces. Commit only the reviewed index.

```powershell
git diff --cached --stat
git commit -m "Add offline vehicle lab and correct CAN and J1939 simulation"
git switch main
git pull --ff-only origin main
git merge --ff-only vehicle-lab-v2
git push origin main
```

Stop if a command fails. If main has moved or requires review, push the feature branch and open a pull request. Avoid force pushes. A successful Pages deployment with GitHub Actions enabled serves the lab at [the project site](https://mukesh-scs.github.io/Embedded32/vehicle-lab.html).

## Publish the public workspaces

1. Review [the changelog](CHANGELOG.md), add the actual release date to it and `CITATION.cff` when releasing, and verify the version is still available for all ten packages. The npm root and five private workspaces stay private.
2. Check the [npm organization](https://www.npmjs.com/settings/embedded32/packages), GitHub environment `npm-publish` and repository release credentials. The provided workflow reads `NPM_TOKEN` from GitHub secrets. Keep tokens out of the repository.
3. In **GitHub Actions → Release → Run workflow**, select the verified branch, `dist_tag=next` and `bump_preview=none`. Enter `DRY_RUN` in the required confirmation field to rehearse. Check the build and package reports.
4. When ready, run the workflow again with `confirm_publish=PUBLISH`. Approve the environment if configured. Choose `next` to test on npm before changing `latest`. Use `latest` only if you intend the public default install to switch to v2 immediately.
5. For a `next` release, verify `npm view @embedded32/tools dist-tags` and try `npx --yes --package=@embedded32/tools@2.0.0 embedded32-tools lab` outside the repository. After validation, promote the same version using `npm dist-tag add @embedded32/tools@2.0.0 latest` and the corresponding command for each of the other nine packages. Lerna skips already published versions. Re-running the release job does not promote an existing tag.

See [release process](docs/maintainers/release-process.md) for package names. Running `npm publish` in the private repository root is the wrong command.

## Breaking changes for v1 users

| Area                         | Migration                                                                                                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public packages              | Keep the ten public JavaScript packages on the same major version. The tools and root declare Node.js 20.9 or later. Private C and Python clients were outside this update.                                                      |
| EEC1                         | Decode SPN 190 at zero-based index 3, little-endian, 0.125 rpm per count. Use index 2 for actual engine torque. Check `isValid` before displaying a value.                                                                       |
| Temperature and transmission | Coolant is the first ET1 byte minus 40. Use ETC1 for output shaft speed and ETC2 for current gear. The compact simulator assigns custom payloads to `0xFF10` through `0xFF16`.                                                   |
| Faults                       | DM1/DM2 begin with two lamp bytes, followed by four bytes per diagnostic code. CM=1 legacy fields remain uninterpreted. Review SPN lookups because unsupported or mislabeled entries were removed.                               |
| Traces                       | Regenerate older synthetic fixtures that used the v1 layout. The JSON envelope alone cannot identify a wrong byte layout. Raw standard CAN frames stay raw.                                                                      |
| Transport                    | Invalid frame lengths, bytes and identifiers are rejected by the virtual CAN port. The built-in J1939 port refuses addressed multi-packet sends. BAM broadcast is the supported long-message path.                               |
| Profiles                     | Use `loadBuiltinProfile('basic-truck')` for packaged profiles and `loadProfile(path)` for files. Set unique active source addresses and valid positive timing intervals. Only the engine overheat flag has a modeled fault.      |
| Runtime and dashboard        | The core CAN gateway now uses a named virtual bus. The dashboard bridge uses local simulation on 127.0.0.1 port 9001. Both dashboard entry points use millisecond timestamps.                                                    |
| CLI                          | The learning commands use process-local simulation. Filters accept hex. `j1939 send` is loopback only. Choose an explicit SocketCAN source for passive monitoring. JSON and CSV dump formats are supported. PCAP is unavailable. |

## Teaching scope

The five exercises illustrate selected concepts. OBD-II covers three service 01 readings. UDS uses a scripted VIN exchange with ISO-TP segmentation. LIN covers one unconditional frame, and CAN arbitration compares two standard data IDs. The virtual bus does not model electrical behavior, physical bit timing or a complete vehicle. The overheat threshold is an example for teaching. Physical devices and manufacturer-specific encodings require independent validation.

For background see [Linux J1939 addressing](https://docs.kernel.org/networking/j1939.html), [an EEC1 message layout](https://pcswebsite.s3.amazonaws.com/resources/PCS%20J1939%20Messages%20v2_1.pdf), [DM1 structure](https://www.csselectronics.com/pages/j1939-73-dm1-diagnostic-message-dtc), [OBD-II PID examples](https://www.csselectronics.com/pages/obd2-pid-table-on-board-diagnostics-j1979) and [LIN 2.2A](https://www.lin-cia.org/fileadmin/microsites/lin-cia.org/resources/documents/LIN_2.2A.pdf).
