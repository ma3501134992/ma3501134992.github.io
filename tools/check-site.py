"""
发布前自检：链接、锚点、图片、重复 id、meta 标签。

用法：
    python tools/check-site.py
退出码 0 = 全部通过，1 = 有问题。
"""

import os
import sys
import glob
from urllib.parse import urlparse, unquote

from lxml import html as LH

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ["index.html", "404.html"]

# (标签, 属性名, 属性值)；属性名 None 表示只要有这个标签就算通过
EXPECTED_META = [
    ("meta", "charset", None),
    ("meta", "name", "viewport"),
    ("title", None, None),
    ("meta", "name", "description"),
    ("link", "rel", "canonical"),
]

problems = []
checked = 0


def resolve_local(url_base, ref):
    """把页面里的相对引用换算成磁盘路径；外链返回 None。"""
    if ref.startswith(("http://", "https://", "mailto:", "tel:", "javascript:", "data:", "#")):
        return None
    p = urlparse(ref)
    if p.scheme or p.netloc:
        return None
    path = unquote(p.path)
    if not path:
        return None
    if path.startswith("/"):
        return os.path.join(ROOT, path.lstrip("/"))
    return os.path.normpath(os.path.join(url_base, path))


for name in PAGES:
    full = os.path.join(ROOT, name)
    if not os.path.isfile(full):
        problems.append(f"{name}: 文件不存在")
        continue

    with open(full, encoding="utf-8") as f:
        doc = LH.fromstring(f.read())

    # 重复 id
    ids = [e.get("id") for e in doc.iter() if e.get("id")]
    for i in set(ids):
        if ids.count(i) > 1:
            problems.append(f"{name}: id「{i}」重复出现 {ids.count(i)} 次")

    base = os.path.dirname(full)

    # 站内锚点
    for a in doc.iter("a"):
        href = a.get("href") or ""
        if href.startswith("#") and len(href) > 1:
            checked += 1
            if href[1:] not in ids:
                problems.append(f"{name}: 锚点 {href} 没有对应 id（正文「{(a.text_content() or '').strip()[:18]}」）")

    # 本地资源与页面链接
    for e in doc.iter():
        for attr in ("href", "src"):
            ref = e.get(attr)
            if not ref:
                continue
            target = resolve_local(base, ref)
            if target is None:
                continue
            checked += 1
            if not os.path.exists(target):
                problems.append(f"{name}: <{e.tag} {attr}=\"{ref}\"> 指向的文件不存在")

    # 关键 meta
    head = doc.find(".//head")
    if name == "index.html" and head is not None:
        for tag, attr, val in EXPECTED_META:
            if attr is None:
                found = head.find(f".//{tag}") is not None
            elif val is None:
                found = any(el.tag == tag and el.get(attr) for el in head.iter())
            else:
                found = any(
                    el.tag == tag and (el.get(attr) or "").lower() == val
                    for el in head.iter()
                )
            if val:
                label = '<{} {}="{}">'.format(tag, attr, val)
            elif attr:
                label = "<{} {}>".format(tag, attr)
            else:
                label = "<{}>".format(tag)
            if not found:
                problems.append("{}: 缺少 {}".format(name, label))


# robots / sitemap / .nojekyll
for required in ["robots.txt", "sitemap.xml", ".nojekyll"]:
    if not os.path.isfile(os.path.join(ROOT, required)):
        problems.append(f"缺少 {required}")

# 占位符残留提醒（不报错，只提示）
leftovers = []
for pattern in ("**/*.html", "**/*.xml", "**/*.txt"):
    for f in glob.glob(os.path.join(ROOT, pattern), recursive=True):
        if ".preview" in f or "tools" in f:
            continue
        with open(f, encoding="utf-8", errors="ignore") as fh:
            text = fh.read()
        for marker in ("Your Name", "you@example.com", "XX 大学", "示例论文标题"):
            if marker in text:
                leftovers.append(f"{os.path.relpath(f, ROOT)} → {marker}")

print(f"检查了 {checked} 处引用")
if leftovers:
    print(f"\n以下内容还是占位符，发布前记得替换（{len(set(leftovers))} 处）：")
    for l in sorted(set(leftovers))[:12]:
        print("  ·", l)

if problems:
    print(f"\n发现 {len(problems)} 个问题：")
    for p in problems:
        print("  ✗", p)
    sys.exit(1)

print("\n✓ 结构检查通过")
