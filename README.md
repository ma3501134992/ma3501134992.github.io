# 个人主页 · ma3501134992.github.io

零依赖的静态个人主页：只有一个 HTML、一份 CSS、一个 80 行的 JS。没有框架、没有构建步骤、不加载任何外部字体或 CDN，推送到 GitHub 就上线。

预览：<https://ma3501134992.github.io>

---

## 目录结构

```
.
├── index.html              主页（要改的内容几乎都在这里）
├── 404.html                访问不存在路径时的提示页
├── assets/
│   ├── css/style.css       样式：配色、字号、断点
│   ├── js/main.js          深浅色切换、导航高亮
│   └── img/                favicon、社交分享图
├── tools/
│   ├── check-site.py       发布前自检：死链、锚点、重复 id、缺失 meta
│   ├── make-assets.py      重新生成 favicon 与分享图
│   └── shot.js             无头浏览器截图（改版后自查用）
├── robots.txt / sitemap.xml
└── .nojekyll               告诉 GitHub Pages 不要跑 Jekyll
```

---

## 一、本地预览

```bash
# 任选其一，在项目根目录执行
python -m http.server 8765
npx serve .
```

然后打开 <http://127.0.0.1:8765>。

> 直接双击 `index.html` 也能看，但用本地服务器更接近线上的真实效果。

---

## 二、部署到 GitHub Pages

### 1. 建仓库

新建一个 **公开** 仓库，名字必须是 `<你的用户名>.github.io`，也就是：

```
ma3501134992.github.io
```

名字写错就访问不到根域名，这是唯一不能马虎的一步。

### 2. 推送代码

```bash
git remote add origin https://github.com/ma3501134992/ma3501134992.github.io.git
git branch -M main
git push -u origin main
```

### 3. 打开 Pages

仓库 → **Settings** → 左侧 **Pages** →

- Source 选 **Deploy from a branch**
- Branch 选 **main**、目录选 **/ (root)**
- 点 **Save**

等一两分钟，访问 `https://ma3501134992.github.io` 就有了。

> 不需要 GitHub Actions，也不需要 Jekyll 配置。`.nojekyll` 的存在会让 GitHub 跳过 Jekyll 处理，原样发布文件。

---

## 三、把占位内容换成你自己的

全站只有 `index.html` 需要改。用编辑器搜索下面这些词，逐个替换：

| 搜索 | 换成 | 出现位置 |
| --- | --- | --- |
| `Your Name` | 你的英文名 / 拼音 | 侧栏标题、页脚、meta、分享图 |
| `你的名字` | 你的中文名 | 侧栏副标题 |
| `XX 大学` / `XX 教授` | 学校、导师 | 侧栏、关于、动态、荣誉 |
| `you@example.com` | 你的邮箱 | 侧栏、页脚 |
| `硕士研究生 · 计算机科学与技术` | 你的身份 | 侧栏 |
| `示例论文标题` | 真实论文标题 | 论文 |

几处容易漏的地方：

- **头像**：现在是首字母占位圆。换成照片 → 删掉 `<div class="avatar" aria-hidden="true">Y</div>`，改成
  `<img class="avatar" src="assets/img/avatar.jpg" alt="你的名字">`，图片丢进 `assets/img/`。
- **社交链接**：侧栏 4 个链接改 `href`。GitHub 已经填好；Scholar 换成你的主页地址；简历改成真实 PDF 路径（把 PDF 放进 `assets/` 再填路径，不要留 `#`）。
- **论文列表**：每条是一个 `<li class="pub">`，复制整块改内容。BibTeX 在 `<details>` 里，直接改文本即可。
- **不要的小节**：整段 `<section id="...">` 删掉，再删掉顶部 `<nav>` 里对应的一行 `<a>`。
- **分享图**：图标里的字母由 `tools/make-assets.py` 顶部的 `INITIAL` 决定，改名后把它改成你英文名的首字母，跑一次 `python tools/make-assets.py`，favicon 和分享图会一起重新生成。头像那个圆圈里的字母在 `index.html` 里（`<div class="avatar">Y</div>`），手动改。

改完跑一遍自检：

```bash
python tools/check-site.py
```

它会列出死链、锚点错位、重复 id，以及还没替换的占位符。

---

## 四、改外观

打开 `assets/css/style.css`，最上面 `:root` 里就是全部主题变量：

```css
--bg:     #fcfbf8;   /* 页面底色，暖白 */
--ink:    #17181a;   /* 正文色 */
--accent: #a03a28;   /* 强调色，现在是朱红 */
```

改 `--accent` 一个值，链接、小节序号、日期、激活状态会一起变。深色模式在下面的 `[data-theme="dark"]` 里，改同一批变量。

字体用的是系统字体栈，`--font-serif` 管姓名和论文标题，`--font-sans` 管正文。想换字体替换这两行即可，但**不建议引入外部字体文件**——现在整站零请求，国内打开也快。

响应式断点在 880px 和 480px，改布局时注意同时看这两个宽度。

---

## 五、开发工具

```bash
# 结构检查（死链、锚点、meta、占位符残留）
python tools/check-site.py

# 重新生成 favicon-32.png / apple-touch-icon.png / og-image.png
python tools/make-assets.py

# 四种视口截图＋溢出测量（需要本地服务已启动，且装了 Chrome）
node tools/shot.js
```

`tools/shot.js` 用 Chrome DevTools Protocol 做真实设备模拟。注意 `chrome --headless --screenshot` 的窗口宽度有 500px 下限，量 390px 移动端会得到错误结果，所以这里走 CDP。

---

## 六、常见问题

**推上去还是 404？**
先看仓库名是不是 `<用户名>.github.io`；再看 Settings → Pages 是否显示 published；最后等 1–2 分钟，首次发布有延迟。浏览器强刷（Ctrl+F5）。

**改了内容线上没变？**
GitHub Pages 有 CDN 缓存，等几分钟。确认 `git push` 成功、Pages 的 Deploy 记录是成功的。

**中文显示成方块？**
字体栈里已含 PingFang SC / 微软雅黑 / 思源黑体。如果你在非中文系统上删过这些字体，加一个本机有的中文字体名即可。

**想绑自己的域名？**
仓库根目录加一个 `CNAME` 文件，内容只写域名（如 `example.com`），再到域名商处加 CNAME 解析指向 `ma3501134992.github.io`。同时把 `index.html` 里的 `canonical`、`og:url`、`og:image` 和 `sitemap.xml` 里的地址一并改掉。
