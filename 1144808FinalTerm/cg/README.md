# 1144808FinalTerm — 貓皇降臨：地球貓奴保衛戰（九路圍棋 Web 版）

用 HTML / CSS / JavaScript（Three.js）製作的 3D 九路圍棋。玩家執黑先下，對手是巨大貓皇。

## 如何遊玩
- 線上：把整個資料夾放進 GitHub 儲存庫，Settings → Pages → Deploy from a branch → `main` / `/ (root)`，開啟
  `https://帳號.github.io/儲存庫名稱/1144808FinalTerm.html`。
- 本機：需要用網頁伺服器開啟（直接雙擊檔案無法啟用 KataGo，會自動改用備援 AI）。例如在資料夾執行 `python -m http.server`，再開 `http://localhost:8000/1144808FinalTerm.html`。
- **第一次用 GitHub Pages 開啟，頁面會自動重新整理一次**，這是為了啟用 KataGo 需要的瀏覽器功能。

## 資料夾結構
```
1144808FinalTerm.html          遊戲主頁面（放在儲存庫最外層）
sw.js                          服務工作程式（必須和 HTML 放同一層，才能啟用 KataGo 需要的瀏覽器功能）
1144808FinalTerm/              其餘檔案都放在這裡
    README.md                  本說明
    three.min.js               Three.js r128（MIT）
    katago/                    KataGo 引擎（WebAssembly）、小模型、背景工作程式、授權聲明
    cg/                        好感度 CG 圖片（需自行放入，見 cg/README.txt）
```

## 規則
- 九路棋盤，玩家執黑先下。提子、禁止自殺、不可重現先前盤面（打劫）、可虛手、雙方連續虛手後終局。
- 計分採台灣常見的**比目法**：圍住的空點 ＋ 提掉的子（含死子），白棋加貼目。終局先確認死子再計分。
- **貼目 6.5 目**：這是參考台灣十九路比賽常見的數字，**九路沒有查到統一標準**，因此是本作品的設定值。

## AI 說明
- **幼貓試玩**：自寫的簡易 AI，另有「提示」按鈕。
- **挑戰貓皇**：瀏覽器支援時使用 KataGo（神經網路）。引擎內部用面積算法與貼目 7 目對弈（約等同於上述比目法 6.5 目），**最終勝負仍由遊戲自己的比目法計算**。
- 瀏覽器不支援、載入失敗或引擎出錯時，會自動改用自寫的備援 AI（畫面上方會顯示 AI：KataGo／備援）。
- AI 棋力無法保證「不敗」，我只在開發環境測過：KataGo 小模型遠勝備援 AI。

## 來源與授權
- **KataGo**（David J Wu "lightvector"），MIT 授權：https://github.com/lightvector/KataGo
- **Web KaTrain**（Web KatRain Contributors），MIT 授權：https://github.com/Sir-Teo/web-katrain 。本作品使用其預先編譯的 `katago.mjs`、`katago.wasm`，並參考其啟動方式。授權全文見 `katago/LICENSE-web-katrain.txt`，第三方元件聲明見 `katago/NOTICE.txt`。
- **模型 `katago-small.bin.gz`**：該專案內建的小型測試網路（g170-b6c96）。**我尚未能確認此網路檔的授權條款**，請在繳交前自行核對 KataGo 官方網站對網路檔的授權聲明，必要時換成授權明確的模型。
- **Three.js** r128，MIT 授權。
- 背景音樂與音效由 Web Audio API 在程式中合成，無外部素材。
