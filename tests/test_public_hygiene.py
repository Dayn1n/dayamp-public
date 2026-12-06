#!/usr/bin/env python3
"""Unit tests for DayAmp public-release hygiene gate & clean-room exporter."""
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

import check_public_hygiene  # noqa: E402
import export_clean_room  # noqa: E402


class TestPublicHygiene(unittest.TestCase):
    def test_repo_passes_public_hygiene(self):
        findings = check_public_hygiene.scan_tree(ROOT)
        self.assertEqual(findings, [], f"Public hygiene gate failed:\n" + "\n".join(findings[:20]))

    def test_hygiene_catches_leaks_in_temp_tree(self):
        with tempfile.TemporaryDirectory() as td:
            p = pathlib.Path(td)
            (p / "src").mkdir()
            sample = "\n".join([
                'const pl = "spotify:" + "playlist:" + "1234567890abcdef123456";'.replace('" + "', ""),
                "// " + "/home" + "/alice/secret",
                'const h = "' + "myrealbox.tail99887" + ".ts.net" + '";',
                'const ip = "' + "100.101" + ".102.103" + '";',
                'const em = "' + "someone" + "@gmail.com" + '";',
            ]) + "\n"
            (p / "src" / "bad.js").write_text(sample, encoding="utf-8")
            findings = check_public_hygiene.scan_tree(p)
            joined = "\n".join(findings)
            self.assertIn("spotify:playlist:", joined)
            self.assertIn("local machine path", joined)
            self.assertIn("non-placeholder Tailscale host", joined)
            self.assertIn("Tailscale CGNAT IP", joined)
            self.assertIn("personal/local email", joined)

    def test_clean_room_export_stages_and_passes_gate(self):
        with tempfile.TemporaryDirectory() as td:
            out_dir = pathlib.Path(td) / "export"
            zip_path = pathlib.Path(td) / "dayamp.zip"
            res = export_clean_room.export_clean_room(ROOT, out_dir, zip_path=zip_path)
            self.assertGreater(res["files"], 50)
            self.assertTrue((out_dir / "IDEAS_AND_ARCHITECTURE.md").is_file())
            self.assertFalse((out_dir / ".git").exists())
            self.assertTrue(zip_path.is_file())
            self.assertEqual(check_public_hygiene.scan_tree(out_dir), [])


if __name__ == "__main__":
    unittest.main()
