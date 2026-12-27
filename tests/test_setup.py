from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from scripts.prepare import extract, ensure_package, bind_player


class SetupTests(unittest.TestCase):
    def test_pinned_artifact_in_offline_cache_kept_when_valid_and_rejected_if_modified(self):
        with TemporaryDirectory() as root:
            p=Path(root)/'cache.bin'
            p.write_bytes(b'checked')
            fingerprint=sha256(b'checked').hexdigest()
            ensure_package(p,'https://example.invalid/archive',fingerprint,True)
            p.write_bytes(b'corrupt')
            with self.assertRaises(ValueError):
                ensure_package(p,'https://example.invalid/archive',fingerprint,True)
            self.assertEqual(p.read_bytes(),b'corrupt')

    def test_extract_never_overwrites_runtime(self):
        with TemporaryDirectory() as root:
            p=Path(root)/'data.zip'
            dest=Path(root)/'target'
            with ZipFile(p,'w') as z:z.writestr('lib/文档.txt','info')
            extract(p,dest)
            item=dest/'lib/文档.txt'
            self.assertEqual(item.read_text(),'info')
            item.write_text('custom')
            extract(p,dest)
            self.assertEqual(item.read_text(),'custom')

    def test_traversal_rejected_without_partial_extraction(self):
        with TemporaryDirectory() as root:
            p=Path(root)/'data.zip'
            dest=Path(root)/'target'
            with ZipFile(p,'w') as z:
                z.writestr('new','safe')
                z.writestr('../escapes','bad')
            with self.assertRaises(ValueError):extract(p,dest)
            self.assertFalse(dest.exists())
            self.assertFalse((Path(root)/'escapes').exists())

    def test_bind_only_named_dedicated_player_no_credentials_or_replacement(self):
        info=dict(name='战舰少女R · 太太',created_timestamp=98765,index="0",adb_host_ip='127.0.0.1',adb_port=16384)
        with TemporaryDirectory() as root:
            path=Path(root)/'mumu.json'
            for wrong in [dict(index='3'),dict(name='别的游戏'),dict(adb_port=8080),dict(adb_host_ip='192.168.1.9')]:
                with self.assertRaises(ValueError):bind_player({**info,**wrong},Path(root),path)
            self.assertFalse(path.exists())
            bind_player({**info,'pid':9999},Path(root),path)
            self.assertEqual(json.loads(path.read_text('utf8')),{'created':98765,'native':str(Path(root))})
            with self.assertRaises(FileExistsError):
                bind_player({**info,'created_timestamp':98766},Path(root),path)
