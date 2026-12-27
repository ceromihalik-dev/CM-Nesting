#!/bin/bash
set -euo pipefail
export CHROME_BIN="${CHROME_BIN:-$(command -v chromium || true)}"
python3 build.py
node docs/handbuch.cjs --check
node tests/dxf.test.js
node tests/regressions.js
node tests/native_test.cjs
python3 tests/svg_test.py --reference
python3 tests/nest_validation.py
python3 tests/export_test.py
python3 tests/dxf093.py
python3 tests/export_panel093.py
python3 tests/checks093.py
python3 tests/zones093.py
python3 tests/controls094.py
python3 tests/fillreports094.py
python3 tests/fillers094.py
python3 tests/manual095.py
python3 tests/zones095.py
python3 tests/library095.py
python3 tests/fill095.py
python3 tests/layout095.py
python3 tests/dxf_clearance095.py
node tests/solver096.js
python3 tests/machines096.py
python3 tests/estlcam096.py
python3 tests/pool096.py
python3 tests/home096.py
python3 tests/guide097.py
python3 tests/performance097.py
python3 tests/units097.py
python3 tests/interaction.py
python3 tests/demo_test.py
python3 tests/dwg_worker_test.py
python3 tests/step_test.py --extra
python3 tests/combined_cad.py
python3 tests/desktop_test.py
python3 tests/info_test.py
python3 tests/advanced_validation.py
python3 tests/editor_test.py
python3 tests/viewer_test.py --extra
python3 tests/viewer_integration.py
python3 tests/reports_test.py
python3 tests/production_test.py
python3 tests/operation_test.py
python3 tests/workspace_test.py
python3 tests/import_limit.py
node tests/update_test.cjs
python3 tests/installer_test.py
python3 tests/history098.py
python3 tests/inventory098.py
node tests/revision_native098.cjs
python3 tests/revision098.py
python3 tests/estlcam098.py
python3 tests/reverse099.py
python3 tests/import099.py
python3 tests/groups099.py
