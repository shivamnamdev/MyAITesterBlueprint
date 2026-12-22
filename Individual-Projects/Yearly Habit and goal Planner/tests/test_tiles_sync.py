"""The tile source list lives in two places (web/tiles_logic.js and tools/dashboard_prefs.py). Keep them equal."""

import re
import unittest
from pathlib import Path

import tests.helpers  # noqa: F401  (puts tools/ on sys.path)
import dashboard_prefs

JS = (Path(__file__).resolve().parent.parent / "web" / "tiles_logic.js").read_text(encoding="utf-8")


class TilesSyncTests(unittest.TestCase):
    def test_sources_match(self):
        block = JS[JS.index("const SOURCES = {"):JS.index("const DEFAULTS")]
        keys = re.findall(r"^    (\w+): \{ label:", block, re.M)
        self.assertEqual(sorted(keys), sorted(dashboard_prefs.TILE_SOURCES))

    def test_types_sizes_ranges_match(self):
        for name, py in (("TYPES", dashboard_prefs.TILE_TYPES), ("SIZES", dashboard_prefs.TILE_SIZES), ("RANGES", dashboard_prefs.TILE_RANGES)):
            m = re.search(rf"const {name} = \[(.*?)\]", JS)
            self.assertEqual(re.findall(r'"([^"]+)"', m.group(1)), list(py), name)


if __name__ == "__main__":
    unittest.main()
