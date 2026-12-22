# SNOMED CT Explorer

Browse the SNOMED CT International Edition Snapshot in this Next.js app. Search for an English term, synonym, or exact concept ID. Filter by semantic tag, active status, or availability of a written definition. Concept pages include GB and US term preferences, direct parents and children, inferred attributes, and International Edition ICD-10 map entries.

## Run locally

Use Node.js 22.13 or newer. Install the dependencies with the package manager declared in `package.json` if they are missing. From the `snomed` folder, run:

```powershell
npm.cmd run dev
```

Open [localhost:3000](http://localhost:3000). On other platforms, use `npm run dev`.

The first start indexes the Snapshot in the parent folder. The December 2026 release takes about 800 MB for the index, in addition to the extracted RF2 files. Later starts reuse the index for the same release. The app reads it locally and uses GB English for display terms. Search includes English descriptions across both dialects.

To index a different International Edition Snapshot, pass the extracted release folder (the directory containing both `Snapshot` and `release_package_information.json`):

```powershell
$env:SNOMED_RF2_ROOT = 'C:\SNOMED\extracted-release'
npm.cmd run dev
```

For a production-mode run, index the release first:

```powershell
npm.cmd run index:snomed
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1
```

Stop the app before changing the indexed release. Keep the RF2 files and the generated `.snomed` index private under the terms of your SNOMED CT license.
