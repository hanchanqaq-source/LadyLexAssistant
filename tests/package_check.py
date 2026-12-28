"""Inspect installer outputs without opening an account or invoking a game action."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_STORED
import os
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
BUILD=ROOT/'.cache/toolchain/build-tools/android-15'
os.environ['JAVA_HOME']=str(next((ROOT/'.cache/toolchain/jdk').glob('jdk*')))
os.environ['PATH']=str(Path(os.environ['JAVA_HOME'])/'bin')+os.pathsep+os.environ['PATH']


class Packages(unittest.TestCase):
    def test_control_is_isolated_and_only_local_models_are_bundled(self):
        for linked in (False,True):
            package='io.ladylex.link' if linked else 'io.ladylex.assistant'
            apk=ROOT/'packages'/('太太助手-Android-联动.apk' if linked else '太太助手-Android-普通.apk')
            self.assertTrue(apk.is_file())
            with ZipFile(apk) as z:
                self.assertIsNone(z.testzip())
                self.assertEqual('res/xml/linked.xml' in z.namelist(),linked)
                self.assertEqual('res/drawable/linked_icon.xml' in z.namelist(),linked)
                self.assertEqual('assets/lady/jobs.json' in z.namelist(),linked)
                self.assertIn(b'Apache License',z.read('assets/lady/jna-apache.txt'))
                self.assertIn(b'Java Native Access',z.read('assets/lady/jna.txt'))
                for abi in ('arm64-v8a','x86_64'):
                    for lib in ('jnidispatch','MaaFramework'):
                        self.assertIn('lib/'+abi+'/lib'+lib+'.so',z.namelist())
                import io
                with ZipFile(io.BytesIO(z.read('assets/lady/engine.zip'))) as engine:
                    names=engine.namelist()
                    self.assertTrue(any(n.startswith('model/ocr/') for n in names))
                    self.assertEqual(any(n.startswith('pipeline/') for n in names),linked)
                for file in (ROOT/'web').rglob('*'):
                    if file.is_file():
                        self.assertEqual(z.read('assets/'+file.relative_to(ROOT/'web').as_posix()),file.read_bytes())
            with tempfile.TemporaryDirectory(dir=ROOT/'.cache') as stage:
                check=Path(stage)/'verified.apk'
                shutil.copyfile(apk,check)
                permissions=subprocess.check_output([BUILD/'aapt.exe','dump','permissions',check])
                manifest=subprocess.check_output([BUILD/'aapt.exe','dump','xmltree',check,'AndroidManifest.xml'])
                names=set(re.findall(rb"uses-permission: name='([^']+)'",permissions))
                self.assertEqual(names,{b'android.permission.FOREGROUND_SERVICE',
                                        b'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION'} if linked else set())
                self.assertEqual(permissions.count(b'uses-permission:'),len(names))
                self.assertEqual(b'io.ladylex.assistant.ScreenShare' in manifest,linked)
                self.assertIn(package.encode(),permissions)
                self.assertIn(b'1.3.0',manifest)
                self.assertIn(b'io.ladylex.link',manifest)
                self.assertEqual(b'BIND_ACCESSIBILITY_SERVICE' in manifest,linked)
                self.assertEqual(b'io.ladylex.assistant.GameService' in manifest,linked)
                self.assertIn(b'android.intent.action.SEND',manifest)
                self.assertNotIn(b'instrumentation',manifest)
            subprocess.run([BUILD/'apksigner.bat','verify',apk],check=True)
            subprocess.run([BUILD/'zipalign.exe','-c','4',apk],check=True)
    def test_native_app_and_verified_runtime_are_portable(self):
        for file in ['太太助手.exe','runtime/desktop/Microsoft.Web.WebView2.Core.dll',
                     'runtime/desktop/Microsoft.Web.WebView2.WinForms.dll','runtime/desktop/WebView2Loader.dll',
                     'runtime/MRA/python/python.exe']:
            p=ROOT/file
            self.assertTrue(p.exists(),file)
            with p.open('rb') as f:
                self.assertEqual(f.read(2),b'MZ')
        self.assertEqual(sha256((ROOT/'.cache/verified-MRA-win-x86_64-PiCLI-v3.2.7.zip').read_bytes()).hexdigest(),
                         '1dcbf5c5b4ee815912eca55d4d4f83366c8422959e8373b5c71a9cae02d0ad3d')

    def test_android_assets_certificate_and_permission_budget(self):
        apk=ROOT/'packages/太太助手-Android-普通.apk'
        self.assertTrue(apk.exists())
        with ZipFile(apk) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(z.getinfo('resources.arsc').compress_type,ZIP_STORED)
            self.assertEqual(len(z.namelist()),len(set(z.namelist())))
            for file in (ROOT/'web').rglob('*'):
                if file.is_file():
                    self.assertEqual(sha256(z.read('assets/'+file.relative_to(ROOT/'web').as_posix())).digest(),
                                     sha256(file.read_bytes()).digest())
            self.assertIn('classes.dex',z.namelist())
        subprocess.run([BUILD/'apksigner.bat','verify',apk],check=True)
        subprocess.run([BUILD/'zipalign.exe','-c','4',apk],check=True)
        # Windows aapt uses narrow argv. Inspect a byte-identical ASCII alias.
        with tempfile.TemporaryDirectory(dir=ROOT/'.cache') as stage:
            check=Path(stage)/'verified.apk'
            shutil.copyfile(apk,check)
            permissions=subprocess.check_output([BUILD/'aapt.exe','dump','permissions',check])
        self.assertNotIn(b'uses-permission:',permissions)
        self.assertIn(b'io.ladylex.assistant',permissions)

    def test_mra_is_unmodified_and_signed(self):
        apk=ROOT/'packages/MRA-android-universal-MFWAPP-v3.2.7.apk'
        self.assertEqual(sha256(apk.read_bytes()).hexdigest(),
                         'e4b56dabc6449e6056a34f39aa35f9addcfc911058324d8b13b229e54d3b8fe2')
        data=subprocess.check_output([BUILD/'apksigner.bat','verify','--print-certs',apk])
        self.assertIn(b'0c9aa5ccb97a786dbd3dde22afd3ac54c03e7e8e2f19c8161c0c5b2f202a61ec',data)


if __name__=='__main__':
    unittest.main()
