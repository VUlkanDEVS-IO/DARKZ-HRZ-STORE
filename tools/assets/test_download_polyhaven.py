import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("download-polyhaven.py")
SPEC = importlib.util.spec_from_file_location("darkz_download_polyhaven", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class ImageDimensionTests(unittest.TestCase):
    def test_reads_png_dimensions(self):
        header = bytearray(24)
        header[:8] = b"\x89PNG\r\n\x1a\n"
        header[16:20] = (1024).to_bytes(4, "big")
        header[20:24] = (512).to_bytes(4, "big")
        self.assertEqual(MODULE.image_max_dimension(bytes(header), "albedo.png"), 1024)

    def test_unknown_images_fail_closed_to_one_k_budget(self):
        self.assertEqual(MODULE.image_max_dimension(b"not-an-image", "map.webp"), 1024)

    def test_rejects_traversal_in_polyhaven_dependencies(self):
        with self.assertRaises(ValueError):
            MODULE.safe_relative_path("textures/../../outside.bin")


if __name__ == "__main__":
    unittest.main()
