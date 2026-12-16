// 後台「訂閱動態」按鈕與教學活動繁簡轉換測試（本機示範模式）：node tests/form/zh-activities.test.js（需要 playwright 與 Chrome）
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "..");
const files = { "/form/opencc-cn2t.js": "form/opencc-cn2t.js", "/class/admin/opencc-t2cn.js": "class/admin/opencc-t2cn.js" };
const srv = http.createServer((q, r) => {
  if (q.url === "/form/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(fs.readFileSync(path.join(root, "form/index.html"), "utf8").replace(/apiKey: "[^"]+"/, 'apiKey: "YOUR_KEY"')); }
  else if (files[q.url]) { r.writeHead(200, { "content-type": "text/javascript; charset=utf-8" }); r.end(fs.readFileSync(path.join(root, files[q.url]))); }
  else { r.writeHead(404); r.end(); }
});
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const DESC = "星期一lunes\n现在几点几分? Xiàn zài jǐ diǎn?\n當我們要說時間\n台灣 了解 头发 发现";
const seed = { groups: [{ id: "g1", name: "Basico", prices: {}, createdAt: 1 }, { id: "g2", name: "VIP(繁中)", prices: {}, createdAt: 2 }], members: [], requests: [], settings: null,
  activities: ["g1", "g2"].map(g => ({ id: "a" + g, groupId: g, type: "join", memberName: "Alumno-" + g, detail: "每月方案", at: Date.now() })),
  events: ["g1", "g2"].map(g => ({ id: "e" + g, groupId: g, title: "現在几点", date: "2026-12-14", type: "discussion", desc: DESC, createdAt: 2 })) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/form/`;
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1000 }, permissions: ["clipboard-read", "clipboard-write"] });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.addInitScript(d => { if (!localStorage.getItem("subgroup-manager-v1")) localStorage.setItem("subgroup-manager-v1", d); }, JSON.stringify(seed));
  await pg.clock.setFixedTime(new Date("2026-12-17T10:00:00"));
  await pg.goto(url);
  const clip = () => pg.evaluate(() => navigator.clipboard.readText());
  const card = () => pg.locator("#evbody textarea").evaluateAll(l => l.map(t => t.value).join("\n"));
  const wait = t => pg.waitForFunction(t => [...document.querySelectorAll("#evbody textarea")].map(x => x.value).join("\n").includes(t), t);
  for (const [g, name] of [["g1", "Basico"], ["g2", "VIP(繁中)"]]) {
    await pg.click(`.tab:has-text("${name}")`);
    ok(await pg.locator("#actsec").count() === 0, name + " 右欄已拿掉");
    ok(await pg.locator('[data-act="new-member"] + [data-act="activities"]').count() === 1, name + " 按鈕在新增成員右邊");
    ok(!(await pg.getByText("Alumno-" + g).isVisible()), name + " 沒點之前不顯示動態");
    await pg.click('[data-act="activities"]');
    ok(await pg.locator("#dlg").getByText("Alumno-" + g).isVisible(), name + " 點開看得到動態");
    ok(Math.round((await pg.locator("#dlg").boundingBox()).width) === 580, name + " 視窗跟新增成員一樣寬");
    if (g === "g1") await pg.screenshot({ path: "/tmp/act.png" });
    await pg.click('#dlg [data-act="close"]');
    for (const w of [1920, 1600, 1200, 390]) {
      await pg.setViewportSize({ width: w, height: 1000 });
      const e = await pg.locator("#evsec").boundingBox();
      ok(e.x + e.width <= w + 1 && e.width > (w < 500 ? 300 : 400), `${name} ${w}px 教學活動寬 ${Math.round(e.width)}`);
    }
    await pg.setViewportSize({ width: 1920, height: 1000 });
    ok((await card()).includes("现在几点几分") && (await card()).includes("當我們"), name + " 預設是原稿");
    await pg.click('#evsec [data-z="s"]'); await wait("当我们");
    ok(!(await card()).includes("當我們") && (await card()).includes("Xiàn zài jǐ diǎn?"), name + " 簡：全部簡體，拼音不動");
    await pg.click('#evbody .wt-cell[data-f="0"] [data-act="copy-cell"]');
    ok((await clip()).includes("当我们要说时间"), name + " 簡：複製到簡體");
    if (g === "g1") await pg.screenshot({ path: "/tmp/simp.png" });
    await pg.fill("#evq", "当我们");
    ok(await pg.locator('#evbody .wt-hd[data-ev]').count() === 1, name + " 轉換後可用簡體搜尋");
    await pg.fill("#evq", "");
    await pg.click('#evsec [data-z="t"]'); await wait("現在幾點幾分");
    ok((await card()).includes("台灣 了解 頭髮 發現"), name + " 繁：台、了解、頭髮、發現正確");
    await pg.click('#evbody [data-act="full-event"]');
    ok((await pg.locator("#dlg-body").innerText()).includes("現在幾點幾分"), name + " 完全展開跟著繁體");
    await pg.click('#dlg [data-z="s"]');
    await pg.waitForFunction(() => document.querySelector("#dlg-body").innerText.includes("当我们"));
    ok((await pg.locator("#dlg-title").innerText()) === "现在几点", name + " 視窗裡可切簡體，標題也換");
    if (g === "g1") await pg.screenshot({ path: "/tmp/full.png" });
    await pg.click('#dlg [data-act="edit-event"]');
    ok((await pg.inputValue("#eform [name=day0]")).includes("當我們要說時間") && (await pg.inputValue("#eform [name=title]")) === "現在几点", name + " 編輯看到的是原稿");
    await pg.click('#dlg .bigfoot [data-act="close"]');
    await pg.click('#evsec [data-z="s"]'); await wait("當我們");
    ok((await card()).includes("现在几点几分"), name + " 再點一次回到原稿");
    const saved = await pg.evaluate(g => JSON.parse(localStorage.getItem("subgroup-manager-v1")).events.find(e => e.id === "e" + g).desc, g);
    ok(saved === DESC, name + " 存的內容沒被改");
  }
  ok(!errs.length, "沒有程式錯誤 " + errs.join(" | "));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
