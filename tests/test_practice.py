"""Use the same local JDK as the APK build, or a JDK on PATH. No Android device needed."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import shutil
import subprocess
import unittest


ROOT = Path(__file__).resolve().parents[1]


class PracticeRefreshTest(unittest.TestCase):
    def test_counter_and_limits(self):
        self.run_java('PracticeRefresh', b'budget verified')

    def test_observed_route(self):
        self.run_java('RouteTrace', b'Route evidence verified')

    def run_java(self, name, message):
        local = next((ROOT / '.cache/toolchain/jdk').glob('jdk-*/bin'), None)
        paths = os.pathsep.join(filter(None, [str(local) if local else '', os.environ.get('PATH')]))
        javac, java = (shutil.which(name, path=paths) for name in ('javac', 'java'))
        if not (javac and java):
            self.skipTest('JDK required for the Android practice rules')
        with TemporaryDirectory() as classes:
            subprocess.run([javac, '-encoding', 'UTF-8', '-d', classes, f'android/{name}.java',
                            f'tests/{name}Test.java'], cwd=ROOT, check=True, timeout=45)
            result = subprocess.run([java, '-cp', classes, f'io.ladylex.assistant.{name}Test'],
                                    cwd=ROOT, check=True, timeout=30, stdout=subprocess.PIPE)
            self.assertIn(message, result.stdout)
