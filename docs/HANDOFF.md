# 專案交接（emboss-label）

## 目標與使用情境
- 產品：**輪轉凸字標籤機（Emboss Label）**，路徑與儲存庫同名 `emboss-label`。
- 核心功能：霧面黑／復古紅／軍綠／藏青四色塑膠色帶與立體浮雕白字光影（Canvas 2D 渲染＋微手作壓紋與隨機微傾／壓力變化）、42 格單手輪轉選字轉盤（棘輪「咔」聲＋慣性吸附）、直接鍵盤輸入（完整 IME 組字保護）、重壓回彈與剪斷「喀嚓」聲、已剪標籤暫存盤、高解析透明 PNG 匯出、真實毫米比例 A4 標籤紙列印（含裁切線、份數切換、`@media print` 與 300 DPI PNG 下載）、`#` 參數分享連結（R053）、18 語系與 `offline.html` 單檔離線版。
- 目標裝置：全裝置（手機單手拇指優先＋桌面鍵盤滑鼠並重）。

## 使用者已確認的偏好、專案例外及原因
- 使用者一次性授權：自主拍板設計、實作、驗收、`offline.html`、獨立 Git 初始化提交、`gh` 公開建倉推送 GitHub Pages（`v001 · Beta`）、公開目錄走 `directory-queue.mjs` 投遞箱、建倉前遵守 `gh-throttle.mjs` 節流、完成標準收尾並登記狀態板。
- 專案例外與細節見 [AGENTS.md](../AGENTS.md) 與 [KNOWLEDGE.md](KNOWLEDGE.md)。

## 檔案分工、資料保存、版本與快取機制
- 核心檔案：`index.html`、`style.css`、`locales.js`（18 語）、`sound.js`（Web Audio 合成）、`emboss-render.js`（Canvas 2D 渲染／PNG／A4）、`app.js`、`site.js`、`download.js`、`versions.js`、`sw.js`、`version.js`（`v002`）。
- 儲存鍵：`emboss-label.language`、`emboss-label.state`（`schemaVersion: 1`，含目前文字、色帶顏色、寬度、音效、壓紋強度與已剪暫存盤）。
- 快取隔離：瀏覽器自動查版（`webapp:<scope>:browser`），主畫面獨立版手動更新（`webapp:<scope>:manual`），單檔離線版 `offline.html` 固定版本無更新碼。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產出 `offline.html`（內嵌 CSS/JS/MIT LICENSE，移除更新與歷史清單並將 R042 `moreApps` 轉為純文字網址以保持零外連）。
- 素材與授權紀錄見 [RIGHTS.md](RIGHTS.md)；原創 MIT 署名 TaiOne，圖示與音效皆程式生成，零外部 CDN。

## 本次更新的通用偏好與範本同步狀態
- 依據 `webapp-kit` 最新 `AGENTS.md`、`TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`（2026-12-25）直接從範本建立，`.webapp-kit` 基準已記錄。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- Local 測試清單：`待執行 catalog.mjs --add`
- GitHub 公開目錄投遞箱：`待建倉部署完成後執行`

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
從 `../webapp-kit` 執行：
```sh
node tools/stability-lint.mjs emboss-label
node tools/stability-smoke.mjs emboss-label
node tools/publish-app.mjs emboss-label --publish --queue
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 預期儲存庫：`https://github.com/peterkuo/emboss-label`（`main` 分支根目錄部署 Pages）
- 預期正式網址：`https://peterkuo.github.io/emboss-label/`
- 目前狀態：待本機驗收與 `gh-throttle.mjs` 冷卻解除（預計 2026-12-25 15:52:24+08:00 後）執行建倉推送。

## 如何查核線上版本與本機待發布內容
- 發布後比對 `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main`，並檢查正式首頁、`version.js` 與 `offline.html`。

## 統計、搜尋驗證及索引狀態
- GoatCounter 固定端點：`https://taione.goatcounter.com/count?p=/emboss-label/&t=emboss-label`（尚未上線，待發布後驗收）。
- `robots.txt`、`sitemap.xml` 已備妥。

## 已測項目與結果、實機待測項目
- **v002 修繕摘要（依 `docs/REVIEW.md`）**：
  1. `emboss-render.js`：`planA4Layout()` 改用真實離屏／傳入 `ctx` 實測 `measureTapeStrip()`，修復 CJK／全寬字／阿拉伯文 A4 排版寬度誤差；`drawTapeStrip()` 新增 `fitWidth` 等比縮放夾限保護（避免超長標籤衝出 186mm 裁切線與紙邊）並落實真實 `cursorIndex` 繪製。
  2. `app.js`：首次按 `STAMP` / `Space` 前於 `!state.isDirty` 先清空示範字（避免誤接成「咖啡豆A」）；`finishWheelDrag()` 加入 70ms 停指慣性歸零；`#labelInput` 支援 `Enter` 快捷剪下與中間插字游標同步；`MAX_LEN` 上限補 Toast 提示；清空狀態長度讀數顯示 `0.0 mm`；剪斷（Cut）後自動清空色帶進入下一條（Undo 同時還原色帶文字與移除托盤項目）；新增「複製 PNG（`ClipboardItem`）」按鈕與自動降級下載；`#shareBtn` 剪貼簿失敗改用 `execCommand('copy')` + 可讀長停留換行 Toast；Toast 升級 Top Layer `popover="manual"`（R098）。
  3. `index.html` / `style.css` / `locales.js`：手機版（≤780px）色帶預覽區 `.bench` 吸頂且 `.input-row` 緊接預覽下方（消除虛擬鍵盤盲打）；降噪 `.cut-btn` 紅塊為機身深鐵灰配霧面紅線點綴；`.export-bar` 改為 2×2 四鍵（複製 PNG / 下載 PNG / A4 列印 / 分享）；`.tray-mini` 升至 44px 熱區（R100）；長色帶增加左右可滑動漸層提示；18 語系補齊全部新增鍵值。
- `node tools/prepare-preview.mjs`：`Preview v002`（`offline.html` 與原始碼完全一致）。
- `node --test tools/verify.mjs`：**22/22 pass, 0 fail**（含 `planA4Layout` 真實 `ctx` 量測與超長標籤夾限新單測）。
- `node tools/stability-lint.mjs emboss-label`：**PASS (0 error(s), 0 warn(s))**。
- `node tools/stability-smoke.mjs emboss-label`：**PASS (5/5 gates)**。
- 待實機驗收：iPhone／iPad 實體靜音鍵與觸控旋轉手感、Safari 主畫面安裝、實體印表機 100% 縮放 A4 列印。

## 已知限制與下一步
- iPhone／iPad 靜音模式會靜音 Web Audio 音效；實體手指旋轉手感、Safari 主畫面安裝與真實印表機 100% 縮放列印待實機驗收。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
