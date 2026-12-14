# SmartStorage AI

Start here. Read only the files relevant to the current task. Keep this summary short and update it when project decisions, commands or open questions change. Avoid scanning generated files, fixtures, dependencies and presentation material for routine UI work.

## Product decisions

- Discuss changes with the user in Arabic. Keep the UI in Turkish.
- The active UI is the React + Tailwind wizard in web/. It is the only frontend. Reports and dashboard navigation were removed from the React UI.
- Steps 1–4 preview up to 2000 files and compare three plans. Step 5 (Onay) executes only individually confirmed actions from the selected plan via /approve and smartstorage/execution.py. DELETE is permanent. MOVE needs a real separate volume. MOVE and ZIP verify content before removing the source. Never approve actions on user files during testing.
- Önem puanı uses a 0–9 slider. Default 5. Manual values are 1–9. Zero applies to verified copies, empty files, stale temporary files and suspected abandoned downloads. Partial downloads (.part/.partial/.download/.crdownload) require 7 days of inactivity and an unused-file probe even at 0 bytes. No special rule for completed downloads or expired backups. smartstorage/temporary.py checks .tmp/.temp files for 7 days of inactivity (creation when available, modification and last access) and probes for locks. Duplicate labeling takes precedence. The API sets autoZero, which takes priority over inherited folder scores. smartstorage/duplicates.py hashes same-size candidates with SHA-256 and uses name and timestamps to choose a reference. Its DELETE option is excluded. Copies default to 0 even under a scored folder. A manual file override wins until reset.
- Nearest manual score wins. Children inherit unless overridden. Reset restores inheritance. High importance increases cost.
- Stage 2 offers one optional time rule in web/src.jsx. Use the scan snapshot in milliseconds (accessed, modified, scannedAt). Default to the newer timestamp, one calendar year and score 3. Apply only on confirmation. Manual file scores and automatic zeros take precedence over the rule, then inherited scores. Merge time scores into /plan before manual overrides. Reset on rescan.
- File locks and KEEP-only classifications were removed. Read checks for hashing and compression estimation do not block other operations.
- Stage 3 cleanupZero defaults on for all automatic zero categories. A zero score fixes DELETE as the only candidate (index 0) in the preview, including empty files. Raising the score removes this selection. General DELETE remains opt-in and duplicate references are exempt. Show cleanup separately if the goal cannot be met.
- KEEP always available. COMPRESS, MOVE and DELETE are optional suggestions. Stage 3 defaults to a simulated volume (500 GiB total, 400 GiB used, any path). Real mode reads an existing writable folder on a different volume via /target and rechecks at /plan. Transfer speed is min(read, write, link) in MiB/s. Reserve max(256 MiB, 5% of free space).
- Objective is balanced by default. Source and balanced require source gain, net excludes MOVE. Net saved = source gain minus destination use. scoring.penalties charges 10 × change in fourth-power fill per disk and, in balanced mode, 3 × unmet net fraction. Keep evaluate and PlanState consistent. Greedy uses marginal costs and caps useful gain at remaining goal.
- Lowest cost among feasible Greedy, Hill Climbing and Simulated Annealing plans wins.

## Where to work

- web/src.jsx contains App, Tree and Plans. web/style.css controls layout.
- dashboard.py serves web/dist and handles /example, /scan and /plan on 127.0.0.1:8765. Scan tokens expire after one hour or eviction. Restart after Python changes.
- smartstorage/importance.py defines valid scores. dashboard.py resolves tree overrides by node index. smartstorage/actions.py builds choices, scoring.py computes costs, pipeline.py runs algorithms, serialize.py produces plan rows.

## Windows PowerShell from the project root

- Setup and build with `npm.cmd --prefix web ci` then `npm.cmd --prefix web run build`. Rebuild after frontend changes.
- Serve with `.\.venv\Scripts\python.exe dashboard.py`. Open http://127.0.0.1:8765.
- With server running, Edge and test_data/demo_kullanici available, run `node web/smoke.mjs` to check the wizard, inheritance, overrides and mobile width.
- Python tests require UTF-8 and a fresh temporary directory within the allowed scan scope.

```powershell
$env:PYTHONUTF8='1'
$base = Join-Path 'test_data' ([guid]::NewGuid().ToString())
.\.venv\Scripts\python.exe -m pytest tests -q -p no:cacheprovider --basetemp=$base
```
