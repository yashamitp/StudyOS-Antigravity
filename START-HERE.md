# StudyOS for Antigravity

Extract the entire ZIP into your intended development folder. Open that folder in Antigravity. Keep `StudyOS-Antigravity.md` next to `studyos-reference`. The ZIP already contains all previous designs and the two login designs.

## Paste this in Antigravity

> Read StudyOS-Antigravity.md in full and implement it in this workspace. Inspect all twelve PNGs in studyos-reference/screens and the matching HTML, CSS, tokens, original assets and React login source before you write UI code. Treat the desktop designs as fixed. Reuse the assets and convert the references into working, responsive components backed by PostgreSQL. Start with working authentication and the full Linux lab journey. Continue through all six milestones, run the visual comparison and functional tests, fix failures and keep IMPLEMENTATION.md current. Never overwrite the reference images. Report anything you cannot verify.

## Inspect the design offline

Open `studyos-reference/index.html` after extraction. Choose a light or dark preview or open a full-resolution PNG. The first five pages are inspectable desktop layouts with sample values. They look best in a 1440 × 960 viewport. The login preview also adapts to a phone. You can switch between themes, show or hide the password, check the session preference and test form validation. Use dummy values. The preview does not create accounts, submit credentials or start a real session.

## Continue a later development session

> Read StudyOS-Antigravity.md and IMPLEMENTATION.md. Inspect the current Git diff and latest test results. Resume at the first unfinished acceptance criterion. Reuse completed work, preserve the visual references, rerun affected checks, and continue through the remaining milestones.

## Engineering notes

- The prompt is the build specification. The reference folder is input material. Keep it outside the web root. A production frontend, server and database are the work Antigravity will build.
- The React component imports its own CSS. Copy the login source and the assets tree with the same relative paths, or update the URLs. Bind the dark prop and the root dark class to the same theme state. Supply real onSignIn, optional onGoogle and recovery/registration routes. Omit previewOnly in production. The offline preview files are examples only.
- The reference HTML uses static CSS to pin the approved viewport. Use responsive rules for app layouts and semantic elements for real controls. Never ship the samples as an authenticated workspace.
- The comparison helper expects a supported Node.js release with CommonJS loading of pixelmatch, plus pngjs and pixelmatch at the repo root. Reference checks ran with Node 24, pngjs 7.0.0 and pixelmatch 7.2.0. Details are in the master prompt.
- The reference library includes local Geist, Inter, DM Mono, Devicon and Lucide assets. Keep their notices. The two Lookout illustrations were created for this design. The demo data describes a fictional study record.
