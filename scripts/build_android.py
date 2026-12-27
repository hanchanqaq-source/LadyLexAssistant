"""Build a no-permission APK using the verified command-line SDK only."""
import os
from pathlib import Path
import secrets
import shutil
import subprocess
from zipfile import ZipFile, ZIP_DEFLATED
from tempfile import TemporaryDirectory

ROOT=Path(__file__).resolve().parents[1]
SDK=ROOT/'.cache/toolchain'
TOOLS=SDK/'build-tools/android-15'
LIB=SDK/'platform/android-35/android.jar'
JDK=next((SDK/'jdk').glob('jdk-*'))
PRIVATE=ROOT/'.private'
STORE=PRIVATE/'local-signing.p12'
PASS=PRIVATE/'local-signing.pass'
OUTPUT=ROOT/'packages/太太-Android.apk'


def run(*args):
    subprocess.run([str(s) for s in args],check=True,cwd=ROOT)


def build():
    os.environ['JAVA_HOME']=str(JDK)
    os.environ['PATH']=str(JDK/'bin')+os.pathsep+os.environ['PATH']
    PRIVATE.mkdir(exist_ok=True)
    OUTPUT.parent.mkdir(exist_ok=True)
    if not PASS.exists():
        if STORE.exists():
            raise ValueError('Existing signing key password file missing')
        with PASS.open('x',encoding='ascii') as fp:
            fp.write(secrets.token_urlsafe(32))
    os.environ['LEX_LOCAL_PASSWORD']=PASS.read_text('ascii').strip()
    if not STORE.exists():
        run(JDK/'bin/keytool.exe','-genkeypair','-keystore',STORE,'-storetype','PKCS12',
            '-alias','lady','-storepass:env','LEX_LOCAL_PASSWORD','-keypass:env','LEX_LOCAL_PASSWORD',
            '-dname','CN=LadyLex Personal Build','-keyalg','RSA','-keysize','3072','-validity','10000')
    with TemporaryDirectory(prefix='lex-android-',dir=ROOT/'.cache') as folder:
        out=Path(folder)
        classes=out/'classes'
        classes.mkdir()
        run(TOOLS/'aapt2.exe','compile','--dir','android/res','-o',out/'res.zip')
        run(TOOLS/'aapt2.exe','link','-I',LIB,'--manifest','android/AndroidManifest.xml',
            '-A','web','-o',out/'linked.apk',out/'res.zip')
        run(JDK/'bin/javac.exe','-encoding','UTF-8','--release','8','-classpath',LIB,'-d',classes,'android/Main.java')
        run(JDK/'bin/jar.exe','cf',out/'main.jar','-C',classes,'.')
        run(TOOLS/'d8.bat','--release','--min-api','28','--lib',LIB,'--output',out,out/'main.jar')
        # Normalize aapt2's local header padding before zipalign adds final offsets.
        # Keep the resource table and uncompressed assets stored as originally linked.
        with ZipFile(out/'linked.apk') as linked,ZipFile(out/'unsigned.apk','x',compression=ZIP_DEFLATED) as z:
            for entry in linked.infolist():
                z.writestr(entry.filename,linked.read(entry),compress_type=entry.compress_type)
            z.write(out/'classes.dex','classes.dex')
        run(TOOLS/'zipalign.exe','-f','4',out/'unsigned.apk',out/'aligned.apk')
        run(TOOLS/'apksigner.bat','sign','--ks',STORE,'--ks-key-alias','lady',
            '--ks-pass','env:LEX_LOCAL_PASSWORD','--key-pass','env:LEX_LOCAL_PASSWORD',
            '--out',out/'signed.apk',out/'aligned.apk')
        run(TOOLS/'apksigner.bat','verify',out/'signed.apk')
        run(TOOLS/'zipalign.exe','-c','4',out/'signed.apk')
        shutil.copyfile(out/'signed.apk',OUTPUT)
        print(OUTPUT,OUTPUT.stat().st_size)


if __name__=='__main__':
    build()
