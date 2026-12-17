"""User-entered interval records, independent of live device telemetry."""
import json
import math
import time
from device_registry import RegistryError


class ManualDataStore:
    def __init__(self, registry):
        self.registry = registry
        with registry.connect() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS manual_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device TEXT NOT NULL COLLATE NOCASE,
                    start REAL NOT NULL, end REAL NOT NULL,
                    values_json TEXT NOT NULL, note TEXT NOT NULL,
                    author TEXT NOT NULL, created REAL NOT NULL);
                CREATE INDEX IF NOT EXISTS manual_records_time
                    ON manual_records(device, start, end);
            ''')

    @staticmethod
    def interval(start, end):
        try:
            if isinstance(start, bool) or isinstance(end, bool):
                raise ValueError
            start, end = float(start), float(end)
            if not all(map(math.isfinite, (start, end))) or not 0 <= start < end <= 253402214400:
                raise ValueError
        except (ValueError, TypeError, OverflowError):
            raise RegistryError('请选择有效的开始和结束时间，结束时间必须晚于开始时间。') from None
        return start, end

    def create(self, user, device_id, data):
        self.registry.authorize(user, write=True)
        if not isinstance(data, dict):
            raise RegistryError('录入内容格式不正确。')
        start, end = self.interval(data.get('start'), data.get('end'))
        values, note = data.get('values'), data.get('note', '')
        if not isinstance(values, dict) or not 1 <= len(values) <= 50:
            raise RegistryError('请至少填写一个指标，最多 50 个。')
        for key, value in values.items():
            if not isinstance(key, str) or not key.strip() or len(key) > 80 or isinstance(value, bool) \
                    or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > 1e12:
                raise RegistryError('指标名称或数值无效。')
        if not isinstance(note, str) or len(note) > 500:
            raise RegistryError('备注最多 500 字。')
        with self.registry.connect() as db:
            row = self.registry.row(db, device_id)
            self.registry.authorize(user, row, write=True)
            if row['deleted']:
                raise RegistryError('设备已删除。', 404)
            cursor = db.execute('INSERT INTO manual_records(device,start,end,values_json,note,author,created) '
                                'VALUES (?,?,?,?,?,?,?)',
                                (row['id'], start, end, json.dumps(values, ensure_ascii=False),
                                 note.strip(), user['id'], time.time()))
            return {'id': cursor.lastrowid}

    def list(self, user, device_id, start, end):
        self.registry.authorize(user)
        start, end = self.interval(start, end)
        with self.registry.connect() as db:
            row = self.registry.row(db, device_id)
            self.registry.authorize(user, row)
            rows = db.execute('SELECT * FROM manual_records WHERE device=? AND start<? AND end>? '
                              'ORDER BY start,id LIMIT 501', (row['id'], end, start)).fetchall()
        return {'records': [dict(id=r['id'], start=r['start'], end=r['end'],
                                 values=json.loads(r['values_json']), note=r['note']) for r in rows[:500]],
                'truncated': len(rows) > 500}
