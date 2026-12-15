// 後台教學活動測試（本機示範模式）：node tests/form/events.test.js（需要 playwright 與 Chrome）
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "..");
// 把 Firebase 金鑰換成佔位字串，頁面就會用本機示範模式，不會碰到真的資料
const page = () => fs.readFileSync(path.join(root, "form/index.html"), "utf8").replace(/apiKey: "[^"]+"/, 'apiKey: "YOUR_KEY"');
const srv = http.createServer((q, r) => { if (q.url.startsWith("/form/")) { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(page()); } else { r.writeHead(404); r.end(); } });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const OLD = "🗓️ *Lunes — Gramática de la semana: V起来*\n\n这杯茶喝起来很甜。\n\n*Martes* — escucha\n跟读\n\n【老師備忘】\n週二、週四需要錄音的稿子\n週四聽力題的答案";
const AI = "星期一lunes\n學習\n\n---\n\n星期二martes\n跟讀\n\n---\n\n**星期三miércoles**\n替換\n\n---\n\n星期四jueves\n聽力\n\n---\n\n星期五viernes\n自己說\n\n---\n\n星期六sábado\n任務\n\n---\n\n星期日domingo\nHoy descansamos.\n\n---\n\n老师备忘\n週二、週四的錄音稿";
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/form/`;
  const exe = "/usr/bin/google-chrome";
  const b = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ["--no-sandbox"] });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"] });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.addInitScript(old => { if (!localStorage.getItem("subgroup-manager-v1")) localStorage.setItem("subgroup-manager-v1", JSON.stringify({ groups: [{ id: "g1", name: "Gimnasio Básico", prices: {}, createdAt: 1 }], members: [], requests: [], activities: [], settings: null,
    events: [{ id: "e1", groupId: "g1", title: "這杯茶喝起來很甜", date: "2026-11-30", type: "discussion", desc: old, createdAt: 2 }, { id: "e2", groupId: "g1", title: "示範", date: "2026-11-25", type: "other", desc: "只是示範", createdAt: 1 }] })); }, OLD);
  await pg.goto(url); await pg.click('.tab:has-text("Gimnasio Básico")');
  const desc = id => pg.evaluate(id => JSON.parse(localStorage.getItem("subgroup-manager-v1")).events.find(e => e.id === id)?.desc, id);
  const val = n => pg.inputValue(`#eform [name=${n}]`);
  const clip = () => pg.evaluate(() => navigator.clipboard.readText());
  await pg.click('[data-act="full-event"][data-id="e1"]');
  ok(await pg.locator("#dlg .day").count() === 8, "完全展開有 7 天加備忘");
  const box = await pg.locator("#dlg").boundingBox();
  ok(box.width >= 1530 && box.height >= 890, `視窗夠大 ${box.width}x${box.height}`);
  ok((await pg.locator("#dlg .day").nth(1).innerText()).includes("跟读"), "舊內容分到星期二");
  ok((await pg.locator("#dlg .day").nth(7).innerText()).includes("週四聽力題的答案"), "備忘內的週二週四不會被拆走");
  const f1 = await pg.locator("#dlg .bigfoot").boundingBox();
  await pg.locator("#dlg .bigscroll").evaluate(e => e.scrollTop = 9999);
  const f2 = await pg.locator("#dlg .bigfoot").boundingBox();
  ok(f1.y === f2.y && f1.y + f1.height <= box.y + box.height + 1, "按鈕固定在視窗下方");
  await pg.screenshot({ path: "/tmp/view.png" });
  await pg.click('#dlg [data-act="copy-event"]');
  ok((await clip()) === "這杯茶喝起來很甜\n\n" + OLD, "複製整篇（含備忘）");
  ok(await pg.locator("#dlg #toast.show").isVisible(), "視窗裡看得到已複製提示");
  await pg.click('#dlg [data-act="edit-event"]');
  ok(await pg.locator("#eform textarea").count() === 8, "編輯有 8 格");
  ok((await val("day0")).includes("V起来") && (await val("day1")).includes("escucha"), "標題行後面的文字保留");
  await pg.screenshot({ path: "/tmp/edit.png" });
  await pg.click('#eform .bigfoot .primary'); await pg.waitForSelector("#dlg", { state: "hidden" });
  const d1 = await desc("e1");
  ok(d1.startsWith("星期一lunes\n") && d1.includes("──────────\n\n星期日domingo") && d1.includes("老師備忘／其他\n週二"), "存檔格式");
  await pg.click('[data-act="full-event"][data-id="e1"]'); await pg.click('#dlg [data-act="edit-event"]');
  await pg.click('#eform .bigfoot .primary'); await pg.waitForSelector("#dlg", { state: "hidden" });
  ok(await desc("e1") === d1, "再存一次內容不變");
  await pg.click('[data-act="full-event"][data-id="e2"]'); await pg.click('#dlg [data-act="edit-event"]');
  ok(await val("other") === "只是示範", "不分天的活動放在其他格");
  await pg.click('#eform .bigfoot .primary'); await pg.waitForSelector("#dlg", { state: "hidden" });
  ok(await desc("e2") === "只是示範", "不分天的活動照原樣存");
  await pg.click('[data-act="new-event"]'); await pg.fill('#eform [name=title]', "新的一週");
  await pg.evaluate(t => navigator.clipboard.writeText(t), AI); await pg.focus('#eform [name=day0]'); await pg.keyboard.press("Control+V");
  ok(await val("day0") === "學習" && await val("day2") === "替換" && await val("day6") === "Hoy descansamos." && await val("other") === "週二、週四的錄音稿", "貼上整段自動分格");
  await pg.fill('#eform [name=day5]', ""); await pg.focus('#eform [name=day5]'); await pg.evaluate(() => navigator.clipboard.writeText("週末愉快")); await pg.keyboard.press("Control+V");
  ok(await val("day5") === "週末愉快", "一般貼上不受影響");
  await pg.click('#eform .bigfoot .primary'); await pg.waitForSelector("#dlg", { state: "hidden" });
  ok(await pg.locator(".gscroll [data-ev]").count() === 3, "新增活動成功");
  await pg.click('[data-act="full-event"][data-id="e2"]'); await pg.click('#dlg [data-act="del-event"]'); await pg.click("#confirm-ok"); await pg.waitForSelector("#dlg", { state: "hidden" });
  ok(await desc("e2") === undefined, "刪除後視窗關閉");
  await pg.click('[data-act="weekly-prompt"]');
  const pr = await pg.inputValue('#wform [name=out]');
  ok(pr.includes("星期一lunes、星期二martes") && pr.includes("星期日domingo") && pr.includes("---") && pr.includes("週日：休息"), "提示詞已更新");
  ok(!(await pg.locator("#dlg").evaluate(d => d.classList.contains("big"))), "其他視窗大小不變");
  await pg.click('#dlg .foot [data-act="close"]');
  ok(await pg.locator("h1 #gstatus").count() === 1 && await pg.locator('[data-act="set-status"], .gstat').count() === 0, "報名狀態改成名稱旁的下拉選單");
  ok(!(await pg.locator("#main").innerText()).includes("報名頁看得到"), "說明文字已拿掉");
  ok(await pg.locator(".chip").first().evaluate(e => getComputedStyle(e).borderRadius) === "8px", "篩選按鈕是方框圓角");
  for (const [v, cls, pub] of [["open", "", true], ["almost", "almost", true], ["full", "full", false], ["closed", "closed", false]]) {
    await pg.selectOption("#gstatus", v);
    const g = await pg.evaluate(() => JSON.parse(localStorage.getItem("subgroup-manager-v1")).groups[0]);
    ok(g.status === v && g.public === pub && (await pg.getAttribute("#gstatus", "class")).trim() === `pubsel ${cls}`.trim() && await pg.inputValue("#gstatus") === v, "狀態可切換並儲存 " + v);
  }
  await pg.selectOption("#gstatus", "open"); await pg.screenshot({ path: "/tmp/group.png" });
  for (const [w, h] of [[1920, 600], [390, 600]]) {
    await pg.setViewportSize({ width: w, height: h });
    for (const act of ["go-events", "go-group"]) {
      await pg.click('.tab:has-text("總覽")'); await pg.evaluate(() => window.scrollTo(0, 9999));
      await pg.click(`#main [data-act="${act}"]`);
      ok(await pg.evaluate(() => window.scrollY) === 0, `${w} 寬 ${act} 停在最上面`);
    }
  }
  await pg.setViewportSize({ width: 390, height: 800 });
  await pg.click('[data-act="full-event"][data-id="e1"]');
  const m = await pg.locator("#dlg").boundingBox(); ok(m.width === 390 && m.height === 800, "手機全螢幕");
  await pg.screenshot({ path: "/tmp/phone.png" });
  await pg.click('#dlg [data-act="close"]'); await pg.screenshot({ path: "/tmp/phone-group.png" });
  // 活動照片：加、存、看、移除、刪除活動時一起刪
  const photos = () => pg.evaluate(() => Object.values(JSON.parse(localStorage.getItem("subgroup-manager-v1")).photos || {}));
  const png = Buffer.from((await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 3000; c.height = 2000; const x = c.getContext("2d"), d = x.createImageData(3000, 2000); for (let i = 0; i < d.data.length; i++) d.data[i] = Math.random() * 256; x.putImageData(d, 0, 0); return c.toDataURL(); })).split(",")[1], "base64");
  await pg.setViewportSize({ width: 1920, height: 1000 }); await pg.click('.tab:has-text("Gimnasio Básico")');
  const save = async () => { await pg.click('#eform .bigfoot .primary'); await pg.waitForSelector("#dlg", { state: "hidden" }); };
  const openE1 = () => pg.click('[data-act="full-event"][data-id="e1"]');
  const edit = async () => { await openE1(); await pg.click('#dlg [data-act="edit-event"]'); };
  const keys = () => pg.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("subgroup-manager-v1")).photos || {}).sort().join());
  const slot = i => `#eform .day[data-slot="${i}"]`;
  const add = async (i, buffer) => { await pg.setInputFiles(`${slot(i)} input[type=file]`, { name: "a.png", mimeType: "image/png", buffer }); await pg.waitForSelector(`${slot(i)} .evphoto img`); };
  await edit(); ok(await pg.locator("#eform input[type=file]").count() === 8, "每一格都能加照片");
  await add(0, png); await add(2, png); await save();
  const ph = await photos(); ok(await keys() === "e1_0,e1_2" && ph.every(x => x.startsWith("data:image/jpeg") && x.length <= 900000), "兩天各存一張");
  const card = '.gscroll [data-ev="e1"]';
  if (await pg.locator(`${card} .evbody`).isHidden()) await pg.click(`${card} button[data-act="toggle-event"]`);
  await pg.waitForSelector(`${card} .evphoto img >> nth=1`);
  ok(await pg.locator(`${card} .evphoto img`).count() === 2 && await pg.locator(`${card} .evphoto img`).first().isVisible(), "清單展開就看得到照片");
  await pg.screenshot({ path: "/tmp/card.png" });
  await openE1(); await pg.waitForSelector('#dlg .evphoto[data-slot="0"] img'); await pg.waitForSelector('#dlg .evphoto[data-slot="2"] img');
  ok(await pg.locator("#dlg .evphoto").count() === 2, "照片顯示在各自那一天");
  await pg.screenshot({ path: "/tmp/photo-view.png" });
  await pg.click('#dlg [data-act="edit-event"]'); await pg.waitForSelector(`${slot(2)} .evphoto img`); await pg.screenshot({ path: "/tmp/photo-edit.png" }); await save();
  ok(await keys() === "e1_0,e1_2", "沒改照片就保留原本的");
  await edit(); await pg.click(`${slot(0)} .evpick button`); await save();
  ok(await keys() === "e1_2", "移除一天不影響別天");
  await edit();
  await pg.evaluate(async () => { const c = document.createElement("canvas"); c.width = c.height = 40; const blob = await new Promise(r => c.toBlob(r, "image/png")); await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); });
  await pg.focus('#eform [name=day4]'); await pg.keyboard.press("Control+V"); await pg.waitForSelector(`${slot(4)} .evphoto img`); await save();
  ok(await keys() === "e1_2,e1_4", "貼上截圖放到那一天");
  // 之前「一個活動一張」存的照片
  await pg.evaluate(() => { const d = JSON.parse(localStorage.getItem("subgroup-manager-v1")), e = d.events.find(x => x.id === "e1"); delete e.photos; e.hasPhoto = true; d.photos = { e1: d.photos.e1_2 }; localStorage.setItem("subgroup-manager-v1", JSON.stringify(d)); });
  await pg.reload(); await pg.click('.tab:has-text("Gimnasio Básico")');
  await openE1(); await pg.waitForSelector('#dlg .evphoto[data-slot="7"] img'); ok(true, "舊照片顯示在老師備忘／其他");
  await pg.click('#dlg [data-act="edit-event"]'); await add(1, png); await save();
  ok(await keys() === "e1,e1_1", "舊照片保留，可再加別天");
  await openE1(); await pg.click('#dlg [data-act="del-event"]'); await pg.click("#confirm-ok"); await pg.waitForSelector("#dlg", { state: "hidden" });
  ok(await keys() === "" && await desc("e1") === undefined, "刪除活動時照片一起刪");
  ok(!errs.length, "沒有程式錯誤 " + errs.join(" | "));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
