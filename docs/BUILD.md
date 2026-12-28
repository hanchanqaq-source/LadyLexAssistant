# 在 Windows 上构建和验证

想先试用清单、图鉴、配队或兑换计算器，可以在现代浏览器里直接打开 `web/index.html`。这些功能不需要下载依赖。应用内的设置可以导出和恢复备份。不同浏览器、桌面窗口和手机各自保存数据。

以下命令在仓库根目录的 PowerShell 7 执行。使用 64 位 Windows、Python 3.11 或更高版本。先阅读[个人使用与免责声明](DISCLAIMER.md)。运行构建脚本不会打开模拟器、下载游戏或登录账号。

## 电脑端

需要 .NET Framework 4.8 和 [Edge WebView2 运行时](https://developer.microsoft.com/zh-cn/microsoft-edge/webview2/)。执行以下命令准备 [MRA v3.2.7](https://github.com/Saratoga-Official/MRA/releases/tag/v3.2.7) 的 Windows 组件、WebView2 SDK 和桌面程序。

```powershell
python -X utf8 scripts/prepare.py desktop
pwsh -File .\scripts\build_windows.ps1
```

双击项目根目录的 `太太助手.exe`。请保留同目录的 `太太助手.exe.config`、`desktop.py`、`lady`、`runtime` 和 `web`。不要把可执行文件单独移动到桌面，可创建快捷方式。`.local/profile` 存放个人清单与设置。

### 可选的 MuMu 绑定

仅在需要控制游戏、并且本机确实有专用实例时执行。已经绑定的机器无需重复执行。

1. 确认专用实例是 **0 号**，实例名是 **战舰少女R · 太太**，本机调试地址为 `127.0.0.1:16384`。使用独立的[国服官网版](https://www.jianniang.com/)，包名为 `com.huanmeng.zhanjian2`。仅支持横屏 16∶9。若 0 号已用于其他游戏，请保留原实例，继续用离线功能。
2. 在 MuMu 安装目录中找到同时含 `MuMuManager.exe` 与 `adb.exe` 的 `nx_main` 目录。运行命令，按提示输入该目录的完整路径。

```powershell
$nxMain = Read-Host 'MuMu 的 nx_main 目录'
python -X utf8 scripts/prepare.py bind --nx-main $nxMain
```

3. 命令只查询实例信息，核对名称、编号、创建标识和端口后，首次写入 `.local/mumu.json`。它不覆盖已有绑定。不要把这个文件从其他机器复制过来。若实例重建，先在 MuMu 中核对新实例，另行备份并移走旧绑定，再执行上面的命令。
4. 在「设备与游戏」里查看连接情况。手动登录、编队并回到母港，关掉弹窗，点「只读识别母港」。识别成功也不会自动启动本轮。任务运行时请留在现场，遇到异常点「停止」。停止不能撤销已发送的操作。退出游戏会终止该实例内的游戏进程，请先确认已保存进度。

## 安卓端

```powershell
python -X utf8 scripts/prepare.py android
python -X utf8 scripts/build_android.py
```

默认生成 `packages/太太助手.apk`，适用于 Android 11 及以上。脚本使用 Android 35 平台、Build Tools 35 和 Temurin JDK 17。在本机首次签名时生成 `.private/local-signing.p12` 和配套密码文件。请妥善保存，后续覆盖安装需要同一把签名密钥。不要公开这两个文件。应用本身不申请联网或 Root。默认不启动游戏任务。

主应用沿用联动版包名。需要控制游戏时，由本人开启无障碍并选择本轮任务。需要媒体投影时单次确认，离开游戏或本轮结束即停。`python -X utf8 scripts/build_android.py offline` 可构建兼容 Android 9 的无服务旧包，`both` 构建两者供回归检查。`qa` 构建独立测试包，只使用合成数据。

第三方执行组件可选。以下命令只下载并校验上游安卓包，放在 `packages` 目录。权限、配置和启动流程见[安卓独立使用](../README.md#安卓独立使用)。

```powershell
python -X utf8 scripts/prepare.py mra
```

## 依赖校验与离线构建

`scripts/prepare.py` 列出了每份依赖的 HTTPS 地址与预期 SHA-256。首次联网下载后缓存到 `.cache`。键入 `python -X utf8 scripts/prepare.py all` 可准备两端全部依赖。缓存完整时可使用 `python -X utf8 scripts/prepare.py all --offline`。

检查对象为下载的压缩包和配套 APK。脚本保留已解压的目录，不验证或重写其中的每个文件。需要全新运行环境时请用干净目录重新构建。遇到校验失败时，先确认上游文件和版本，不要跳过校验或替换成来源不明的文件。

## 本地验证

完成两端构建及配套组件准备后，执行以下检查。识别测试使用模拟画面，桌面自检使用单独的 WebView2 测试目录并预览 3-4 方案，不会打开或操作游戏。

```powershell
& .\runtime\MRA\python\python.exe -X utf8 -m unittest discover -s tests
python -X utf8 tests/package_check.py
$check = Start-Process -FilePath .\太太助手.exe -ArgumentList '--verify' -WindowStyle Hidden -Wait -PassThru
if ($check.ExitCode -ne 0) { throw '桌面自检失败' }
Get-Content -Encoding utf8 .cache/desktop-verify.txt
```

前端测试使用 Node.js 24。浏览器测试优先查找本机的 Edge 或 Chrome，可以通过 `LEX_BROWSER` 指定可执行文件路径。测试在全新上下文中拦截外网请求，输出的页面截图只保存在 `.cache/screens`。

```powershell
node --test tests/*.test.cjs
node tests/flows.cjs
node tests/profile.cjs
node tests/portfile.cjs
node tests/navigation.cjs
node tests/yard.cjs
node tests/rotation.cjs
node tests/layout.cjs
npm install --no-save --package-lock=false playwright@1.62.1
node tests/bridge.cjs
node tests/ui.cjs
node tests/reliability.cjs
```

这些测试覆盖任务计数、日期切换、预算、备份、分享码、执行前确认、输入边界、识别流程和安装包。实际账号的战斗结果、掉落、设备兼容性和第三方导入仍需本人核对。

## 仅在更新资料或资源时使用

- 修改任务选项后，先准备两个平台的 MRA，运行 `python -X utf8 scripts/build_mobile.py`。脚本比对两端的任务定义后重新生成 `web/bridge-data.js`。
- 更新百科索引时安装 `lxml`，运行 `python -X utf8 scripts/build_catalog.py --download` 和 `python -X utf8 scripts/build_arsenal.py --download`，再核对数据变动与授权。活动时间、任务依赖和攻略建议在 `web/guide.js` 单独维护。资料来源见[调研记录](SOURCES.md)。
- 重建图标和许可清单需要已解压的 Windows 组件及 `lucide@1.8.0`、`sharp@0.35.6`。安装这两个 Node.js 依赖后运行 `node scripts/assets.cjs`。
- `web` 更新后重新构建安卓包。电脑端重启窗口即可载入本地页面。发布源码前请检查变更，保留 `.gitignore` 对签名文件、个人配置、缓存、运行记录与安装包的排除。
