// 後台總覽測試（本機示範模式）：node tests/form/overview.test.js（需要 playwright 與 Chrome）
// 檢查：總覽沒有大標和卡片、有狀況才出現「需要注意的成員」和提醒視窗、全部成員清單與群組名單
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "..");
const page = () => fs.readFileSync(path.join(root, "form/index.html"), "utf8").replace(/apiKey: "[^"]+"/, 'apiKey: "YOUR_KEY"');
const srv = http.createServer((q, r) => { if (q.url.startsWith("/form/")) { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(page()); } else { r.writeHead(404); r.end(); } });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const pay = (d, twd) => ({ id: "p" + d, kind: "first", paidAt: d + "T10:00", plan: "monthly", amount: twd, currency: "TWD", rate: 1, twd });
const G = [{ id: "g1", name: "Gimnacio de Chino desde 0", prices: {}, createdAt: 1 }, { id: "g2", name: "Gimnasio de Chino VIP", prices: {}, createdAt: 2 }];
const M = (id, g, name, exp, extra = {}) => ({ id, groupId: g, name, nationality: "墨西哥", age: 30, email: "", whatsapp: "", plan: "monthly", activatedAt: "2026-11-01", expiresAt: exp, payments: [], ...extra });
const CALM = [M("m1", "g1", "Ana", "2027-01-20", { payments: [pay("2026-12-03", 300), pay("2026-11-20", 500)] }), M("m2", "g2", "Luis", "2027-02-10")];
const BUSY = [M("m1", "g1", "Ana", "2026-12-15"), M("m2", "g1", "Luis", "2026-12-21"), M("m3", "g2", "Carla", "2026-12-23"), M("m4", "g2", "Old", "2026-11-01", { archived: true, archivedAt: "2026-11-05" }), M("m5", "g1", "Sofía", "2027-01-20")];
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/form/`;
  const exe = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(fs.existsSync);
  const b = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
  const run = async (members, fn) => {
    const pg = await (await b.newContext({ viewport: { width: 1400, height: 1000 } })).newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
    await pg.addInitScript(([g, m]) => localStorage.setItem("subgroup-manager-v1", JSON.stringify({ groups: g, members: m, requests: [], activities: [], events: [], settings: null })), [G, members]);
    await pg.clock.setFixedTime(new Date("2026-12-20T10:00:00")); await pg.goto(url);
    await fn(pg); ok(errs.length === 0, "沒有錯誤 " + errs.join()); await pg.context().close();
  };
  await run(CALM, async pg => {
    ok(!(await pg.locator("#alert").evaluate(d => d.open)), "沒有狀況：不跳提醒視窗");
    ok(await pg.locator("#main h1").count() === 0 && await pg.locator(".tile").count() === 0, "沒有「總覽」大標和卡片");
    ok(await pg.locator("#attn-sec").count() === 0, "沒有狀況：不顯示需要注意的成員");
    const t = await pg.locator(".ovsum").innerText(); ok(t.includes("共 2 位成員") && t.includes("本月收款 NT$ 300") && t.includes("累計收款 NT$ 800"), "摘要列 " + t);
  });
  await run(BUSY, async pg => {
    ok(await pg.locator("#alert").evaluate(d => d.open), "有狀況：跳出提醒視窗");
    const t = await pg.locator("#alert-body").innerText(); ok(t.includes("已過期 1 位") && t.includes("今明到期 1 位") && t.includes("7 天內到期 1 位"), "提醒摘要 " + t.split("\n")[0]);
    ok(await pg.locator(".alert-row").count() === 3 && !t.includes("Old") && !t.includes("Sofía"), "只列 3 位，封存和有效的不列");
    ok((await pg.locator(".alert-row b").allInnerTexts()).join() === "Ana,Luis,Carla", "最急的排最上面");
    await pg.screenshot({ path: "/tmp/alert.png" });
    await pg.click('#alert [data-act="alert-close"]'); ok(!(await pg.locator("#alert").evaluate(d => d.open)), "知道了：關閉");
    await pg.click('[data-act="go-requests"]'); await pg.click('[data-act="go-overview"]'); ok(!(await pg.locator("#alert").evaluate(d => d.open)), "同一次開啟不再跳第二次");
    ok(await pg.locator("#attn-sec .row:not(.hd)").count() === 3, "需要注意的成員：3 位");
    ok(await pg.locator(".mchip").count() === 4 && await pg.locator("#ovlist .row:not(.hd)").count() === 4, "群組名單與全部成員清單（不含封存）");
  });
  await run(BUSY, async pg => {
    await pg.click('#alert [data-act="alert-go"]');
    ok(!(await pg.locator("#alert").evaluate(d => d.open)) && await pg.locator("#attn-sec").isVisible(), "前往處理：關閉視窗並看到清單");
  });
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
