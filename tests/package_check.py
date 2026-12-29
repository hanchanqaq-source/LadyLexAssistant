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
    def test_one_app_includes_the_local_models_and_opt_in_controls(self):
        package='io.ladylex.link'
        apk=ROOT/'packages'/'太太助手.apk'
        self.assertTrue(apk.is_file())
        with ZipFile(apk) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(z.getinfo('resources.arsc').compress_type,ZIP_STORED)
            self.assertEqual(len(z.namelist()),len(set(z.namelist())))
            self.assertIn('classes.dex',z.namelist())
            self.assertIn('res/xml/linked.xml',z.namelist())
            self.assertIn('res/drawable/linked_icon.xml',z.namelist())
            self.assertIn('assets/lady/jobs.json',z.namelist())
            self.assertIn(b'Apache License',z.read('assets/lady/jna-apache.txt'))
            self.assertIn(b'Java Native Access',z.read('assets/lady/jna.txt'))
            for abi in ('arm64-v8a','x86_64'):
                for lib in ('jnidispatch','MaaFramework'):
                    self.assertIn('lib/'+abi+'/lib'+lib+'.so',z.namelist())
            import io
            with ZipFile(io.BytesIO(z.read('assets/lady/engine.zip'))) as engine:
                names=engine.namelist()
                self.assertTrue(any(n.startswith('model/ocr/') for n in names))
                self.assertTrue(any(n.startswith('pipeline/') for n in names))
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
                                    b'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION'})
            self.assertEqual(permissions.count(b'uses-permission:'),len(names))
            self.assertIn(b'io.ladylex.assistant.ScreenShare',manifest)
            self.assertIn(package.encode(),permissions)
            self.assertIn(b'1.3.1',manifest)
            self.assertIn(b'io.ladylex.link',manifest)
            self.assertIn(b'BIND_ACCESSIBILITY_SERVICE',manifest)
            self.assertIn(b'io.ladylex.assistant.GameService',manifest)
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

    def test_only_one_assistant_launcher_and_one_delivery_package(self):
        apks=sorted(p.name for p in (ROOT/'packages').glob('太太*.apk'))
        self.assertEqual(apks,['太太助手.apk'])
        with tempfile.TemporaryDirectory(dir=ROOT/'.cache') as stage:
            alias=Path(stage)/'app.apk'
            shutil.copyfile(ROOT/'packages'/apks[0],alias)
            manifest=subprocess.check_output([BUILD/'aapt.exe','dump','xmltree',alias,'AndroidManifest.xml'])
            # aapt repeats each string in the same attribute's "(Raw: ...)" field.
            launchers=[line for line in manifest.splitlines()
                       if b'="android.intent.category.LAUNCHER"' in line]
            self.assertEqual(len(launchers),1)
            badging=subprocess.check_output([BUILD/'aapt.exe','dump','badging',alias])
            self.assertEqual(re.findall(rb"^launchable-activity: name='([^']+)'",badging,re.M),
                             [b'io.ladylex.assistant.Main'])
            self.assertNotIn(b'android.permission.INTERNET',manifest)
            self.assertNotIn(b'android.permission.READ_EXTERNAL_STORAGE',manifest)

    def test_mra_is_unmodified_and_signed(self):
        apk=ROOT/'packages/MRA-android-universal-MFWAPP-v3.2.7.apk'
        self.assertEqual(sha256(apk.read_bytes()).hexdigest(),
                         'e4b56dabc6449e6056a34f39aa35f9addcfc911058324d8b13b229e54d3b8fe2')
        data=subprocess.check_output([BUILD/'apksigner.bat','verify','--print-certs',apk])
        self.assertIn(b'0c9aa5ccb97a786dbd3dde22afd3ac54c03e7e8e2f19c8161c0c5b2f202a61ec',data)


if __name__=='__main__':
    unittest.main()
