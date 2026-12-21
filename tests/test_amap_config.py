"""Local AMap settings are reloaded without putting credentials in tracked assets."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from device_registry import RegistryError
from platform_server import amap_config


class AmapConfigTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'amap.local.json'
        env = patch.dict('os.environ', {'AMAP_KEY': '', 'AMAP_SECURITY_CODE': ''})
        env.start()
        self.addCleanup(env.stop)

    def write(self, data):
        self.path.write_text(json.dumps(data), encoding='utf-8-sig')

    def test_missing_config(self):
        self.assertEqual(amap_config(self.path), {'key': '', 'securityCode': ''})

    def test_file_changes_are_reloaded(self):
        self.write({'key': 'first-key', 'securityCode': 'first-code'})
        self.assertEqual(amap_config(self.path)['key'], 'first-key')
        self.write({'key': ' changed-key ', 'securityCode': ' changed-code ', 'private': 'ignored'})
        self.assertEqual(amap_config(self.path), {'key': 'changed-key', 'securityCode': 'changed-code'})

    def test_environment_takes_priority(self):
        self.write({'key': 'file-key', 'securityCode': 'file-code'})
        with patch.dict('os.environ', {'AMAP_KEY': ' env-key '}):
            self.assertEqual(amap_config(self.path), {'key': 'env-key', 'securityCode': 'file-code'})
        self.path.write_text('malformed local file', encoding='utf-8')
        with patch.dict('os.environ', {'AMAP_KEY': 'env-key', 'AMAP_SECURITY_CODE': 'env-code'}):
            self.assertEqual(amap_config(self.path), {'key': 'env-key', 'securityCode': 'env-code'})

    def test_invalid_config_has_no_secret_in_error(self):
        for data in ('["private-value"]', '{"key": 42, "secret": "private-value"}', '{"private-value":'):
            self.path.write_text(data, encoding='utf-8')
            with self.assertRaises(RegistryError) as caught:
                amap_config(self.path)
            self.assertNotIn('private-value', str(caught.exception))


if __name__ == '__main__':
    unittest.main()
