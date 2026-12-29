![太太助手 · 列克星敦 CV-2 二创封面](web/assets/lexington.png)

<h1 align="center"><img src="web/assets/emblem.svg" width="28" height="28" alt="船锚"> 太太助手</h1>

<p align="center">
  <strong><a href="docs/GUIDE.md">使用指南</a></strong> · <a href="docs/BUILD.md">本地构建</a> · <a href="https://github.com/hanchanqaq-source/LadyLexAssistant/issues/new?template=feedback.yml">反馈问题</a> · <a href="https://github.com/hanchanqaq-source/LadyLexAssistant/issues/new?template=suggestion.yml">提建议</a>
</p>

这是一款《战舰少女R》国服的非官方工具。我用它按任务找图、比较兑换方案、管理舰队和装备。只看建议，用浏览器就够了。

> [!WARNING]
> **个人开发，仅供个人使用，风险自负。** 模拟操作可能违反[游戏用户协议](https://www.moefantasy.com/yhxy.html)，导致误操作、资源损失、账号受限或封号。免 Root 也有风险。请先读[完整声明](docs/DISCLAIMER.md)。

## 用浏览器查资料

点仓库上方的 **Code → Download ZIP**，完整解压后，用浏览器打开 `web/index.html`。查资料和手动登记无需账号、模拟器或无障碍权限。

| 目标 | 从这里开始 |
| --- | --- |
| [找图](docs/GUIDE.md#按任务找图) | 「日常 → 任务清单」选舰种，点「找图」查看能兼顾哪些目标。 |
| [休整](docs/GUIDE.md#舰船和装备) | 「舰队装备 → 我的舰船」筛选「占用中」，再回游戏核对同名舰。 |
| [兑换](docs/GUIDE.md#战利品和兑换) | 「作战与活动 → 兑换商店」对照闲置和已上舰的同类装备。兑换由你决定。 |

进度保存在本机，不同浏览器、电脑端和手机端各自保存。换设备前请先[备份数据](docs/GUIDE.md#备份和迁移)。

## 选择版本

仓库提供源码，Windows 和 Android 需[本地构建](docs/BUILD.md)。当前源码为 **1.3.1 测试版**。安卓只生成一个安装包 **太太助手.apk**，同一应用里查攻略、管舰队和按需联动。

<details>
<summary>找不到「太太助手」？查看新旧入口</summary>

| 用途 | 1.2.0 | 1.3.1 测试版 |
| --- | --- | --- |
| Windows | `太太.exe` | `太太助手.exe` |
| 安卓 | `太太-Android-联动.apk` | `太太助手.apk` |
| 交互预览 | `太太-交互预览.html` | `太太助手-交互预览.html` |

电脑端程序在项目根目录，安卓安装包和预览生成在 `packages/`。交互预览使用示例数据，刷新后还原。安卓沿用原联动版的包名，覆盖更新需使用原来的签名。请保管好自己的签名文件。

</details>

**Windows** 可以只查资料。需要控制游戏时，仅支持[绑定 MuMu 0 号专用实例](docs/BUILD.md#可选的-mumu-绑定)「战舰少女R · 太太」。实例名保持不变。

## 安卓独立使用

- **太太助手 · Android 11+**　查攻略、看配装和导入截图无需开启无障碍。需要操作游戏时再开启联动、核对并确认本轮，无需电脑或另装 MRA。模拟器读到黑屏时，可按次选择系统临时共享。系统授权可能覆盖整屏，锁屏或切走会停止。
- **更新资料**　普通版已停止构建。旧普通版的资料独立存储，新版不会自动迁移或删除它。请先分别备份，核对后再决定是否恢复，避免覆盖较新的资料。
- **另选第三方 MRA**　[导出与授权步骤](docs/GUIDE.md#导出到-mra)。需要在 MRA 里单独启动和停止。

**执行前**请手动登录、配队，回到 16∶9 横屏母港并关闭弹窗。先核对任务和消耗上限，再决定是否开始。建造、修理、补给会消耗资源，请全程看护。停止无法撤销已发送的操作。[查看执行范围](docs/GUIDE.md#执行边界)

## 你在港区里怎么用？

[反馈问题](https://github.com/hanchanqaq-source/LadyLexAssistant/issues/new?template=feedback.yml) · [分享体验或提建议](https://github.com/hanchanqaq-source/LadyLexAssistant/issues/new?template=suggestion.yml) · [查看已有反馈](https://github.com/hanchanqaq-source/LadyLexAssistant/issues)

找图漏了目标、盘点数字对不上，或有一步特别省事，都欢迎告诉我。写清版本、入口和当时看到的文字就好。**Issue 公开可见**，请勿贴账号、截图、日志、配置、个人盘点或备份。无需为复现再次出征或消耗资源。

---

[资料来源与许可](docs/SOURCES.md) · [游戏公告](https://www.jianniang.com/) · [个人使用与免责声明](docs/DISCLAIMER.md)
