# yanghong 博客源码

现在这是一个 **Markdown → 静态网站** 的完整工程，保留当前主页设计。它使用轻量 Node.js 构建器，不是 Hexo 主题；旧 Hexo Markdown 已迁移过来。日常只编辑 `source/`，**不要手改 `dist/` 或其中的 posts.js**。

## 本地管理面板（推荐）

双击项目根目录的 `打开内容管理.cmd`，会启动本地预览并在浏览器打开管理窗口；或者在本目录运行 `npm run manage`。如果 `npm run dev` 已在运行，也可直接打开 http://127.0.0.1:4173/__admin/ 。

- **文章 / 随笔**：新建或选择已有内容，填写信息、编辑 Markdown 正文，点击“保存到本地”；支持 Ctrl+S、草稿和公式；默认左侧编辑、右侧实时排版预览，也可选择“仅编辑/仅预览”，内容列表可以收起。
- **图片与相册**：上传 JPG/PNG/WebP/GIF（单张 12 MB），插入正文、设为封面、同格式替换原图（保留引用路径），或添加/修改相册标题、说明、日期和地点。仅上传不会自动加入相册；另点“加入相册”。
- **删除与恢复**：文件或相册条目先进入回收站；仍被文章、封面或相册引用的图片不能删除，需要先处理引用。“移出相册”只删除条目，不删除图片文件。
- **文件位置**：保存仍写入原有 `source/_posts/`、`source/_notes/`、图片目录与 `gallery.yml`，无数据库，不改变发布流程。面板脚本在 `scripts/admin/`，不会打包进公开网站。
- **本地备份**：修改前的版本和回收站保存在 `.local-admin/`（已忽略 Git），请勿当作无用缓存随意删除。保存前会检测其他窗口/编辑器的修改，发生冲突时重新打开内容后再编辑。

保持启动窗口运行。管理面板仅在 `npm run dev` / `npm run manage` 时启用，`npm run preview` 和 GitHub 发布页面不提供编辑接口。

## 1. 以后新内容放哪里

```text
source/                       ← 网站源码，提交到 Git
  _posts/                     ← 技术文章：一个 .md 文件一篇
  _notes/                     ← 生活随笔：一个 .md 文件一篇
  _pages/about.md             ← 关于页：直接编辑 Markdown
  _data/
    site.yml                  ← 站名、个人信息、首页图、网站地址
    categories.yml            ← 专栏名称、介绍、封面
    gallery.yml               ← 相册：图片路径、标题、说明
    music.yml                 ← 歌单：曲名、歌手、音频路径
  assets/
    images/posts/             ← 新文章和随笔的图片
    images/gallery/           ← 相册图片
    images/columns/           ← 专栏封面
    images/home.jpg           ← 首页背景图
    audio/                    ← 本地预览音频，不提交 Git
    css/site.css              ← 样式源码
    js/                       ← 页面与播放器交互源码
  index.html                  ← 导航、页面外壳
scripts/                      ← 构建、预览、新建文章命令
  build.cjs                   ← Markdown/YAML 生成静态页面
  dev.cjs                     ← 保存后自动构建与刷新
  preview.cjs                 ← 预览最终 dist
  server.cjs                  ← 静态服务、音频分段请求
  new.cjs                     ← 按模板创建文章
  build.test.cjs              ← 构建流程测试
templates/post.md             ← 新文章模板
.github/workflows/pages.yml   ← GitHub 自动构建和部署
package.json                  ← 项目命令与依赖
package-lock.json             ← 依赖版本锁定，提交到 Git
node_modules/                 ← npm 安装得到，不提交
dist/                        ← npm run build 自动生成，不提交
```

原来的 5 篇文章已经放回 `source/_posts/`。示例随笔在 `source/_notes/给生活留一点空白.md`；它标记为 `demo: true`，只展示在随笔页，不计入正式文章数量。

## 2. 首次安装与日常预览

需要 Node.js 22 或更新版本（发布使用 Node.js 24）。PowerShell：

```powershell
cd D:\new_homepage
npm ci
npm run dev
```

打开 http://127.0.0.1:4173/ 。保持终端运行，修改 `source/` 下的 Markdown、图片、配置后保存，会自动生成并刷新浏览器。停止时在终端按 Ctrl+C。预览端口仍为 4173。

已经安装过依赖且 package-lock.json 没变化，之后直接 `npm run dev` 即可。

## 3. 新增文章和随笔

```powershell
cd D:\new_homepage
npm run new -- "我的新文章"
npm run new -- "周末散步" --note
npm run new -- "还没写完的文章" --draft
```

分别创建 `source/_posts/我的新文章.md`、`source/_notes/周末散步.md`，以及带 `draft: true` 的草稿。命令会填写当天日期。草稿不显示，写完改成 `draft: false`。

也可以直接复制 `templates/post.md` 到对应目录，填写文章头：

```yaml
---
title: 我的新文章
date: 2026-12-01
categories:
  - 数字 IC
tags:
  - Verilog
  - RTL
description: 这篇文章主要讲什么。
cover: /assets/images/posts/my-cover.jpg
katex: true
draft: false
---
```

正文从第二个 `---` 后开始，使用正常 Markdown。文件名默认作为文章标识；发布后尽量不要改文件名。需要固定标识时添加 `slug: my-post`。

`categories` 的第一项作为该文章的专栏，标签可以多个。新增专栏时，在 `source/_data/categories.yml` 添加名称、介绍和封面；只在文章中填写一个新分类也会自动生成入口，但配置后才有专属封面。

数学公式需要 `katex: true`。行内用 `$x+y$`，独立公式用单独两行的 `$$` 包住公式。代码块里的美元符号不会当成公式。


随笔页与文章页一样只展示标题、摘要和封面，点击后阅读完整正文；`cover` 可以省略，纯文字随笔不会自动插入首页背景。文章头可填写 `updated: YYYY-MM-DD`，页面会显示最近更新日期。桌面文章目录根据现有二、三级标题自动生成，无需另外手写目录。

### 图片

把图片放在 `source/assets/images/posts/`，正文引用时不要带 `source`：

```markdown
![图片说明](/assets/images/posts/my-photo.jpg)
```

相册在 `source/_data/gallery.yml` 的 `photos` 下添加：

```yaml
  - src: /assets/images/gallery/my-photo.jpg
    title: 一张照片
    subtitle: 关于照片的一句话
    shape: wide
```

## 4. 编译与检查

```powershell
npm test
npm run build
npm run preview
```

`build` 会重新生成 `dist/`。`preview` 只展示这次构建结果，不监听源码；运行 `dev` 或 `preview` 其中一个即可，两个命令共用 4173 端口。

**不要双击 `dist/index.html` 预览。** 页面资源使用网站根路径，直接以 `file://` 打开时，图片、样式和脚本可能找不到。应在项目根目录运行 `npm run preview`，然后访问 http://127.0.0.1:4173/ 。终端需要保持运行；修改源码希望自动刷新时用 `npm run dev`。

`posts.js` 是从 `.md` 生成的浏览器数据，现已输出为有缩进的结构，但 **它仍然是构建产物**。编译会覆盖修改，所以应编辑对应 Markdown。

默认发布构建不包含本地音频，发布包中的歌单会自动去掉这些条目；若没有可播曲目，隐藏音乐角。`dev` 可以播放 `source/assets/audio/` 的两首本地音频。音频目录已被 Git 忽略，避免日常 `git add .` 将其一起提交。

## 5. 首次接回你现有的 GitHub 仓库

**以下步骤尚未替你执行，也没有 push。** 新目录目前没有 `.git`；你原来的仓库已经有 `source` 源码分支。确认新版满意后，可让本目录接续那个分支的历史：

```powershell
cd D:\new_homepage
git init -b source
git remote add origin git@github.com:YangHong7/YangHong7.github.io.git
git fetch origin source
git reset --mixed origin/source
git status
```

这里 `reset --mixed` 的用途是接上已有历史和索引，**不会覆盖本目录文件**；不要改成 `--hard`。随后 `git status` 会显示：旧工程文件被移除、新源码目录被加入，这是从旧博客工程迁移到当前工程的差异。先检查差异，再提交：

```powershell
git add .
git diff --cached --stat
git commit -m "Migrate blog to Markdown source workflow"
git push -u origin source
```

不使用强制推送。如果远程在 fetch 后又有新提交，应先合并远程更新。

然后在 GitHub 的 `YangHong7.github.io` 仓库：

1. 打开 Settings → Pages。
2. 将 Build and deployment → Source 设置为 **GitHub Actions**。
3. 到 Actions 运行 `Build and deploy GitHub Pages` 工作流，或再次推送 `source` 分支。
4. 若 `github-pages` 环境原来限制只能从 `main` 部署，需要允许 `source` 分支。

此后无需再手动将静态文件 push 到 `main`；旧 `main` 分支暂时保留，发布由 Actions 接管。流程为：推送 `source` → npm ci → 测试 → build → 上传 dist → GitHub Pages 部署。

工作流依据：[GitHub Pages 自定义工作流官方文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

如果选择使用一个全新的空 GitHub 仓库，则不执行 fetch/reset，改用新仓库的 remote 地址。当前配置针对 `YangHong7.github.io` 的根站点；若部署到 `用户名.github.io/仓库名/`，须把 `source/_data/site.yml` 的 `base` 改成 `/仓库名/`。

## 6. 配置完成后，每次更新只做这些

```powershell
cd D:\new_homepage
# 先写 source/_posts/ 或 source/_notes/ 下的 Markdown
npm run dev
# 看好效果后 Ctrl+C 停止预览
npm test
npm run build
git add .
git diff --cached --stat
git commit -m "Add new post"
git push origin source
```

最后在 GitHub Actions 查看本次运行是否成功。`dist/` 和 `node_modules/` 不提交，源码、Markdown、图片和 package-lock.json 要提交。

## 图片分级与多个相册

面板中的“图片库”按用途筛选：S 为首页图、头像、栏目图和文章封面等固定资源（修改前解锁）；A 为文章插图；B 为随笔配图；C 为相册照片。已有图片按配置和正文引用识别，不移动原文件。手动分级和上传用途保存到 `source/_data/media.yml`（首次使用时生成）；正在使用的固定资源不能降级。兼用图片仍能在对应的用途筛选中找到，并保留 S 保护。

在“相册管理”中新建相册，填写名称、介绍与来源说明。在 C 级图片库中选择相册筛选；上传时选择目标相册，会直接加入。点击“编辑照片 / 移动”修改说明或移到其他相册。网站相册首页显示各相册入口。原来的照片自动作为现有相册展示，不需手动迁移。

相册配置仍为 `source/_data/gallery.yml`，支持 `albums` 列表（每个相册有 id/title/description/notice），照片条目的 `album` 指向相册 id。旧的单相册配置继续兼容。删除空相册可从回收站恢复；非空相册需先移出或移动照片，图片文件不会随相册删除。

访问统计：页脚使用 Vercount 的访问次数（PV）与访客数（UV），无需维护服务器或数据库。只在 `source/_data/site.yml` 的 `url` 对应域名上加载，本地预览不计数；`visit_statistics: false` 可关闭。服务不可用时保留占位符，不影响浏览。当前 hash 路由切换不会额外计数，页面打开或刷新时计数；访客数按浏览器去重，不能视为精确人数。统计数据由第三方服务保存。

相册照片标题可留空，前台不显示文件名。面板上传不再自动使用文件名作为标题；可填写照片标题及可选说明、拍摄日期和地点。

加载优化由构建自动处理：背景原图保留，发布时用 sharp 生成 WebP 展示图；首页 HTML 提前生成，文章索引与正文分离，点击文章后才请求正文。脚本、样式和正文带内容版本，修改后自动更新地址。编辑 Markdown、管理图片、构建和推送命令均保持原样。
