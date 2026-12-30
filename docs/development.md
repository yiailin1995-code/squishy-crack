# 開發說明

一般使用方式請看 [README](../README.md)。這份是給想改程式的人看的。

## 在自己的電腦上執行

需要 [Node.js](https://nodejs.org/)（自動發佈用的是第 24 版）。

```bash
git clone https://github.com/yiailin1995-code/squishy-crack.git
cd squishy-crack
npm install
npm run dev
```

打開 http://localhost:5199 。鏡頭只能在 https 或 localhost 使用。

| 指令 | 作用 |
|---|---|
| `npm run dev` | 開發，存檔後網頁會自動更新 |
| `npm test` | 物理、外殼、手勢、口感的測試 |
| `npm run build` | 打包到 `dist/` |
| `npm run build:artifact` | 打包到 `dist-artifact/`：只有滑鼠和觸控，沒有鏡頭，給不開放鏡頭的地方用 |

## 上線

推到 GitHub 的 `main` 分支後，`.github/workflows/pages.yml` 會自動測試、打包並發佈到 GitHub Pages（倉庫 Settings → Pages 的來源要選 GitHub Actions）。

## 檔案

轉面時，物理永遠在玩具自己的座標裡算，轉向只在 `block.js` 進出時換算。

| 檔案 | 內容 |
|---|---|
| `src/kinds.js` | 每種口感的所有數值：殼多厚多硬、內餡多軟、會不會回彈、顏色、聲音高低。要調口感或加新的一顆，改這裡（盤子上的位置在 `scene.js` 的 `spots`）。形狀在 `shape.js`（方塊 `BLOCK`、蛋 `EGG`、麻糬 `MOCHI`）；麻糬的粉是 `flour`，手指擦過的地方會露出濕潤的皮；鹹鴨蛋專用的是 `layers`（三個顏色）、`yolk`、`ooze`、`blend`、`flat`、`sag` |
| `src/record.js` | 錄影：把舞台裁成直式畫面，`LONGEST` 是最長秒數 |
| `src/breath.js` | 解壓模式的呼吸節奏，`IN`、`OUT` 是秒數 |
| `src/core.js` | 內餡：一整團實心黏土，只記錄每個方向的表面離中心多遠，所以不可能空心、破洞或拉成細條。壓下去的體積會從沒受力的地方和殼縫鼓出來。`CORE` 是手指最多能壓到離中心多近（公分），`RISE` 是黏土每格最多冒出多少，`CLIFF`、`BUMP` 是表面最陡和最凸的上限，用來避免尖刺，`STEEP` 是能撐住的最陡坡度。變圓的程度（`round`）和破殼後膨脹的比例（`puff`）在 `kinds.js` |
| `src/shell.js` | 外殼切片與碎裂。分段破裂：快壓破時先出現細裂紋（`HAIR`），接著指尖下碎開一小塊（`PATCH`），長裂縫再往外跑（`SEAMS` 是長度，`RUN` 是速度），把殼分成幾大片；`LIP` 是殼邊翹起的高度，`SLIT` 是裂縫張開的寬度，`CREEP` 是之後每秒最多再裂幾條（越小越耐捏），`BEAR` 是完整的殼能撐多久；`tough` 越大越不容易碎；`mixed` 是碎殼被揉進黏土的進度 |
| `src/stretch.js` | 把內餡往任意方向（`u`）拉長：中間變細，總體積不變，不會斷。`MOST` 是每邊最多拉長幾公分，`GRIP` 是手捏住的位置離中心多遠（每款可以用 `kinds.js` 的 `grip` 另外指定）；`block.js` 的 `TOUGH` 是拉的時候黏土跟上畫面裡的手的快慢，`STICK` 是跟上真手指的快慢。手指玩的時候用 `createLayers()`：每拉一次就疊上一層，所以能換方向一直拉；總長度有上限，舊的會慢慢讓位（`FADE`），最多記住 `LAYERS` 層。轉面時會自動收回一部分 |
| `src/block.js`（由 `sim.worker.js` 執行） | 內餡加外殼的每一格計算，也處理「殼撐住手指」的阻力（`limit`：手指碰到殼之後要再往裡壓幾公分才破，鏡頭和滑鼠的值在 `main.js`，越大越難破）和黏土拖住手指的阻尼（`kinds.js` 的 `drag`，越小越重） |
| `src/audio.js`、`public/sound/` | 播放從參考影片剪下來的原音：`shell.*` 是裂殼，`clay.wav` 是揉內餡。沒有自己錄音的口感共用一份，只改快慢和高音；鹹鴨蛋有自己的錄音 `egg*`；內餡的悶度是 `kinds.js` 的 `rubCut`（Hz，越小越悶），`clayGain` 是內餡音量 |
| `tools/cut-sound.mjs`、`tools/cut-egg.mjs` | 從影片剪出上面的聲音，用法寫在檔案開頭 |
| `src/grain.js` | 音檔載入失敗時的備用合成聲 |
| `src/controls.js` | 滑鼠用固定握姿 `grip()`；按住往外拖是拉長，往中間拖是收回。鏡頭模式的 `play()` 只用拇指和食指：玩具永遠夾在兩指中間，跟著手走；兩個指尖的距離決定捏多深，兩手捏緊後往左右分開，會把內餡拉長，往中間靠就推回來；沒捏緊時移動不會拉扯。`SEAT` 是手掌的位置，配合 `hand.js` 的 `bend()` 讓每節手指都往同一個方向彎。起手姿勢是 `startPose()`，判定在 `guide()`，`SHUT` 是鏡頭讀到多少公分算「併攏」（下限、起始值，邊玩邊學），`hold` 限制整塊被壓扁的程度；指尖可以一路捏到碰在一起（`SKIN`），但不會互相穿過；`APART` 讓左右手各待在自己那一側 |
| `src/touch.js` | 手機和平板：不畫手，手指按在哪裡就壓在哪裡（最多 `FINGERS` 根）。落在玩具上是從上往下壓，按得越久越深（螢幕量不到力道），`LOW` 是最深壓到哪裡；落在玩具旁邊是從側面夾。兩指張開往任何方向拉長，一指往外拖也可以，每次由合轉開都算新的一拉，不用抬手。兩指捏合會收成一團（`block.js` 的 `gather`、`core.js` 的 `ball()`）。`PAD` 是壓下去的寬度，要比手指寬，不然凹痕會被自己的手指擋住 |
| `src/jiggle.js` | 玩具整顆的反應：被壓時往外攤、往手指那邊斜，放開後抖幾下。數值是 `kinds.js` 的 `quiver`、`hz`、`still` |
| `src/pace.js`、`src/tracker.worker.js` | 手部辨識和 3D 畫面共用顯示卡。開鏡頭時畫面固定每秒 30 格，前一格畫完才畫下一格；辨識持續超過 100 毫秒就依 `LEVELS` 降畫質，恢復後再升回來。辨識上限約每秒 20 次（`main.js` 的 `LEAST`），避免筆電過熱降速 |
| `src/hand.js`、`src/scene.js` | 3D 手、場景、材質。`PAD` 是指腹壓在黏土上的寬度，太窄會切出溝；`INDEX` 是食指保留的長度比例。`SEATS` 是兩種擺法：`hands` 有手、盤子斜放；`touch` 沒有手、玩具平放在盤子上，燈光比較低，凹痕才看得出來 |
| `test/drive.js` | 開發用：在頁面裡用假的手（`drive`）或假的手指（`fingers`）自動捏，並拍照 |

## 聲音

`shell.*`、`clay.wav` 和 `egg*` 分別來自兩支參考影片，兩位作者都已同意用在這個作品裡（由專案擁有者告知，2026-12-07 和 2026-12-25）。

加新的聲音時，把檔案放進 `public/sound/`。如果錄音的作者還沒同意公開，先把名字寫進 `vite.config.js` 的 `PRIVATE`（只在本機播放，不會打包），並把檔案加進 `.gitignore`。
