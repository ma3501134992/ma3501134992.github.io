# 马敖 Ma Ao · 个人主页

深色编辑风格的单页个人主页。**零构建**：没有打包器、没有框架、不装依赖，推送到 GitHub 就上线。

- 站点：<https://ma3501134992.github.io>
- 体积：全站约 130 KB，首屏无外部请求
- 内容来源：`辅助申报材料 马敖-2424020022.docx`、`智科2401 马敖个人简历.docx`

## 公开信息边界

页面**不包含**学号、手机号、出生年月、籍贯、性别、政治面貌。这些属于可长期检索的个人标识，不适合放在公开网页上。邮箱保留（学术主页惯例）。

对外信息只有：姓名、学校/学院/专业/年级、研究方向、论文、项目、专利与软著、竞赛荣誉、邮箱、GitHub。

## 动效是怎么做的

| 效果 | 实现 | 说明 |
| --- | --- | --- |
| 惯性平滑滚动 | Lenis（MIT，16 KB，本地引入） | 滚轮带缓动，锚点跳转也走同一套插值 |
| 章节渐显 / 逐行上滑 | 原生 `animation-timeline: view()` | 跑在合成器线程，不占主线程 |
| 首屏随滚动淡出上移 | 原生 `animation-timeline: scroll(root)` | 同上 |
| 论文卡片粘性堆叠 | `position: sticky` + 递增 `top` | 纯 CSS，无 JS |
| 项目横向长廊 | `position: sticky` + rAF 位移 | 滚动距离换算成 translateX |
| 姓名铺满整栏 | `Range` 测宽 + 等比换算 | 现为 461 px 字号、1285 px 宽，正好顶满栏 |
| 自定义光标 / 磁吸 | rAF + lerp | 只在有精确指针的设备启用 |

没有用 GSAP：两个包 115 KB，而上面这些效果用原生 API 加快量脚本就够，滚动动画在合成器上更稳。

**无障碍**：`prefers-reduced-motion: reduce` 时自动关掉惯性滚动、光标、跑马灯和所有滚动动画，内容直接呈现最终状态。没有 JS 也不会白屏——所有「隐藏」状态都挂在 `js-ready` 之后。

## 目录结构

```
.
├── index.html              主页（内容都在这里）
├── 404.html                404 页
├── assets/
│   ├── css/main.css        全部样式与滚动动画
│   ├── js/app.js           滚动交互（约 260 行）
│   ├── vendor/lenis.min.js 平滑滚动库
│   └── img/                favicon、分享图
├── tools/
│   ├── check-site.py       发布前自检：死链、锚点、meta
│   ├── make-assets.py      重新生成 favicon 与分享图
│   └── shot.js             多滚动位置截图（验证动效）
├── robots.txt / sitemap.xml / .nojekyll
```

## 本地预览

```bash
python -m http.server 8765
# 打开 http://127.0.0.1:8765
```

必须用本地服务器，不要直接双击：`file://` 下部分浏览器策略会让脚本表现异常。

## 部署

**已上线**：<https://ma3501134992.github.io> —— 仓库 `ma3501134992/ma3501134992.github.io`，Pages 走 `main` 分支根目录，`.nojekyll` 让 GitHub 跳过 Jekyll 直接发布。

日常更新：

```bash
git add -A && git commit -m "更新内容" && git push
```

推送后约 1 分钟自动重新构建。

首次搭建的完整步骤（已完成，留作记录）：新建公开仓库并命名为 `<用户名>.github.io` → `git remote add origin ...` → Settings → Pages → Deploy from a branch → `main` / `/ (root)` → Save。不需要 GitHub Actions。

## 详情弹层与证据图

页面上 9 个条目可以点开看详情：3 篇论文、4 个代表性成果、2 项获奖。

- 用原生 `<dialog>` + `showModal()`，自带焦点捕获与 Esc 关闭
- 内容写在 `<template id="detail-xxx">` 里，点击时才注入 DOM，所以图片不会在首屏加载
- 打开弹层时 lenis.stop() 冻结页面滚动，关闭时恢复并清空节点
- 滚动容器必须带 data-lenis-prevent，否则 Lenis 会拦截滚轮，弹层里滚不动（这是最容易漏的一处）
- 图层可点击，在新标签打开原图

图片来自 `辅助申报材料 马敖-2424020022.docx`，从 docx 里按文档顺序抽原图，再用 Pillow 压到 1400 px 长边、JPEG q84，合计约 1.4 MB。

**筛选原则**：只保留机构出具的正式文件（期刊首页、投稿系统、立项通知、任务书、平台截图、专利证书、软著证书、获奖证书）。

### 脱敏

| 处理 | 对象 | 说明 |
| --- | --- | --- |
| 黑条遮盖 | 任务书封面「联系电话」 | 原图 4762×6735，遮盖区域 x 2490–3880 / y 4180–4330 |
| 不采用 | 任务书签字页 | 含手写签名、单位与个人手机号 |
| 不采用 | 实践证明 / 志愿服务证明 | 页脚印有身份证号 |
| 不采用 | 技术转让合同 | 含账户与金额条款 |

新增图片前先确认：任何一页出现身份证号、手机号、银行卡号、手写签名，要么遮盖坐标后使用，要么直接不采用。本机没有 OCR，遮盖坐标需人工在看图后确定，再用 Pillow 画黑框。

增删详情：在 `index.html` 里加一个 `<template id="detail-xxx">`，再给触发按钮加 `data-detail="xxx"`。图片放 `assets/img/evidence/`。

## 证明材料图集

原始申报材料的 136 页全部上站，按材料章节分 10 组，点击看大图。

**脱敏**：本机没有 tesseract，改用 Windows 自带 OCR（`Windows.Media.Ocr`，PowerShell 5.1 调 WinRT）。流程在 `tools/ocr-redact.ps1`：

1. 把页面缩到 2400px 再识别，保证速度与精度
2. **按词**匹配 18 位身份证 / 15 位身份证 / 手机号 / 学号，涂黑命中词的包围盒
3. 另有一条标签规则：整行出现「联系方式 / 联系电话 / 身份证号 / 手机号码」时，把该行从标签到页边整条涂黑——手写号码 OCR 认不出来，只能整段遮
4. 输出 1000px / q74，总计 12.3 MB

踩过的两个坑：整行拼接后再匹配会把邮箱里的零散数字凑成 15 位号码（误伤论文作者邮箱）；OCR 会把中文拆成「联 系 方 式」这样的单字词，所以标签匹配必须先去掉空格、再按整行判断。

## 内容规模

| 板块 | 数量 |
| --- | --- |
| 论文 | 1 篇 SCI 见刊 + 1 篇审稿中 + 1 篇拟录用 + 1 项会议墙报 |
| 项目 | 主持 2 项、参与 1 项 |
| 发明专利 | 授权 5 项（第一发明人 1 项）、实审 2 项 |
| 软件著作权 | 18 项，其中第一著作权人 14 项 |
| 学科竞赛 | 11 项（国家级 1、省级 6、赛区级 1、市级 1、校级 2） |
| 校内荣誉 | 13 项 |
| 社会服务 | 校内工作 3 项、志愿服务 5 项 |

## 内容维护

改 `index.html`，结构如下：

| 区块 | 位置 | 注意 |
| --- | --- | --- |
| 首屏姓名 | `<h1 class="hero__name">` | 一行一个 `.line-mask`，字号由脚本自动算，不用手调 |
| 01 关于 | `#about` | 大标题那句话 `.statement`，灰字用 `<span class="dim">` |
| 02 动态 | `#news` | 按时间倒序，最新的放最上面 |
| 03 论文 | `#publications` | 每张 `<article class="pub" style="--i:N">`，`--i` 从 0 递增，决定堆叠下移量 |
| 04 项目 | `#projects` | `.pcard` 卡片，脚本按轨道总宽自动算滚动距离，加减卡片不用改 JS |
| 05 荣誉 | `#honors` | 两列网格，`<li>` 直接增删 |
| 06 联系 | `#contact` | 邮箱、外链 |

新增或删除整节时，记得同步三处：`<section>` 的 `sec-num`、顶部 `.head-nav` 的锚点、`assets/js/app.js` 里 `sections` 数组的编号。`check-site.py` 会报出锚点与 id 对不上的问题。

分享图：改 `tools/make-assets.py` 顶部的 `NAME` / `NAME_CN` / `INITIAL` / `LINES`，跑一次 `python tools/make-assets.py`。

改完自检：

```bash
python tools/check-site.py
```

## 调整外观

`assets/css/main.css` 顶部是全部设计变量：

```css
--bg:     #0a0a0b;   /* 底色 */
--ink:    #f4f1ea;   /* 正文（暖白） */
--accent: #d6553a;   /* 强调色，现为朱红 */
--gut:    clamp(20px, 5.4vw, 96px);  /* 左右留白 */
```

改 `--accent` 一处，序号、日期、链接悬停、光标环会一起变。

想减弱动效又不想全关：删掉 CSS 里 `@supports (animation-timeline: view())` 整段，滚动动画就没了，布局照常。想彻底关掉平滑滚动：把 `app.js` 里 `new window.Lenis(...)` 那段注掉，退回系统原生滚动。

## 工具

```bash
python tools/check-site.py     # 死链 / 锚点 / meta
python tools/make-assets.py    # 重生成 favicon、Apple 图标、分享图
node tools/shot.js             # 10 个场景截图，输出到 .preview/
```

`tools/shot.js` 用 Chrome DevTools Protocol 驱动，因为 `chrome --headless --screenshot` 有两个坑：窗口宽度有 500 px 下限（390 px 手机端会被裁），且无法定位滚动位置（看不到滚动动画的真实状态）。脚本每次随机端口并强杀进程树，避免残留实例占端口；另含一个 `prefers-reduced-motion` 回归场景，防止动效关闭时白屏。

## 常见问题

**滚动没有惯性？** 系统开启了「减少动态效果」时是预期行为。否则检查 `assets/vendor/lenis.min.js` 是否加载成功。

**横向长廊不动？** 窗口宽度 ≤ 900 px 时按设计退回纵向列表。桌面上不动就检查 `.projects` / `.pin__track` 结构是否被破坏，脚本靠这两个选择器定位。

**手机地址栏导致高度跳动？** 已用 `100svh` 而非 `100vh`。

**中文断行把词拆开？** 大标题用了 `word-break: auto-phrase`（Chrome 119+），旧浏览器会退化成任意字间断行。

**「丁玎」的「玎」显示异常？** 这是个生僻字（U+73CE），部分字体缺字形会回退。介意的话可以改成全角空格分隔或换通用字体。

## 第三方

`assets/vendor/lenis.min.js` — [Lenis](https://github.com/darkroomengineering/lenis)，MIT 许可。
