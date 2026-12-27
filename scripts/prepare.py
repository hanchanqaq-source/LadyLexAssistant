"""Restore pinned upstream dependencies into ignored directories. Never starts a game."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from urllib.request import Request,urlopen
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.cache'
MRA='https://github.com/Saratoga-Official/MRA/releases/download/v3.2.7/'
SDK='https://dl.google.com/android/repository/'
WIN='MRA-win-x86_64-PiCLI-v3.2.7.zip'
MOBILE='MRA-android-universal-MFWAPP-v3.2.7.apk'
PACKAGES={
    'jna':('https://repo.maven.apache.org/maven2/net/java/dev/jna/jna/5.17.0/jna-5.17.0.aar',
           '4dbeffffa665d97ad5aa7eee297531d3c841a86716ab7f774fd6956422b3cf38',CACHE/'toolchain/jna-5.17.0.aar',CACHE/'toolchain/jna'),
    'runtime':(MRA+WIN,'1dcbf5c5b4ee815912eca55d4d4f83366c8422959e8373b5c71a9cae02d0ad3d',CACHE/('verified-'+WIN),ROOT/'runtime/MRA'),
    'mra':(MRA+MOBILE,'e4b56dabc6449e6056a34f39aa35f9addcfc911058324d8b13b229e54d3b8fe2',CACHE/('verified-'+MOBILE),ROOT/'packages'/MOBILE),
    'webview2':('https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg',
                'ef128016dd1e51c59178c827ed5b8aa3322c57afa8675d930f8109505542ad74',CACHE/'toolchain/webview2.zip',CACHE/'toolchain/webview2'),
    'platform':(SDK+'platform-35_r02.zip','0988cacad01b38a18a47bac14a0695f246bc76c1b06c0eeb8eb0dc825ab0c8e0',
                CACHE/'toolchain/platform.zip',CACHE/'toolchain/platform'),
    'build-tools':(SDK+'build-tools_r35_windows.zip','5753c679a1b90bcf6fbc9945a2ce39dfb9e74f1df0831a1e1866ae5b594326f0',
                CACHE/'toolchain/build-tools.zip',CACHE/'toolchain/build-tools'),
    'jdk':('https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jdk_x64_windows_hotspot_17.0.21.1_2.zip',
           'eafba0944f777abdc74d5aad16049c9b5a1275b6ce99e2939ba9f7f3e6f08c87',CACHE/'toolchain/jdk.zip',CACHE/'toolchain/jdk'),
}
GROUPS={'desktop':['runtime','webview2'],'android':['platform','build-tools','jdk','jna','mra'],
        'linked':['platform','build-tools','jdk','jna','mra','runtime'],'mra':['mra'],'all':list(PACKAGES)}


def digest(path):
    with path.open('rb') as stream:
        return file_digest(stream,'sha256').hexdigest()


def ensure_package(path,url,fingerprint,offline=False):
    if path.is_file():
        if digest(path)!=fingerprint:
            raise ValueError('缓存校验失败，请核对文件后再重试 '+str(path))
        return
    if offline:
        raise ValueError('离线缓存不存在 '+str(path))
    path.parent.mkdir(parents=True,exist_ok=True)
    with TemporaryDirectory(dir=path.parent) as temp:
        download=Path(temp)/'partial'
        req=Request(url,headers={'User-Agent':'LadyLex-local-build/1.0'})
        with urlopen(req,timeout=120) as response,download.open('xb') as stream:
            if not response.url.startswith('https://'):
                raise ValueError('仅接受 HTTPS')
            shutil.copyfileobj(response,stream)
        if digest(download)!=fingerprint:
            raise ValueError('SHA-256 校验失败，未安装文件')
        download.rename(path)


def extract(archive,dest):
    if dest.exists():
        return
    dest.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(archive) as z,TemporaryDirectory(dir=dest.parent) as temp:
        target=Path(temp)/'new'
        for item in z.infolist():
            name=item.filename.replace('\\','/')
            if name.startswith('/') or ':' in name or '..' in name.split('/') or (item.external_attr >> 16)&0o170000==0o120000:
                raise ValueError('拒绝不安全的压缩包路径')
        z.extractall(target)
        target.rename(dest)


def bind_player(info,native,output):
    stamp=info.get('created_timestamp')
    if (str(info.get('index'))!='0' or info.get('name')!='战舰少女R · 太太'
            or info.get('adb_host_ip')!='127.0.0.1' or info.get('adb_port')!=16384
            or type(stamp) is not int or stamp<=0 or info.get('error_code',0)!=0):
        raise ValueError('只可绑定名为「战舰少女R · 太太」的专用 0 号实例')
    output.parent.mkdir(parents=True,exist_ok=True)
    with output.open('x',encoding='utf8') as out:
        json.dump({'native':str(native),'created':stamp},out,ensure_ascii=False)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle',choices=[*GROUPS,'bind'])
    parser.add_argument('--offline',action='store_true')
    parser.add_argument('--nx-main',type=Path,help='本机 MuMu 的 nx_main 目录，仅 bind 时读取')
    args=parser.parse_args()
    if args.bundle=='bind':
        if not args.nx_main:
            parser.error('请指定 --nx-main')
        native=args.nx_main.resolve(strict=True)
        if not (native/'adb.exe').is_file():
            raise ValueError('该目录缺少 adb.exe')
        info=json.loads(subprocess.check_output([native/'MuMuManager.exe','info','-v','0'],timeout=10).decode('utf-8-sig'))
        bind_player(info,native,ROOT/'.local/mumu.json')
        print('专用实例已绑定，配置仅保存在本机。')
        return
    for key in GROUPS[args.bundle]:
        url,fingerprint,cache,target=PACKAGES[key]
        ensure_package(cache,url,fingerprint,args.offline)
        if key=='mra':
            target.parent.mkdir(parents=True,exist_ok=True)
            if not target.exists():
                shutil.copyfile(cache,target)
            if digest(target)!=fingerprint:
                raise ValueError('本地另有同名安装包，已保留原文件')
        else:
            extract(cache,target)
        print('通过 SHA-256 校验',key)


if __name__=='__main__':
    main()
