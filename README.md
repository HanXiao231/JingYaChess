# JingYaChess · Windows x64

[Download for Windows](https://github.com/HanXiao231/JingYaChess/releases/latest) · [All releases](https://github.com/HanXiao231/JingYaChess/releases) · [简体中文](#简体中文)

JingYaChess (静雅棋境) is an offline chess teaching app. Prepare multi-chapter lessons, draw on the board, import positions from screenshots and analyze games locally with Stockfish. In version 0.7.1, **Next Move** follows the main line. Select a variation in the move list to explore it.

[1.7.1 teacher preview](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.7.1) · [Basket removal, numbered solutions and scan safeguards](docs/战术系统/1.7.1.md)

[1.6.0 teacher preview](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.6.0) · [Batch selection and screenshot review](docs/战术系统/1.6.0.md)

[1.5.0 teacher preview](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.5.0) links game variations, ordered puzzles, classroom trials and illustrated chapter notes. [Lesson guide](docs/战术系统/1.5.0.md)

[1.4.0 teacher preview](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.4.0) adds engine drafts from positions and baskets, adjustable teaching levels and move-by-move review. [Workshop guide](docs/战术系统/1.4.0.md) · [Illustrated handouts](docs/战术系统/1.3.0.md) · [Worksheet layouts](docs/战术系统/1.2.0.md)

[1.1.0 teacher preview](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.1.0) adds nested folders, portable filters and balanced draws with class history. [Try the 20-puzzle recipe](docs/战术系统/1.1.0.md).

The [1.0.1 acceptance build](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.0.1) fixes portable courses, bank metadata, move annotations and worksheet privacy. Download [30,000 Lichess puzzles (CC0)](https://github.com/HanXiao231/JingYaChess/releases/download/v1.0.1/JingYaChess-Lichess-30000-v1.jybank) and drop the file into Tactics.

**Interface language** — Version 0.7.1 uses Simplified Chinese. The [1.0.1 classroom preview](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.0.1) adds [worksheet exchange, backups and migration](docs/战术系统/1.0.1.md) alongside offline generation, PGN mining, teacher review and course planning. It retains nine offline modes, including anonymous puzzle rush. It includes a dedicated Tactics classroom with comparison, multi-board practice, ink, attack maps and worksheet creation. It also supports per-puzzle captions, checkbox filters, offline worksheet scanning, editable Word worksheets, PDF export and drag-to-solve. It includes puzzle authoring, on-board solving and balanced draws from 64 original puzzles and 9,936 [Lichess puzzles](https://database.lichess.org/#puzzles) (CC0). To try it, choose the 1.4.0 pre-release under [All releases](https://github.com/HanXiao231/JingYaChess/releases), extract it separately and open Tactics. Simplified Chinese is the default. Use Settings → Language for English. Some older tools and messages still use Chinese.

### Download and run

1. Open [Releases](https://github.com/HanXiao231/JingYaChess/releases) and download `JingYaChess-0.7.1-Windows-x64.zip` under **Assets**.
2. Extract the entire archive into a separate folder. Keep your existing game library and local files.
3. Run `静雅棋境.exe`. For a sample lesson, open `examples/静雅课堂-意大利开局三讲.jyq`.

The complete package runs offline. Separate engine and recognition packs are available for restoring missing resources. Place the extracted `engine` or `model` folder next to the executable.

### Build and test

Use Windows x64, PowerShell, Node.js 26 and npm. Initial setup needs internet access to download dependencies and verify the Electron 45.8.2 and Stockfish 19 archives.

```powershell
npm.cmd ci
.\prepare.ps1
npm.cmd test
npm.cmd run dist
npm.cmd run smoke
npm.cmd run check-release
npm.cmd run check-tactics
```

Close the app before packaging. Use a clean output folder. Run UI tests only on a disposable copy. Set `CHESS_EXE` to its executable path. Playwright drives the app with isolated test files under `.build`. After verifying the Windows archive, run `pwsh -File pack-extras.ps1` to produce separate resources, source and SHA256 checksums.

### Licensing and offline resources

JingYaChess uses [GPL-3.0-or-later](LICENSE). Dependencies include chessops for rules and PGN, Lucide for icons, DOMPurify for rich text and @badrap/result for result handling. Stockfish 19 runs as a separate UCI process with its source and license in the engine folder. Opening data comes from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) under CC0. See `openings/revision.txt` for the revision.

Screenshot recognition uses local templates generated from original SVG pieces and features extracted locally from Segoe UI Symbol. No font files are redistributed. See `model/来源说明.txt` for the style references.

---

## 简体中文

[1.7.1 教师预览版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.7.1) · [题篮移除、答案编号与录题保护](docs/战术系统/1.7.1.md)

[1.6.0 教师预览版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.6.0) · [批量选题与截图复核](docs/战术系统/1.6.0.md)

[1.5.0 教师预览版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.5.0) 支持从棋谱分支出题、题篮入章、课堂推演回写与讲解图入讲义。[教案联动指南](docs/战术系统/1.5.0.md)

[1.4.0 教师预览版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.4.0) 新增局面与题篮智能出题、可调教学难度和逐着复核。[出题指南](docs/战术系统/1.4.0.md) · [图解讲义](docs/战术系统/1.3.0.md) · [组卷排版](docs/战术系统/1.2.0.md)

[1.1.0 教师预览版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.1.0) 新增多级目录、筛选方案分享、分主题抽题与班级排重。[查看 20 题混合组卷示例](docs/战术系统/1.1.0.md)。

### 静雅棋境 · Windows x64

[1.0.1 教师验收版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.0.1) 修复跨机课程、题库标签、重点着及试卷隐私问题，下载 [Lichess 3 万题扩展包](https://github.com/HanXiao231/JingYaChess/releases/download/v1.0.1/JingYaChess-Lichess-30000-v1.jybank) 后拖入软件即可预览并确认导入。

静雅棋境是一款离线国际象棋教学软件，支持棋谱分析、课堂演示、手写标记和截图导入。0.7.1 使用简体中文界面，[1.0.1 教师预览版](https://github.com/HanXiao231/JingYaChess/releases/tag/v1.0.1) 新增[试卷交换、备份恢复和迁移](docs/战术系统/1.0.1.md)，保留离线生成、实战 PGN 提取、教师审核和课程编排，保留九种训练模式，支持战术课堂、双盘对照、多盘、手写、攻防演示和课堂组卷，支持逐题标签、组合筛选、教材扫描、Word 和 PDF 组卷、编题、拖动走棋和按条件抽题，含 64 道原创题和 9,936 道 [Lichess 开放题](https://database.lichess.org/#puzzles)（CC0），可在「设置 → 语言」切换英文。部分旧工具和提示仍为中文。请在「全部版本」中选择预览版，单独解压，保留原目录。

[English](#top)

[下载 Windows 版](https://github.com/HanXiao231/JingYaChess/releases) · [GitHub 入门](docs/08-GitHub使用指南.md) · [使用说明](使用说明.md) · [全部 66 项需求](docs/01-产品需求.md) · [计划](docs/02-六阶段开发计划.md) · [验收](docs/03-功能验收清单.md) · [架构](docs/04-软件技术架构设计.md) · [进度](docs/05-开发进度记录.md)

离线教学版为 0.7.1。启动 release/静雅棋境-0.7.1/静雅棋境.exe，或从 ZIP 解压整个目录。完整源代码不包含运行时缓存。0.1.0 目录及历史压缩包保持独立。

### 从源码构建

在 Windows x64 的项目目录使用 PowerShell、Node.js 26 和 npm。首次安装依赖和获取构建运行时需要联网，生成的软件离线运行。

```powershell
npm.cmd ci
.\prepare.ps1
npm.cmd test
npm.cmd run dist
npm.cmd run smoke
npm.cmd run check-release
```

prepare.ps1 通过散列检查 Electron 45.8.2 和 Stockfish 19 压缩包。重复打包前请关闭运行中的静雅棋境。已有运行时和 EXE 时 npm.cmd run build 只刷新资源。如果目标已包含用户数据，构建脚本会中止，请改用新的版本目录。窗口测试包含 smoke、classroom、input、books、engine、review、scan 七个脚本。可将环境变量 CHESS_EXE 设为一次性解压副本的程序路径。使用 Playwright 操作真实 EXE，以测试路径替代系统保存与打开对话框，测试文件落在 .build 子目录。不要在有个人设置的发行副本上跑测试。

### 依赖

规则和 PGN 库 chessops 0.15.2（Niklas Fiekas，GPL-3.0-or-later）。项目按同一许可组织，见 LICENSE。图标 Lucide，Result 来自 @badrap/result，第三方许可随发行包保留。棋子为本项目 SVG 绘制。对应上游源码可通过 package-lock.json 获取。
富文本输入使用 DOMPurify 清理。教学场景请优先打开 examples/静雅课堂-意大利开局三讲.jyq。

实时分析使用独立 UCI 进程 Stockfish 19，Windows x64 universal，GPLv3，原版源码和许可证随发行目录 engine 分发。构建脚本从 official-stockfish/Stockfish 的 sf_19 获取，校验 SHA256。开局表来自 https://github.com/lichess-org/chess-openings ，CC0，版本见 openings/revision.txt。all.tsv 是按顺序拼接的 a 至 e 五份表。

截图识别内置资源 model/board.json 由 node build-model.mjs 使用项目原创 SVG 生成。src/symbols.mjs 在本机从已安装的 Segoe UI Symbol 提取临时特征，无字体文件随包分发。测试中的桌面和系统剪贴板输入为隔离替身，避免读取真实私人内容。识别采用特征模板匹配，未训练云端模型。

完整 Windows ZIP 解压验证后，可用 pwsh -File pack-extras.ps1 生成独立引擎包、识别资源包、源码和 SHA256 清单。资源包的 engine 或 model 文件夹应与静雅棋境.exe 同级。

样式档案见 model/来源说明.txt。开局转置表由 node openings/build-index.mjs 从本地 all.tsv 重建。
