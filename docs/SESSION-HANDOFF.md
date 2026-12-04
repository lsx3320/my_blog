# 会话交接（给新会话看的现状快照）

> 用途：替代「[后生仔网站开发]」那个 190 轮的老会话。新会话先读这一页，再动手。
> 最后更新：丙午年孟冬之廿七（2026-12-05）00:52，对应提交 `5eb85d1`。

## 一、这是什么

个人博客 / 刊物，域名 `lushixiao.cn`，**Astro 6 静态站**，部署在 **Cloudflare Pages**（仓库 `lsx3320/my_blog`，push 到 main 自动构建）。
视觉是中文刊物杂志风：纸色 `#f7f4ec`、墨色 `#1c1b17`、朱砂红 `#c23b22`。

## 二、怎么跑、怎么发

```bash
cd ~/my_blog
npm run build          # 构建到 dist/
npm test               # storage / site-fixes / image-cdn / page-note 四组测试
npm run dev            # 本地开发
git add -A && git commit -m "..." && git push   # push 即触发 Cloudflare Pages 部署
```

## 三、目录地图

| 位置 | 作用 |
|---|---|
| `src/pages/index.astro` | 首页（封面、最近记录、网站数据） |
| `src/pages/posts/` | 文章列表 `index.astro` + 详情 `[slug].astro`（含语音播报） |
| `src/pages/diary*` | 随笔（写 / 看 / 列表），带密码门 |
| `src/pages/gallery.astro` | 相册（图片查看、铺满逻辑） |
| `src/pages/moments.astro` | 朋友圈 / 动态 |
| `src/pages/links.astro` | 网站中转（存网址 + AI 识别概括） |
| `src/pages/timeline.astro` | 时间轴 |
| `src/styles/global.css` | 全局样式，手机端点按高亮等都在这里 |
| `src/content/` | 文章内容（Markdown） |
| `src/memo-card/` | 便签卡片（jsonbin 云同步 + AI 整理） |
| `scripts/` | 图片优化、音频生成、测试 |

## 四、最近做完的（按时间倒序）

1. 手机端点按高亮**真的铺满通栏了**：`1b75b8e` 那版 `±100vw` 阴影其实整块落在屏幕外（行宽 350 < 屏宽 390，阴影又没加 spread，左右各留 20px 白边，等于没改）。现改为 `box-shadow: 0 0 0 100vw` 铺满整屏 + `clip-path: inset(0 -100vw)` 把上下裁掉，只留与行等高的通栏色带。390×844 模拟器逐像素验过：左右贴边、上下不过界（行高 167.5 / 119 / 47 与色带高度一致）、滑走 400ms 内清空。**尚未真机确认**。
2. `aae054b` 点按文章高亮铺满全宽，去掉左右白边。
3. 随笔卡片只留年份、修正标题与正文重复的一号标题。
4. 语音播报：切文章不再串播、默认 1.5 倍速、播放列表固定在右下与 BGM 共存。
5. 页边留言（左下水晶弹层 + Turnstile 验证）已上线。
6. 微信打开被拦截 → 已放验证文件、已提交备案材料（`鄂ICP备2024037507号` 已挂页脚）。

## 五、明确不做的（别再提）

- 随笔「锁卡片」功能：做了三轮没达成，已回滚，不做。
- 网站数据看板：放弃，只保留 Cloudflare Web Analytics 的 beacon。
- 论文翻译模块：已清理。

## 六、已知坑

- **Cloudflare Pages 环境变量里要有 `GITHUB_TOKEN`**，随笔/留言的云端写入靠它；缺了会报「服务端未配置 GITHUB_TOKEN」。
- `links.astro` / `memo-card` 的「AI 识别」是**浏览器直连 DeepSeek**，key 存在访问者 localStorage —— 不要把它们和 `DEEPSEEK_API_KEY` 混为一谈，那里扣的是填 key 的人的钱。
- 站内已有两个 Pages 项目（`my-blog-2ot`、`my-blog1-5q3`），只认 `lushixiao.cn` 绑定的那个。
- 图片必须走 `npm run images:optimize` 后再提交，避免仓库里堆大图。
- **点按高亮有两条触发**：`:active` 在部分手机浏览器不生效，真正生效的是 `src/scripts/nav-feedback.ts` 加的 `.is-pressed`。改这条规则时两个状态都要写（统一写在 `global.css` 的 `@media (max-width: 700px)` 里）。
- **通栏阴影必须配 `clip-path`**：`box-shadow` 的 spread 是四面等量的，只写大 spread 会上下糊满整屏；`clip-path: inset(0 -100vw)` 只裁上下、放开左右。反过来，只写 `±100vw` 偏移不加 spread，阴影会整块落到屏幕外。
- 视觉回归可以不开真机：用 `~/Library/Caches/ms-playwright/chromium_headless_shell-1248/.../chrome-headless-shell` 起 CDP（Node 22 自带 WebSocket，不用装 playwright），`Emulation.setDeviceMetricsOverride` 设 390×844/dpr2，`Input.dispatchTouchEvent` 按住截图，再用 `sharp` 逐像素量色带边界。

## 七、省钱约定（重要）

这个站的历史会话累计烧了 **约 ¥52**（只算 DeepSeek 计费的部分）。最贵的三次：孟冬之廿五（12-03）那句「继续」¥7.82、孟冬之廿七（12-05）那句「上下滑动还是左右留白」¥8.89、孟冬之初四（11-12）的「继续」¥3.10。原因不是计费错，而是：**70 万 tokens 的长上下文 + deepseek-v4-pro + 冷缓存整段重算**。

在这个会话里请按下面来：

1. **模型固定 `deepseek-flash`**，不要在会话中途切到 v4-pro（贵 19–30 倍）。
2. **一次说清需求**，别用「继续」试探；每次追问都要重发全量上下文。
3. **别一边改技能/装插件、一边在这个会话里干活** —— 技能和工具清单一变，缓存整体失效，一步就是几块钱。
4. 需要长时间摸索的活，宁可开新会话，也不要在一个会话里连打几十轮。
5. 大改前先看 `git log --oneline -5`，别重复已经做过的修改。
