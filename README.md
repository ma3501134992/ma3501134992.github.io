# 个人主页 · ma3501134992.github.io

深色编辑风格的单页个人主页。**零构建**：没有打包器、没有框架、不装依赖，推送到 GitHub 就上线。

- 预览：<https://ma3501134992.github.io>
- 体积：全站约 120 KB（含图标），首屏无外部请求

## 动效是怎么做的

| 效果 | 实现 | 说明 |
| --- | --- | --- |
| 惯性平滑滚动 | Lenis（MIT，16 KB，已本地引入） | 滚轮带缓动，锚点跳转也走同一套插值 |
| 章节渐显 / 逐行上滑 | 原生 `animation-timeline: view()` | 跑在合成器线程，不占主线程 |
| 首屏随滚动淡出上移 | 原生 `animation-timeline: scroll(root)` | 同上 |
| 论文卡片粘性堆叠 | `position: sticky` + 递增 `top` | 纯 CSS，无 JS |
| 项目横向长廊 | `position: sticky` + rAF 位移 | 滚动距离换算成 translateX |
| 姓名铺满整栏 | `Range` 测宽 + 等比换算 | 任何长度的名字都能撑满版面 |
| 自定义光标 / 磁吸 | rAF + lerp | 只在有精确指针的设备启用 |

没有用 GSAP：两个包要 115 KB，而上面这些效果用原生 API 加快量脚本就够，且滚动动画在合成器上更稳。

**无障碍**：`prefers-reduced-motion: reduce` 时自动关掉惯性滚动、光标、跑马灯和所有滚动动画，内容直接以最终状态呈现。没有 JS 时也不会白屏——所有「隐藏」状态都挂在 `js-ready` 之后。

## 目录结构

```
.
├── index.html              主页（要改的内容几乎都在这里）
├── 404.html                404 页
├── assets/
│   ├── css/main.css        全部样式与滚动动画
│   ├── js/app.js           滚动交互（约 250 行）
│   ├── vendor/lenis.min.js 平滑滚动库
│   └── img/                favicon、分享图
├── tools/
│   ├── check-site.py       发布前自检：死链、锚点、meta、占位符
│   ├── make-assets.py      重新生成 favicon 与分享图
│   └── shot.js             多滚动位置截图（验证动效）
├── robots.txt / sitemap.xml / .nojekyll
```

## 本地预览

```bash
python -m http.server 8765
# 打开 http://127.0.0.1:8765
```

> 必须用本地服务器，不要直接双击打开：`file://` 下部分浏览器策略会让脚本表现异常。

## 部署

1. 新建**公开**仓库，名字必须是 `ma3501134992.github.io`
2. `git remote add origin https://github.com/ma3501134992/ma3501134992.github.io.git`
   `git push -u origin main`
3. Settings → Pages → Source 选 **Deploy from a branch** → `main` / `/ (root)` → Save

不需要 GitHub Actions，`.nojekyll` 会让 GitHub 跳过 Jekyll 直接发布。

## 换成你自己的内容

只改 `index.html`。搜索替换：

| 搜索 | 换成 |
| --- | --- |
| `Your Name` | 英文名 / 拼音 |
| `你的名字` | 中文名 |
| `XX 大学` / `XX 教授` | 学校、导师 |
| `you@example.com` | 邮箱 |
| `示例论文标题` | 真实论文标题 |
| `Shanghai · CN` | 你所在的城市 |

几个结构性注意点：

- **首屏姓名**：`<h1>` 里拆成两个 `.line-mask`，一行一个词。脚本会自动按容器宽度算字号，所以名字长短都不用手动调。奇数行靠左、偶数行靠右（`text-align: right`），这是刻意的排版手法；不想要就删掉 CSS 里 `.hero__name .line-mask:nth-child(even)` 那条。
- **论文卡片**：每张是 `<article class="pub" style="--i:0">`，`--i` 决定堆叠时的下移量，从 0 开始依次加一。复制整块时记得改 `--i`。
- **项目长廊**：卡片是 `.pcard`，脚本按轨道总宽自动算滚动距离，加减卡片不用改 JS。窄屏会自动退回纵向列表。
- **删掉某一节**：整段 `<section>` 删掉，同时删掉顶部 `.head-nav` 里对应的 `<a>`，否则锚点会失效（`check-site.py` 会报出来）。
- **分享图**：改 `tools/make-assets.py` 顶部的 `NAME` / `INITIAL`，跑一次 `python tools/make-assets.py`。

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

想减弱动效又不想全关：删掉 CSS 里 `@supports (animation-timeline: view())` 整段，滚动动画就没了，其余布局照常。想彻底关掉平滑滚动：在 `app.js` 里把 `new window.Lenis(...)` 那段注掉，会退回系统原生滚动。

## 工具

```bash
python tools/check-site.py     # 死链 / 锚点 / meta / 占位符残留
python tools/make-assets.py    # 重生成 favicon、Apple 图标、分享图
node tools/shot.js             # 9 个滚动位置截图，输出到 .preview/
```

`tools/shot.js` 用 Chrome DevTools Protocol 驱动，因为 `chrome --headless --screenshot` 有两个坑：窗口宽度有 500px 下限（390px 手机端会被裁），且无法定位滚动位置（看不到滚动动画的真实状态）。脚本每次随机端口并强杀进程树，避免残留实例占端口。

## 常见问题

**滚动没有惯性？**
`prefers-reduced-motion` 开启时这是预期行为。否则检查 `assets/vendor/lenis.min.js` 是否 200 加载成功。

**横向长廊不动？**
窗口宽度 ≤ 900px 时按设计退回纵向列表。桌面上如果不动，看看 `index.html` 里 `.projects` / `.pin__track` 结构是否被破坏——脚本靠这两个选择器定位。

**手机 Safari 地址栏导致高度跳动？**
已用 `100svh` 而不是 `100vh`。如果你的浏览器仍不支持 `svh`，回退到 `100vh` 即可。

**想要回改版前的亮色学术版？**
在 git 历史里：`git show fe8b627:index.html > classic.html`（配套的 `style.css` 在同一个提交里）。

**中文断行把词拆开了？**
大标题用了 `word-break: auto-phrase`（Chrome 119+）。旧浏览器会退化成任意字间断行，属正常降级。

## 第三方

`assets/vendor/lenis.min.js` — [Lenis](https://github.com/darkroomengineering/lenis)，MIT 许可。
