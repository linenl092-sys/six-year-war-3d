# 《白族战争》2.5D 军事指挥室沙盘

<p align="center">
  <a href="./README.md">繁體中文</a> ｜ <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://linenl092-sys.github.io/six-year-war-3d/?lang=zh-CN">
    <img src="https://img.shields.io/badge/%E2%96%B6_2.5D_%E6%88%98%E7%95%A5%E6%B2%99%E7%9B%98-%E5%85%8D%E5%AE%89%E8%A3%85%E7%82%B9%E5%8D%B3%E7%9C%8B-f97316?style=for-the-badge" alt="▶ 立即开启线上 2.5D 沙盘（简体中文）" />
  </a>
  &nbsp;
  <a href="https://linenl092-sys.github.io/six-year-war-3d/novel/?lang=zh-CN">
    <img src="https://img.shields.io/badge/%F0%9F%93%96_%E5%8E%9F%E8%91%97%E4%B8%BB%E7%BA%BF%E5%B0%8F%E8%AF%B4-%E7%AC%AC%E4%B8%80%E3%83%BB%E4%BA%8C%E9%83%A8_46_%E4%B8%87%E5%AD%97-c8a45d?style=for-the-badge" alt="📖 线上阅读原著小说（简体中文）" />
  </a>
  &nbsp;
  <a href="https://linenl092-sys.github.io/six-year-war-3d/codex/?lang=zh-CN">
    <img src="https://img.shields.io/badge/%F0%9F%93%9A_%E4%B8%96%E7%95%8C%E8%A7%82%E8%AE%BE%E5%AE%9A%E9%9B%86-%E7%A7%8D%E6%97%8F%E3%83%BB%E9%AD%94%E6%B3%95%E3%83%BB%E5%8D%81%E5%85%AD%E5%9B%BD-38bdf8?style=for-the-badge" alt="📚 世界观设定集与战史图鉴（简体中文）" />
  </a>
</p>

- 🗺 **2.5D 战略沙盘（简体直达）**：https://linenl092-sys.github.io/six-year-war-3d/?lang=zh-CN
- 📖 **原著主线线上阅读（第一・二部）**：https://linenl092-sys.github.io/six-year-war-3d/novel/?lang=zh-CN
- 📚 **世界观设定集与战史图鉴**：https://linenl092-sys.github.io/six-year-war-3d/codex/?lang=zh-CN

[![点击立即开启《白族战争》2.5D 战略沙盘](docs/preview.png)](https://linenl092-sys.github.io/six-year-war-3d/?lang=zh-CN)

<p align="center"><em>▲ 点击图片即可直接进入线上互动沙盘并自动以简体中文开启（电脑／平板浏览器免安装即开即玩）</em></p>

以 **Three.js + OrbitControls** 打造的 2.5D 互动战略沙盘，完整沿用 `six-year-war` 的 `1000 × 620` 向量国界与战史资料。

## 三大模式亮点
- **历史时间轴沙盘（0～72 个月）**：动态呈现蓝线（第 1～2 年）、绿线（第 3～4 年）、黄线（第 5～6 年）战局推进、8 场主要战役、19 场次级交锋与各国情报档案；支持 **10 章剧院自动运镜导览（Story Tour）**与**离线 0–72 月 WebM 缩时录影汇出**。
- **《总署长的六年》模拟兵棋（`G`）**：扮演总署长统筹四大执政流派、殷东内政、160 席议会表决与 **72 张条件分支事件卡／关键人物线**，支持 AI 推演观战、15 步规划撤销（Undo）、4 槽多槽存档与档案馆纪录。
- **《东大陆轻战棋》（`W`）**：回合制战棋模式，内含 **8 场由浅入深战役剧本**（含 **5 回合互动新手教学关**、6 场正史局部战役与全面大战役），支持**攻防胜率预估面板**、战术能力、兵种征募、指挥官部署、铁路工程破坏、**悔棋（`Ctrl/Cmd+Z`）**、**4 槽多槽存档**与 AI 对战／观战回放。

## 多媒体资产、桌面版与核心升级
- **多媒体资产管线（`assets/`）**：内置 **5 首动态氛围循环配乐（BGM）**、**12 组战术音效（SFX）**（已压缩为 MP3，音频总体积约 `1.20 MB`）、**10 张复古战争油画事件／终局插图**与 **12 / 12 张油画角色立绘**（含全部 8 位战棋名将与安西、格雷、哈根上将、贝克等 4 位执政流派领袖），全部采用离线相对路径加载；可由 `npm run build:audio` 重新生成压缩音频。
- **Electron 桌面版封装（`desktop/`）**：提供独立封装环境（与网页版根目录 `package.json` 隔离，不影响 GitHub Pages 部署速度），支持 `app://` 协议离线执行与本机 `saves/` 存档双写同步；可使用 `npm run desktop` 启动与 `npm run pack:win` 打包 Windows 版本。
- **v7.5 体验升级**：补齐 **5 回合互动新手教学**、**战斗胜率预估与特殊行动（空降破袭／舰炮炮击）预览面板**、**统一 4 槽多槽存档与复原（Undo）**、**8 场战棋战役剧本**与 **72 张总署长条件分支事件**。
- **v7.6 人口点地形避峰重构（`popDots.js`）**：严格守恒 **2,278 个战前人口点**（终局熄灭 **600 点**，对应 6,000 万死难），对齐作者手绘原稿分布，结合纯数学 3D 地形高度／坡度查询器避开高山雪脊（`h > 1.4` 归零），并沿 **35 条高精度三阶河谷**与低地海岸聚落分布。
- **东大陆轻战棋扩充与地形贴合**：全面战役扩展至 **41 节点**（依紫点密度新增 6 座联军大后方据点），加入**四代魔法威胁条**、两姑寺持久战工兵建筑（**反空间抑制塔**／**占领区合成兵工厂**），并为山地与高原据点／单位／路线加上 **3D 地形贴合与堡垒底座**。
- **全站繁体／简体即时切换（`繁 / 简`）**：主沙盘（历史／总署长／战棋）、设定集与小说阅读器三站共用离线繁简转换与 `localStorage` 记忆、支持无损还原繁体、繁简双向互通搜索，并支持 `?lang=zh-CN` 网址直达。

## 鼠标与键盘操作
- **鼠标左键拖拽**：旋转沙盘视角（已限制俯仰角，不会穿入底板）
- **鼠标滚轮**：缩放远近
- **鼠标右键拖拽**：平移视角（兼容触控板与双指触控）
- **悬停／点击**：悬停显示即时名称提示框；点击国家板块、城市锚点、攻势弧线或战役光柱可于右侧滑出情报面板
- **快捷键**：`Space` 播放／暂停、`←` / `→` 前后一个月、`1`–`4` 地图滤镜模式、`C` 剧院自动运镜导览、`V` 汇出 0–72 月缩时影片、`G` 总署长模式、`W` 东大陆战棋、`M` 测距仪、`R` 重置视角、`T` 正俯视、`H` 模式导览、`Ctrl/Cmd+Z` 悔棋／规划撤销、`ESC` 关闭情报面板

## 图层与时间轴功能
- **0～72 个月连续时间轴**：附蓝／绿／黄三阶段色段、战役刻度点、年份快跳列、播放倍速（`1×` / `2×` / `4×`）、剧院自动运镜导览与前端离线 WebM 缩时录影汇出。
- **图层开关**：领土板块与战线、**高原／山脉雕塑地貌与 2K 冲积平原生态地表肌理**、**正史 35 条三阶高精度河川水系与刻蚀河岸 Shader**、**海峡动态 Shader 水波**、战略铁路与断点、攻势弧线、重点城市（22 座）、战役光柱（8 场主要会战）、战略资源节点、次级交锋（19 场）、国家标签、**防重叠前线兵力数字（含距离 LOD 与引线）**、**3D 人口／伤亡柱状图**与 **3D 紫点人口（2,278 点，地形避峰与沿河聚落）**。

## 目录结构与资料来源
- `data/`：只读复制自 `../six-year-war/src/data/` 之 **7 个**资料档（`mapGeo.js`、`timeline.js`、`battles.js`、`nations.js`、`demographics.js`、`magicTech.js`、`worldSettings.js`），原项目零改动。
- `vendor/`：本地 `three.module.js`、`three.core.js`、`OrbitControls.js` 与授权档。
- `src/`：坐标几何、战局状态引擎、Three.js 场景、HUD、输入与模式控制器、游戏／战棋引擎、离线繁简转换核心（`zhConvert.js`、`zhDom.js`）与样式源码。
- `assets/`：离线多媒体资产（`audio/bgm/`、`audio/sfx/`、`illustrations/`、`portraits/`）。
- `desktop/`：Electron 桌面版封装源码与独立 `package.json`（不影响网页部署依赖套件）。
- `tests/`：基于 Node 内置 `node:test` 的核心回归测试（时间轴、人口点守恒、总署长引擎、战棋引擎、多槽存档与繁简转换）。
- `scripts/`：`fetch-vendor.mjs`、`sync-data.mjs`、`sync-novel.mjs`、`sync-codex.mjs`、`generate-audio.mjs`、`build.mjs`、`build-novel.mjs` 与 `build-codex.mjs` 打包与生成脚本。
- `novel/`：主线第一、二部精修原稿（只读同步）与独立 `/novel/` 线上阅读器源码。
- `codex/`：独立 `/codex/` 世界观设定集与战史图鉴源码（直接汇总 `data/` 之种族、魔法、十六国、战役、年表与人口经济资料）。
- `docs/`：预览截图 `preview.png`（用于 README 与社交分享预览卡）。

## 本地离线开启、测试与开发构建
如需在无网络环境下本机执行，构建后直接双击根目录的 `index.html` 即可于浏览器离线开启（**不需启动本机服务器、不依赖外部 CDN**；如需浏览多媒体音频与插图，建议使用本地服务器或 Electron 桌面版）。

```bash
npm install             # 安装开发依赖套件
npm test                # 执行 Node 内置自动化回归测试（CI 部署前自动卡关）
npm run fetch-vendor    # 由 node_modules 更新 vendor/
npm run sync-novel      # 从 ../六年戰爭 只读同步主线第一・二部定稿
npm run sync-codex      # 从 ../six-year-war 只读同步 worldSettings.js 与 magicTech.js
npm run build:audio     # 重新生成 assets/audio/ 动态 BGM 与 SFX MP3
npm run build           # 产出离线 index.html、dist/ 沙盘、dist/novel/ 与 dist/codex/
npm run desktop:install # 安装 desktop/ 内 Electron 依赖套件
npm run desktop         # 启动 Electron 桌面版
npm run pack:win        # 构建三站并打包 Windows 桌面安装／执行档
```

## 授权声明（Dual License）
本项目采用**双轨授权**，详见 [LICENSE](LICENSE)：
- **项目源代码**（`src/`、`scripts/`、`desktop/`、`tests/`）：采用 **MIT License** 授权。
- **原创世界观内容与多媒体资产**（`novel/`、`codex/`、`data/`、`assets/`、`docs/`）：**All Rights Reserved（保留所有权利）**，未经作者书面授权不得重制、改作、散布或作为商业用途。
- **第三方函式库**（`vendor/`）：遵循各自原始开源授权条款。
