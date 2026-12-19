"""History remains available by default, including after MQTT ingest and restart."""
from contextlib import redirect_stderr
from functools import partial
import http.client
from http.server import ThreadingHTTPServer
import io
import json
from pathlib import Path
import socket
import sys
import tempfile
import threading
import time
import unittest

import paho.mqtt.client as mqtt

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from device_registry import DeviceRegistry
from platform_server import LocalBroker, PlatformHandler, configure_server, parse_args


class RetentionTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name).resolve()
        self.addCleanup(self.temp.cleanup)
        for name in ['users.json', 'platform.json', 'devices.json']:
            (self.root / name).write_bytes((ROOT / name).read_bytes())
        self.database = self.root / 'platform.sqlite3'
        self.registry = DeviceRegistry(self.database, self.root)
        self.user = self.registry.account('developer', '123456')
        self.device, self.secret = self.registry.create(self.user, {
            'id': 'retention-check', 'name': '历史保留验证', 'sceneId': 'pig-house', 'location': '测试区'})

    def seed_old(self, days, value=12):
        received = int((time.time() - days * 86400) // 60) * 60
        with self.registry.connect() as db:
            db.execute('INSERT INTO readings(device,received,payload) VALUES (?,?,?)',
                       (self.device['id'], received, json.dumps({'temperature': value})))
            self.registry.hourly_apply(db, self.device['id'], received, {'temperature': value})
        return received

    def assert_old_saved(self, received):
        with self.registry.connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM readings WHERE received=?', (received,)).fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM readings_hourly WHERE hour=?', (received // 3600 * 3600,)).fetchone()[0], 1)

    def test_default_keeps_old_data_on_ingest_and_restart(self):
        recent_old = self.seed_old(120)
        distant_old = self.seed_old(1500, 13)
        self.assertEqual((self.registry.retention_days, self.registry.hourly_retention_days), (0, 0))
        self.registry.ingest(self.device['id'], b'{"temperature":24}')
        self.assert_old_saved(recent_old)
        self.assert_old_saved(distant_old)
        restarted = DeviceRegistry(self.database, self.root, import_demo=False)
        self.assertEqual(restarted.retention_days, 0)
        self.assertEqual(restarted.hourly_retention_days, 0)
        history = restarted.history(self.user, self.device['id'], distant_old - 60, distant_old + 60)
        self.assertEqual(len(history['readings']), 1)
        self.assertEqual(history['retentionDays'], 0)

    def test_old_history_snapshot_and_summaries_are_queryable(self):
        old = self.seed_old(1500)
        history = self.registry.history(self.user, self.device['id'], old - 60, old + 60)
        self.assertEqual(len(history['readings']), 1)
        device = next(d for d in self.registry.snapshot(self.user) if d['id'] == self.device['id'])
        self.assertEqual(len(device['readings']), 1)
        for bucket in ['minute', 'hour', 'day', 'month']:
            summary = self.registry.summary(self.user, self.device['id'], old - 3600, old + 3600, bucket)
            self.assertEqual(summary['retentionDays'], 0)
            self.assertEqual(len(summary['slots']), 1)
            self.assertEqual(summary['slots'][0]['metrics']['temperature']['avg'], 12)

    def test_explicit_positive_limits_still_apply(self):
        self.registry.retention_days = 1
        self.registry.hourly_retention_days = 2
        old = self.seed_old(4)
        self.assertEqual(self.registry.history(self.user, self.device['id'], old - 60, old + 60)['readings'], [])
        self.assertEqual(self.registry.summary(self.user, self.device['id'], old - 60, old + 60)['slots'], [])
        self.registry.ingest(self.device['id'], b'{"temperature":25}')
        with self.registry.connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM readings WHERE received=?', (old,)).fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM readings_hourly WHERE hour=?', (old // 3600 * 3600,)).fetchone()[0], 0)

    def test_hourly_summary_is_unlimited_when_raw_limit_is_explicit(self):
        self.registry.retention_days = 1
        old = self.seed_old(1500)
        self.registry.ingest(self.device['id'], b'{"temperature":25}')
        summary = self.registry.summary(self.user, self.device['id'], old - 3600, old + 3600)
        self.assertEqual(summary['retentionDays'], 0)
        self.assertEqual(summary['slots'][0]['metrics']['temperature']['avg'], 12)

    def test_cli_and_config_accept_unlimited_and_reject_invalid_values(self):
        self.assertEqual(parse_args([]).retention_days, 0)
        self.assertEqual(parse_args(['--retention-days', '0']).retention_days, 0)
        self.assertEqual(parse_args(['--retention-days', '7']).retention_days, 7)
        config = self.root / 'settings.json'
        config.write_text(json.dumps({'retention_days': 0}), encoding='utf-8')
        self.assertEqual(parse_args(['--config', str(config)]).retention_days, 0)
        for value in [-1, 3651, False, None]:
            config.write_text(json.dumps({'retention_days': value}), encoding='utf-8')
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                parse_args(['--config', str(config)])

    def test_platform_api_reports_unlimited(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(PlatformHandler, monitors={}, directory=str(ROOT)))
        configure_server(server, self.registry, parse_args(['--no-mqtt', '--mqtt-bind', '127.0.0.1']))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            conn = http.client.HTTPConnection('127.0.0.1', server.server_port, timeout=5)
            conn.request('GET', '/api/platform')
            response = conn.getresponse()
            data = json.loads(response.read())
            conn.close()
            self.assertEqual(response.status, 200)
            self.assertEqual(data['retentionDays'], 0)
            self.assertEqual(data['hourlyRetentionDays'], 0)
        finally:
            server.shutdown()
            server.server_close()

    def test_mqtt_uses_the_same_unlimited_policy(self):
        old = self.seed_old(1500)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        broker = LocalBroker(self.registry, '127.0.0.1', port)
        broker.start()
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=self.device['id'])
        client.username_pw_set(self.device['id'], self.secret)
        connected = threading.Event()
        accepted = []
        def on_connect(client, userdata, flags, reason, properties):
            accepted.append(not reason.is_failure)
            connected.set()
        client.on_connect = on_connect
        try:
            client.connect('127.0.0.1', port, 10)
            client.loop_start()
            self.assertTrue(connected.wait(5))
            self.assertEqual(accepted, [True])
            client.publish(self.registry.topic(self.device['id']), '{"temperature":23}', qos=1).wait_for_publish(5)
            deadline = time.monotonic() + 5
            while True:
                with self.registry.connect() as db:
                    fresh = db.execute('SELECT COUNT(*) FROM readings WHERE received>?', (time.time() - 120,)).fetchone()[0]
                if fresh:
                    break
                if time.monotonic() > deadline:
                    self.fail('MQTT sample was not persisted.')
                time.sleep(.05)
            self.assert_old_saved(old)
        finally:
            client.disconnect()
            client.loop_stop()
            broker.close()


if __name__ == '__main__':
    unittest.main()
