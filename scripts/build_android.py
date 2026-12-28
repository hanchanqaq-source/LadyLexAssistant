"""Build separate offline, opt-in control and synthetic QA packages."""
import argparse
import io
import json
import os
import sys
from xml.etree import ElementTree as ET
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
OUTPUT=ROOT/'packages/太太助手-Android-普通.apk'
sys.path.insert(0,str(ROOT))
from scripts.prepare import PACKAGES,digest
from scripts.build_mobile import make_native,check_android

ABIS=['arm64-v8a','x86_64']
LIBS=['c++_shared','opencv_world4','onnxruntime','ncnn','fastdeploy_ppocr','MaaUtils','MaaCustomControlUnit','MaaFramework']
ANDROID='http://schemas.android.com/apk/res/android'
ET.register_namespace('android',ANDROID)


def prepare_assets(out,variant):
    linked=variant!='offline'
    for key in ('jna','mra'):
        if digest(PACKAGES[key][2])!=PACKAGES[key][1]:
            raise ValueError('Dependency digest mismatch '+key)
    extra=out/'assets'/'lady'
    extra.mkdir(parents=True)
    with ZipFile(PACKAGES['jna'][2]) as jna:
        jar=out/'jna.jar'
        jar.write_bytes(jna.read('classes.jar'))
        with ZipFile(jar) as j:
            (extra/'jna.txt').write_bytes(j.read('META-INF/LICENSE'))
            (extra/'jna-apache.txt').write_bytes(j.read('META-INF/AL2.0'))
    with ZipFile(PACKAGES['mra'][2]) as apk,ZipFile(io.BytesIO(apk.read('assets/pi.zip'))) as pi:
        with ZipFile(extra/'engine.zip','x') as payload:
            for name in pi.namelist():
                if name.endswith('/') or '..' in name or '\\' in name:continue
                if name.startswith('resource/model/ocr/') or (linked and
                    (name=='resource/default_pipeline.json' or name.startswith(('resource/pipeline/','resource/image/')))):
                    payload.writestr(name[9:],pi.read(name))
    if linked:
        check_android()
        (extra/'jobs.json').write_text(json.dumps(make_native(),ensure_ascii=False,separators=(',',':')),'utf8')
    manifest=ET.parse(ROOT/'android/AndroidManifest.xml')
    a='{'+ANDROID+'}'
    tree=manifest.getroot()
    app=tree.find('application')
    app.set(a+'extractNativeLibs','true')
    app.set(a+'name','android.app.Application')
    if not linked:
        ET.SubElement(tree.find('queries'),'package',{a+'name':'io.ladylex.link'})
    activity=app.find('activity')
    activity.set(a+'name','io.ladylex.assistant.Main')
    for action in ('SEND',):
        rule=ET.SubElement(activity,'intent-filter')
        ET.SubElement(rule,'action',{a+'name':'android.intent.action.'+action})
        ET.SubElement(rule,'category',{a+'name':'android.intent.category.DEFAULT'})
        ET.SubElement(rule,'data',{a+'mimeType':'image/*'})
    sources=['android/Main.java','android/RunSafety.java','android/Vision.java','android/Jobs.java','android/Pictures.java','android/CollectionsStep.java','android/ShipCards.java','android/Trophies.java']
    if linked:
        sources.extend(['android/Inspection.java','android/Bath.java','android/FrameCopy.java','android/DailyRules.java','android/DailyPage.java','android/Factory.java','android/FleetRead.java','android/Outfit.java','android/Voyages.java','android/Arena.java','android/PracticeRefresh.java','android/Daily.java','android/Chart.java','android/Passage.java','android/SeaBattle.java','android/RouteTrace.java','android/BattleReport.java','android/Regroup.java','android/FleetFilter.java','android/KitEvidence.java','android/RepairLedger.java','android/Provision.java'])
        tree.set('package','io.ladylex.link')
        tree.find('uses-sdk').set(a+'minSdkVersion','30')
        app.set(a+'label','太太助手')
        if variant=='linked':
            for permission in ('FOREGROUND_SERVICE','FOREGROUND_SERVICE_MEDIA_PROJECTION'):
                ET.SubElement(tree,'uses-permission',{a+'name':'android.permission.'+permission})
            ET.SubElement(app,'service',{a+'name':'io.ladylex.assistant.ScreenShare',a+'exported':'false',
                a+'foregroundServiceType':'mediaProjection'})
            app.set(a+'icon','@drawable/linked_icon')
            service=ET.SubElement(app,'service',{a+'name':'io.ladylex.assistant.GameService',
                a+'exported':'true',a+'permission':'android.permission.BIND_ACCESSIBILITY_SERVICE',
                a+'label':'太太助手 · 战舰少女R 联动'})
            rule=ET.SubElement(service,'intent-filter')
            ET.SubElement(rule,'action',{a+'name':'android.accessibilityservice.AccessibilityService'})
            ET.SubElement(service,'meta-data',{a+'name':'android.accessibilityservice',a+'resource':'@xml/linked'})
            sources+=['android/GameService.java','android/ScreenShare.java','android/ScreenTest.java']
        else:
            tree.set('package','io.ladylex.selftest')
            app.remove(activity)
            app.set(a+'label','太太助手 · 离线自检')
            ET.SubElement(tree,'instrumentation',{a+'name':'io.ladylex.assistant.Check',
                a+'targetPackage':'io.ladylex.selftest'})
            sources.append('android/Check.java')
    manifest.write(out/'AndroidManifest.xml',encoding='utf-8',xml_declaration=True)
    return sources,jar


def run(*args):
    subprocess.run([str(s) for s in args],check=True,cwd=ROOT)


def build(variant):
    destination=OUTPUT if variant=='offline' else ROOT/('packages/太太助手.apk' if variant=='linked' else '.cache/reader-check.apk')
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
        sources,jar=prepare_assets(out,variant)
        res=out/'res'
        shutil.copytree('android/res',res)
        if variant=='linked':
            (res/'drawable').mkdir(exist_ok=True)
            shutil.copyfile('android/linked_icon.xml',res/'drawable/linked_icon.xml')
            (res/'xml').mkdir(exist_ok=True)
            (res/'values').mkdir(exist_ok=True)
            shutil.copyfile('android/linked-strings.xml',res/'values/linked.xml')
            shutil.copyfile('android/linked.xml',res/'xml/linked.xml')
        run(TOOLS/'aapt2.exe','compile','--dir',res,'-o',out/'res.zip')
        run(TOOLS/'aapt2.exe','link','-I',LIB,'--manifest',out/'AndroidManifest.xml',
            '-A','web','-A',out/'assets','-o',out/'linked.apk',out/'res.zip')
        run(JDK/'bin/javac.exe','-encoding','UTF-8','--release','8','-classpath',str(LIB)+os.pathsep+str(jar),'-d',classes,*sources)
        run(JDK/'bin/jar.exe','cf',out/'main.jar','-C',classes,'.')
        run(TOOLS/'d8.bat','--release','--min-api','28' if variant=='offline' else '30','--lib',LIB,'--output',out,out/'main.jar',jar)
        # Normalize aapt2's local header padding before zipalign adds final offsets.
        # Keep the resource table and uncompressed assets stored as originally linked.
        with ZipFile(out/'linked.apk') as linked,ZipFile(out/'unsigned.apk','x',compression=ZIP_DEFLATED) as z:
            for entry in linked.infolist():
                z.writestr(entry.filename,linked.read(entry),compress_type=entry.compress_type)
            z.write(out/'classes.dex','classes.dex')
            with ZipFile(PACKAGES['mra'][2]) as apk,ZipFile(PACKAGES['jna'][2]) as jna:
                for abi in ABIS:
                    for name in LIBS:
                        filename=f'lib/{abi}/lib{name}.so'
                        z.writestr(filename,apk.read(filename))
                    z.writestr(f'lib/{abi}/libjnidispatch.so',jna.read(f'jni/{abi}/libjnidispatch.so'))
        run(TOOLS/'zipalign.exe','-f','4',out/'unsigned.apk',out/'aligned.apk')
        run(TOOLS/'apksigner.bat','sign','--ks',STORE,'--ks-key-alias','lady',
            '--ks-pass','env:LEX_LOCAL_PASSWORD','--key-pass','env:LEX_LOCAL_PASSWORD',
            '--out',out/'signed.apk',out/'aligned.apk')
        run(TOOLS/'apksigner.bat','verify',out/'signed.apk')
        run(TOOLS/'zipalign.exe','-c','4',out/'signed.apk')
        shutil.copyfile(out/'signed.apk',destination)
        print(destination,destination.stat().st_size)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('variant',nargs='?',choices=['offline','linked','qa','both'],default='linked')
    args=parser.parse_args()
    for variant in (['offline','linked'] if args.variant=='both' else [args.variant]):
        build(variant)
