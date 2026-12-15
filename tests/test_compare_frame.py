import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

SCRIPT = Path(__file__).parent.parent / "skills/figma-elementor-fidelity/scripts/compare-frame.py"


class CompareFrameTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)

    def compare(self, frame, page):
        Image.new("RGB", frame, (255, 0, 0)).save(self.dir / "frame.png")
        Image.new("RGB", page, (0, 0, 255)).save(self.dir / "page.png")
        result = subprocess.run(
            [sys.executable, SCRIPT, self.dir / "frame.png", self.dir / "page.png", self.dir / "out.png"],
            capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(result.returncode, 0, result.stderr)
        with Image.open(self.dir / "out.png") as out:
            return out.convert("RGB"), result.stdout

    def test_layout(self):
        out, _ = self.compare((100, 80), (100, 100))
        self.assertEqual(out.size, (348, 100))
        self.assertEqual(out.getpixel((50, 40)), (255, 0, 0))
        self.assertEqual(out.getpixel((174, 40)), (0, 0, 255))
        red, _, blue = out.getpixel((298, 40))
        self.assertAlmostEqual(red, 127, delta=1)
        self.assertAlmostEqual(blue, 127, delta=1)

    def test_shorter_image_is_padded_with_gray(self):
        out, _ = self.compare((100, 80), (100, 100))
        self.assertEqual(out.getpixel((50, 90)), (128, 128, 128))

    def test_2x_export_is_scaled(self):
        out, stdout = self.compare((200, 160), (100, 80))
        self.assertEqual(out.size, (348, 80))
        self.assertIn("frame 200x160, scaled to 100x80", stdout)

    def test_never_claims_a_verdict(self):
        _, stdout = self.compare((100, 80), (100, 80))
        self.assertIn("page 100x80", stdout)
        self.assertNotRegex(stdout.lower(), "pass|match|identical")


if __name__ == "__main__":
    unittest.main()
