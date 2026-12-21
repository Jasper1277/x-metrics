# X Metrics

**English** | [中文](#中文)

A lightweight Chrome extension (Manifest V3) that shows post analytics on **x.com / twitter.com** — using only data X already loaded in the page. No API keys, no background server, no tracking.

## Download

- **Direct download (extension package, v2.0.0):**
  https://github.com/Jasper1277/x-metrics/releases/download/v2.0.0/x-metrics-v2.0.0.zip
- All releases: https://github.com/Jasper1277/x-metrics/releases
- Source archive (main branch): https://github.com/Jasper1277/x-metrics/archive/refs/heads/main.zip

## Install (unpacked)

1. Download the zip above and unzip it.
2. Open `chrome://extensions` in Chrome (or any Chromium browser).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
5. Open x.com — the metrics appear in the action bar under each post. Reload the extension after updates.

Requires Chrome **114+** (uses the native Popover API).

## Features

- **View counter** — the post's view count next to the Like button; hover (or tap) for the exact number.
- **View velocity** — views per hour, or per minute for posts newer than 90 minutes. Hidden on posts older than the selected window (48 hours by default; 7 days / 30 days / no limit).
- **Engagement rate** — (likes + replies + reposts + quotes + bookmarks) ÷ views.
- **Breakout ratio** — views ÷ the author's followers.
- **Two layouts** — *Separate icons*: every metric gets its own icon in the action bar; *Combined badge*: one badge, all details in the hover card.
- **Hide native counts** — hide X's own reply, repost and like counts (buttons keep working).
- **Icon color** — X native (inherits the action-bar color), five presets, or any custom color.
- **Local cache** — remembered metrics survive a reload for up to 6 hours (stored in this site's `localStorage`; can be turned off).
- **Settings popup** — click the toolbar icon to open the compact settings panel; includes language: follow system / 中文 / English.

## Privacy

- Reads only timeline responses that the page itself already loaded (GraphQL / REST).
- Nothing is sent anywhere; no analytics, no remote code.
- Settings live in `chrome.storage.sync`; cached metrics stay in x.com's own `localStorage` (they never leave the browser).

## Project layout

| File | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest (permissions: `storage` only) |
| `views.js` | MAIN-world content script: intercepts timeline JSON, parses metrics, renders cells and hover card |
| `views.css` | Badge / popover / native-count hiding styles |
| `bridge.js` | Isolated-world bridge: reads `chrome.storage.sync`, forwards settings to `views.js` via `postMessage` |
| `options.html` / `options.js` / `options.css` | Settings popup (opened by clicking the toolbar icon) |
| `_locales/` | English and Simplified Chinese strings |
| `icons/` | Extension icons (16 / 32 / 48 / 128) |

## Notes

- Only posts visible on the page (plus already-loaded timeline payloads) can be enriched. The post detail page (`/status/<id>`) is intentionally skipped.
- Metric definitions are read from X's response fields; when X changes its payload, the parser reads the new path first and falls back to the legacy one.

Author: [作者主页](https://x.com/JasperDai999)

---

## 中文

[English](#x-metrics) | **中文**

一个轻量的 Chrome 扩展（Manifest V3），在 **x.com / twitter.com** 上显示推文数据指标 —— 只使用 X 页面已经加载的数据，不需要 API Key，没有后台服务器，不追踪用户。

### 下载

- **直接下载（扩展压缩包，v2.0.0）：**
  https://github.com/Jasper1277/x-metrics/releases/download/v2.0.0/x-metrics-v2.0.0.zip
- 全部版本：https://github.com/Jasper1277/x-metrics/releases
- 源码压缩包（main 分支）：https://github.com/Jasper1277/x-metrics/archive/refs/heads/main.zip

### 安装（加载已解压的扩展程序）

1. 下载上面的 zip 并解压。
2. 在 Chrome 地址栏打开 `chrome://extensions`。
3. 打开右上角的 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择解压后的文件夹（里面要有 `manifest.json`）。
5. 打开 x.com，每条推文的操作栏里就会出现指标。更新扩展后需要重新加载。

需要 Chrome **114+**（使用了原生 Popover API）。

### 功能

- **浏览量** —— 在喜欢按钮右侧显示浏览量，悬停（或点击）查看精确数字。
- **浏览速度** —— 每小时浏览量；90 分钟以内的新推文按每分钟显示。超过时间窗口（默认 48 小时，可选 7 天 / 30 天 / 不限）的推文不显示速度。
- **互动率** ——（赞 + 评 + 转 + 引 + 藏）÷ 浏览量。
- **破圈倍数** —— 浏览量 ÷ 作者粉丝数。
- **两种布局** —— *分开图标*：每个指标在操作栏里单独一个图标；*合并徽章*：一个徽章，详情放在悬停卡片里。
- **隐藏原生计数** —— 可隐藏 X 自带的评论数、转贴数、点赞数（按钮仍可正常点击）。
- **图标颜色** —— 跟随 X 原生（继承操作栏颜色）、五个预设色或任意自定义颜色。
- **本地缓存** —— 刷新后指标仍保留最多 6 小时（存在本站 `localStorage`，可关闭）。
- **设置弹窗** —— 点击工具栏上的扩展图标打开小型设置面板；支持界面语言：跟随系统 / 中文 / English。

### 隐私

- 只读取页面自己已经加载的时间线响应（GraphQL / REST）。
- 所有计算都在本地完成，不向任何服务器发送数据，也不加载远程代码。
- 设置保存在 `chrome.storage.sync`；缓存的指标保存在 x.com 自己的 `localStorage` 中，不离开浏览器。

### 项目结构

| 文件 | 作用 |
| --- | --- |
| `manifest.json` | Manifest V3 清单（权限只有 `storage`） |
| `views.js` | MAIN 世界内容脚本：拦截时间线 JSON、解析指标、渲染单元格与悬停卡片 |
| `views.css` | 徽章、悬停卡片、隐藏原生计数的样式 |
| `bridge.js` | 隔离世界桥接脚本：读取 `chrome.storage.sync`，通过 `postMessage` 把设置传给 `views.js` |
| `options.html` / `options.js` / `options.css` | 设置弹窗（点击工具栏图标打开） |
| `_locales/` | 英文与简体中文文案 |
| `icons/` | 扩展图标（16 / 32 / 48 / 128） |

### 说明

- 只有页面上已经出现（或时间线里已经加载）的推文才能补全数据；推文详情页（`/status/<id>`）有意不处理。
- 指标从 X 响应字段读取：X 改版后优先读新字段，找不到时回退到旧字段。

作者：[作者主页](https://x.com/JasperDai999)
