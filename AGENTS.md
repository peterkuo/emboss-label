# emboss-label 專案規則

此為獨立的 GitHub Pages Web App（**輪轉凸字標籤機 / Emboss Label**）。先讀共用庫 `../webapp-kit/AGENTS.md` 及其共用章節；無法存取時讀 [docs/WEBAPP-RULES.md](docs/WEBAPP-RULES.md)。本專案具體例外優先。用繁體中文（台灣）溝通。

- 每次開工依固定順序查 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先讀完第一、二層且絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 工作區。
- 對話「收尾」依共用庫標準 SOP 更新 `docs/HANDOFF.md` 與 `docs/KNOWLEDGE.md`、確認未提交檔案、釋放專案鎖，並在狀態板回報。
- 產品修改後先跑 `node tools/prepare-preview.mjs`、`node --test tools/verify.mjs` 與共用庫 `stability-lint.mjs` / `stability-smoke.mjs`，確認 `offline.html` 與原始碼一致。
- 公開發布前填妥 18 語系 `tools/directory-names.json`，公開目錄同步一律走 `webapp-kit/tools/directory-queue.mjs` 投遞箱避免搶鎖。

## 本專案特有規格與例外

- **版本標記**：首發採 `v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne` 純文字不可點擊）。
- **核心設計**：四色霧面塑膠色帶（黑／紅／軍綠／藏青）、Canvas 2D 浮雕白字光影與微手作壓紋、42 格單手輪轉選字轉盤（Web Audio 合成棘輪／壓印／剪斷音效，嚴禁無聲音訊防休眠）、直接鍵盤輸入（完整 IME 組字保護）、透明 PNG 匯出、真實毫米比例 A4 標籤紙列印與 300 DPI PNG 下載。
- **R053 分享歸類**：屬創意生成／帶參數工具，分享按鈕置於主畫面匯出列，採 `#text=...&color=...&w=...` 網址片段傳遞，零上傳。
- **R042 離線處理**：線上與主畫面頁腳保留 `https://peterkuo.github.io/webApps/` 外連；`offline.html` 與 `history/*.html` 透過 `tools/offline.mjs` 的 `<!-- web:online-only -->` 置換為純文字網址，維持離線單檔零外部 `href`/`src`。
