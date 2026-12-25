# emboss-label 素材與授權

起始架構、通用工具、更新／離線／歷史版本機制與基礎多語系字串來自本機 `webapp-kit`（MIT License，保留原 TaiOne 署名）。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| 程式與介面（`index.html`, `style.css`, `app.js`, `emboss-render.js`, `sound.js`, `locales.js`） | TaiOne · MIT License | 原創撰寫，可依 MIT 再散布 | `LICENSE`、`offline.html`（2026-12-25） |
| 應用程式圖示（`icons/app-180.png`, `192.png`, `512.png`） | TaiOne · MIT License | 由 `tools/icons.mjs` 程式原創生成 | `LICENSE`（2026-12-25） |
| 機械音效（棘輪、重壓、剪斷、進紙） | TaiOne · MIT License | Web Audio API 即時合成，無任何外部音檔 | `sound.js`（2026-12-25） |
| SVG 線條圖示（清除、下載、列印、分享、空白、退格、剪刀） | TaiOne · MIT License | 內嵌簡潔幾何線條 SVG | `index.html`（2026-12-25） |
| 字型 | 使用者裝置系統字型 | 零外部 CDN、零嵌入第三方字型檔 | `style.css` / `emboss-render.js`（2026-12-25） |

TaiOne 僅作個人筆名，商標沿用既有查核紀錄，不重複查核。產品名稱採通用描述「Emboss Label / 輪轉凸字標籤機」，未使用任何他牌商標（如 Dymo）作為產品名稱或標誌。

## 歷史版本

`v001` 為首發版本，`history/index.json` 為 `[]`。後續每次發布由 `tools/publish.mjs` 封存乾淨單檔並維持版本偏好隔離與無統計連線。

## 瀏覽統計（2026-12-25）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線頁面瀏覽（固定路徑 `/emboss-label/` 與標題 `emboss-label`），排除網址參數、`#` 片段、標籤內容、本機測試與離線單檔。見[隱私說明](https://www.goatcounter.com/help/privacy)和[使用條款](https://www.goatcounter.com/help/terms)。
