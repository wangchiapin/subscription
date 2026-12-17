// 後台教學活動週表格測試（本機示範模式）：node tests/form/week-table.test.js（需要 playwright 與 Chrome）
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "..");
const srv = http.createServer((q, r) => {
  if (q.url === "/form/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(fs.readFileSync(path.join(root, "form/index.html"), "utf8").replace(/apiKey: "[^"]+"/, 'apiKey: "YOUR_KEY"')); }
  else { r.writeHead(404); r.end(); }
});
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const D = t => `星期一lunes\n${t} 一\n\n──────────\n\n星期二martes\n${t} 二`;
const ev = (id, date) => ({ id, groupId: "g1", title: "主題" + id, date, type: "discussion", desc: D(id), createdAt: 1 });
const dates = { old1: "2026-10-19", old2: "2026-11-02", old3: "2026-11-16", prev: "2026-12-07", cur: "2026-12-14", fut1: "2026-12-21", fut2: "2026-12-28" };
const seed = { groups: [{ id: "g1", name: "Basico", prices: {}, createdAt: 1 }], members: [], requests: [], activities: [], settings: null, events: Object.entries(dates).map(([id, d]) => ev(id, d)) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/form/`;
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1100 }, permissions: ["clipboard-read", "clipboard-write"] });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.clock.setFixedTime(new Date("2026-12-17T10:00:00"));
  await pg.addInitScript(d => { if (!localStorage.getItem("subgroup-manager-v1")) localStorage.setItem("subgroup-manager-v1", d); }, JSON.stringify(seed));
  await pg.goto(url); await pg.click('.tab:has-text("Basico")');
  const get = id => pg.evaluate(id => JSON.parse(localStorage.getItem("subgroup-manager-v1")).events.find(e => e.id === id), id);
  const heads = () => pg.locator("#evbody .wt-hd[data-ev]").evaluateAll(l => l.map(x => x.dataset.ev).join());
  const cell = (id, f) => `#evbody .wt-cell[data-id="${id}"][data-f="${f}"]`;
  const ta = (id, f) => cell(id, f) + " textarea";
  const clip = () => pg.evaluate(() => navigator.clipboard.readText());
  const put = t => pg.evaluate(t => navigator.clipboard.writeText(t), t);
  ok(await heads() === "prev,cur", "群組頁只顯示上週＋本週，最新在右（未來的不顯示）");
  ok((await pg.locator("#evbody .wt-lab").allInnerTexts()).join("|").replace(/\s+/g, "").includes("主題|星期一lunes|星期二martes"), "列名：主題、星期一…");
  ok(await pg.locator("#evbody .wt-lab").count() === 10, "主題＋七天＋備註");
  ok(await pg.inputValue(ta("cur", 0)) === "cur 一", "舊資料自動填進格子");
  await pg.screenshot({ path: "/tmp/home.png" });
  // 直接編輯、自動儲存
  await pg.click(ta("cur", 2)); await pg.keyboard.type("Hola miercoles", { delay: 40 });
  await pg.waitForTimeout(1300);
  ok((await get("cur")).desc.includes("星期三miércoles\nHola miercoles"), "打字停一下就自動存");
  ok(await pg.locator("#evsave").innerText() === "已儲存", "顯示已儲存");
  ok(await pg.locator(ta("cur", 2)).evaluate(t => t === document.activeElement), "存完游標還在原本那格");
  await pg.keyboard.type(" 2"); await pg.waitForTimeout(1300);
  ok(await pg.inputValue(ta("cur", 2)) === "Hola miercoles 2" && (await get("cur")).desc.includes("Hola miercoles 2"), "存完可以接著打");
  await pg.fill(ta("prev", "title"), "新主題"); await pg.click(ta("prev", 1));
  await pg.waitForTimeout(300);
  ok((await get("prev")).title === "新主題" && (await get("prev")).desc === D("prev"), "改主題離開就存，內容不動");
  await pg.fill(ta("cur", 7), "備註文字"); await pg.reload();
  await pg.click('.tab:has-text("Basico")');
  ok(await pg.inputValue(ta("cur", 7)) === "備註文字", "備註打完馬上重新整理也有存");
  // 單日複製
  await pg.click(cell("cur", 1) + ' [data-act="copy-cell"]');
  ok(await clip() === "cur 二", "單日複製只複製那一格");
  // 繁簡鎖編輯
  await pg.fill(ta("cur", 3), "學習說話"); await pg.waitForTimeout(1300);
  await pg.route("**/opencc*", r => r.fulfill({ path: path.join(root, r.request().url().includes("t2cn") ? "class/admin/opencc-t2cn.js" : "form/opencc-cn2t.js") }));
  await pg.click('#evsec [data-z="s"]'); await pg.waitForTimeout(800);
  ok(await pg.inputValue(ta("cur", 3)) === "学习说话", "簡：格子變簡體");
  ok(await pg.locator("#evbody textarea:not([readonly])").count() === 0, "簡亮著時全部鎖住");
  ok((await get("cur")).desc.includes("學習說話"), "原稿沒被改");
  await pg.click('#evsec [data-z="s"]'); await pg.waitForTimeout(300);
  ok(await pg.inputValue(ta("cur", 3)) === "學習說話" && await pg.locator("#evbody textarea[readonly]").count() === 0, "點回原稿可編輯");
  // 貼 AI 整段
  const AI = "星期一lunes\nAI一\n\n---\n\n星期五viernes\nAI五\n\n---\n\n老師備忘\nAI備忘";
  await put(AI); await pg.focus(ta("cur", 5)); await pg.keyboard.press("Control+V");
  await pg.waitForSelector("#confirm[open]");
  ok((await pg.locator("#confirm-body").innerText()).includes("星期一、備註"), "有字的格子會先問");
  await pg.click("#confirm-cancel"); await pg.waitForTimeout(300);
  ok(await pg.inputValue(ta("cur", 0)) === "cur 一" && await pg.inputValue(ta("cur", 4)) === "", "按取消什麼都不動");
  await put(AI); await pg.focus(ta("cur", 5)); await pg.keyboard.press("Control+V");
  await pg.click("#confirm-ok"); await pg.waitForTimeout(500);
  ok(await pg.inputValue(ta("cur", 0)) === "AI一" && await pg.inputValue(ta("cur", 4)) === "AI五" && await pg.inputValue(ta("cur", 7)) === "AI備忘" && await pg.inputValue(ta("cur", 1)) === "cur 二", "按取代：自動分到各天與備註，沒貼到的不動");
  ok((await get("cur")).desc.includes("星期五viernes\nAI五"), "分格後有存");
  // 照片
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
  await pg.setInputFiles(cell("cur", 1) + " input[type=file]", { name: "a.png", mimeType: "image/png", buffer: png });
  await pg.waitForSelector(cell("cur", 1) + " .evphoto img");
  ok((await get("cur")).photos.join() === "1", "格子裡可以加照片");
  await pg.click(cell("cur", 1) + ' [data-act="del-cell-photo"]'); await pg.click("#confirm-ok"); await pg.waitForTimeout(500);
  ok((await get("cur")).photos.length === 0 && await pg.locator(cell("cur", 1) + " .evphoto").count() === 0, "格子裡可以移除照片");
  // 展開
  await pg.click('#evbody [data-act="full-event"][data-id="cur"]');
  const box = await pg.locator("#dlg").boundingBox();
  ok(box.width === 1536 && box.height === 990, `展開視窗跟原本完全展開一樣大 ${box.width}x${box.height}`);
  ok(await pg.locator("#dlg .wt .wt-lab").count() === 10 && (await pg.locator("#dlg .wt").innerText()).includes("AI五"), "展開裡也是表格");
  for (const a of ["edit-event", "copy-event", "del-event"]) ok(await pg.locator(`#dlg [data-act="${a}"]`).isVisible(), "展開有 " + a);
  await pg.screenshot({ path: "/tmp/expand.png" });
  await pg.click('#dlg [data-act="close"]');
  // 全部活動
  await pg.click('[data-act="all-events"]');
  ok(await heads() === "old1,old2,old3,prev,cur,fut1,fut2", "全部活動：左舊右新");
  const edge = () => pg.evaluate(() => { const w = document.querySelector("#evbody .wt-wrap"), h = w.querySelector('.wt-hd[data-ev="cur"]'); return Math.round(h.getBoundingClientRect().right - (w.getBoundingClientRect().left + w.clientLeft + w.clientWidth)); });
  ok(Math.abs(await edge()) <= 3, "點進來時本週貼在最右邊");
  await pg.screenshot({ path: "/tmp/all.png" });
  const sx = () => pg.locator("#evbody .wt-wrap").evaluate(w => w.scrollLeft);
  const x0 = await sx(), hb = await pg.locator('#evbody .wt-hd[data-ev="cur"] b').boundingBox();
  await pg.mouse.move(hb.x + hb.width - 4, hb.y + 5); await pg.mouse.down(); await pg.mouse.move(hb.x - 300, hb.y + 5, { steps: 8 }); await pg.mouse.up();
  ok(await sx() > x0 + 200, "按住日期列可以左右拖曳");
  await pg.fill(ta("fut1", 0), "未來改過"); await pg.waitForTimeout(1300);
  ok((await get("fut1")).desc.includes("未來改過"), "全部活動裡可以編輯並儲存");
  await pg.click('[data-act="del-event"][data-id="fut2"]'); await pg.click("#confirm-ok"); await pg.waitForTimeout(500);
  ok(!(await get("fut2")), "全部活動裡可以刪除");
  await pg.click('[data-act="edit-event"][data-id="old1"]');
  ok(await pg.locator("#eform").isVisible(), "全部活動裡可以開編輯視窗");
  await pg.click('#dlg .bigfoot [data-act="close"]');
  await pg.click('#main .allhead [data-act="go-group"]');
  ok(await heads() === "prev,cur", "回群組還是上週＋本週");
  await pg.click('[data-act="all-events"]');
  ok(Math.abs(await edge()) <= 3, "再點一次全部活動，一樣回到本週在最右");
  await pg.click('.tab:has-text("Basico")');
  // 提示詞帶入
  await pg.click('[data-act="weekly-prompt"]');
  const out = await pg.inputValue("#wform [name=out]");
  ok(out.includes("主題cur") && !out.includes("主題fut1"), "提示詞帶入本週，不是先建的未來週");
  await pg.click('#dlg [data-act="close"]');
  // 跳到今天星期幾
  await pg.setViewportSize({ width: 1920, height: 560 });
  await pg.evaluate(() => { const d = JSON.parse(localStorage.getItem("subgroup-manager-v1")); d.events.find(e => e.id === "cur").desc = ["lunes","martes","miércoles","jueves","viernes","sábado","domingo"].map((x, i) => `星期${"一二三四五六日"[i]}${x}\n` + Array(12).fill("linea").join("\n")).join("\n\n"); localStorage.setItem("subgroup-manager-v1", JSON.stringify(d)); });
  await pg.reload();
  const gap = () => pg.locator("#evbody .wt-wrap").evaluate(w => Math.round(w.querySelector(".wt-lab.today").getBoundingClientRect().top - w.querySelector(".wt-hd").getBoundingClientRect().bottom));
  await pg.click('.tab:has-text("Basico")');
  ok((await pg.locator("#evbody .wt-lab.today").innerText()).startsWith("星期四"), "今天（星期四）那一列有標示");
  ok(Math.abs(await gap()) <= 2, "進群組就捲到星期四");
  await pg.locator("#evbody .wt-wrap").evaluate(w => w.scrollTop = 0);
  await pg.fill(ta("cur", 0), "改一下"); await pg.waitForTimeout(1300);
  ok(await pg.locator("#evbody .wt-wrap").evaluate(w => w.scrollTop) < 100, "自己捲走、打字存檔後不會被拉回去");
  await pg.evaluate(() => document.activeElement.blur());
  await pg.click('[data-act="all-events"]');
  ok(Math.abs(await gap()) <= 2 && Math.abs(await edge()) <= 3, "全部活動：左右停在本週、上下停在今天");
  await pg.click('.tab:has-text("Basico")');
  await pg.setViewportSize({ width: 1920, height: 1100 });
  // 這一週還沒有活動
  await pg.click('#evbody [data-act="full-event"][data-id="cur"]'); await pg.click('#dlg [data-act="del-event"]'); await pg.click("#confirm-ok"); await pg.waitForTimeout(600);
  ok((await pg.locator("#evbody .wt-none").innerText()).includes("這一週還沒有活動"), "沒活動的週顯示空欄＋新增鈕");
  await pg.setViewportSize({ width: 390, height: 900 });
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= 392), "手機版沒有撐破頁面");
  ok(!errs.length, "沒有程式錯誤 " + errs.join(" | "));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
