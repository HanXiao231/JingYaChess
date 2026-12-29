# 静雅棋境的 GitHub 使用指南

[项目首页](https://github.com/HanXiao231/JingYaChess) · [下载各版本](https://github.com/HanXiao231/JingYaChess/releases) · [查看修改历史](https://github.com/HanXiao231/JingYaChess/commits/main/) · [记录问题](https://github.com/HanXiao231/JingYaChess/issues)

## 想在另一台电脑上使用软件

1. 直接打开上面的公开下载页面，无需登录 GitHub。请核对仓库名为 HanXiao231/JingYaChess。
2. 找到你需要的版本。Latest 表示当前推荐版本。点开 Assets，选择文件名带 Windows-x64.zip 的附件。GitHub 自动生成的 Source code 是源码包，里面没有可直接打开的程序。
3. 将压缩包完整解压到可写目录，运行「静雅棋境.exe」。前两版的名字是「棋境」。下载和更新需要联网，平时上课可以离线使用。
4. 保留现有安装目录。升级前从棋谱库的「备份与设置」导出全库备份，另行保存未入库的教案。新版建议在空白库中恢复。棋谱库备份不含自定义样式和所有本地设置。

## 想知道每次改了什么

- Repository 是整个项目的仓库。Code 页显示源码，main 是日常使用的主分支。
- Commit 是一次有说明的本地存档。点 Commits 再点某次改动，绿色为新增，红色为删除。
- Push 把本地提交同步到 GitHub。没有推送的修改仍只在当前电脑。
- Tag 给某一次提交取固定名字，例如 v0.7.1。Release 将这个标签和说明、可运行的安装包放在一起。
- 0.1.0 到 0.7.0 的提交按历史源码压缩包重建，时间为归档时间。0.7.1 对应默认主线的修改。内部交接记录不入库。
- Issues 可以记录下一版的需求或故障。建议写出版本、操作步骤、希望出现的结果和实际结果。截图请先遮住学生资料。

## 第一次自己上传一处小修改

下面是可选练习。请在项目目录打开 PowerShell，先保存一处使用说明的修改，再逐行运行。只选择明确要上传的文件。

```powershell
git status
git diff -- 使用说明.md
git add -- 使用说明.md
git diff --cached
git commit -m "Document classroom controls"
git push origin main
```

若还没提交就发现选错了文件，可用 git restore --staged -- 使用说明.md 取消暂存，编辑内容仍然保留。没有修改时不用运行提交。推送后刷新网页的 Commits 检查记录。若提示远端有新修改，请先核对差异，避免强制推送。

## 将来发布新版本

1. 确认测试通过，源码已提交并推送，软件包里没有个人数据。
2. 在 Releases 选择 Draft a new release，选择或创建新的版本标签，指向通过测试的提交。
3. 填写改动说明，上传完整 Windows ZIP，必要时附上独立资源包和 SHA256.txt，最后点 Publish release。
4. 从网页确认附件和校验值，再决定是否清理旧的程序文件。请在别处保留个人教学资料的备份。

项目不自动上传本地修改。日常可以直接让 Codex 完成提交和发布。不要将密码、令牌、个人教案、学生信息、浏览器数据或本地数据目录放进仓库。

## 双语发布规范

仓库简介、README 和每次 Release 的标题及正文均先英文，后简体中文。每版先用英文写本版变化、下载文件名、安装或迁移步骤、已知限制，再以「## 简体中文」附对应说明。源码注释和 Git 提交说明使用英文。保持版本号、文件名、校验值和链接一致。发布前核对实际可用语言。
