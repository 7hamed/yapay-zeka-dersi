import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ hasTouch: true });
  p.setDefaultTimeout(5000);
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:8765");
  const click = (text) => p.getByText(text, { exact: true }).first().click();
  assert.equal(await p.locator(".intro section button").count(), 0);
  const notices = p.locator("header small, main > form + p");
  assert.equal(await p.locator("#path").inputValue(), "");
  assert.match(await p.locator("h1").innerText(), /\?$/);
  await p.fill("#path", resolve("test_data", "demo_kullanici"));
  await click("Taramayı başlat");
  await click("Program");
  await click("kurulum.exe");
  assert.equal(await p.locator(".lock-hint, [role=tooltip]").count(), 0);
  await click("Loglar");
  const slider = p.locator("#importance");
  await slider.press("End");
  const file = p.locator(".row").filter({ hasText: /uygulama_\d+\.log/ }).first();
  assert.equal(await file.locator(".score").innerText(), "9");
  const name = await file.locator("span").innerText();
  await file.locator("span").click();
  await slider.fill("3");
  await click("Üst klasörden devral");
  assert.equal(await p.locator(".active .score").innerText(), "9");
  await slider.fill("1");
  const zeroNote = p.locator("#zero-note");
  assert.equal(await zeroNote.count(), 0);
  assert.equal(await p.getByText("Elle belirlendi").count(), 0);
  await slider.press("ArrowLeft");
  assert.equal(await slider.inputValue(), "1");
  await zeroNote.waitFor();
  await zeroNote.waitFor({ state: "detached", timeout: 6500 });
  await slider.press("Home");
  await zeroNote.waitFor();
  await slider.fill("7");
  assert.equal(await zeroNote.count(), 0);
  await click("İşlemleri seç");
  await p.selectOption("#objective", "net");
  assert(
    await p
      .locator("label.option")
      .filter({ hasText: "Taşı" })
      .locator("input")
      .isDisabled(),
  );
  await p.selectOption("#objective", "source");
  await p.selectOption("#objective", "balanced");
  await click("Taşı");
  await p.getByLabel("Hedef türü").selectOption("real");
  await p.fill("#dest", process.cwd());
  await click("Diski kontrol et");
  assert.match(await p.getByRole("alert").innerText(), /Aynı diskte/);
  await p.getByLabel("Hedef türü").selectOption("sim");
  await p.fill("#dest", "C:/test/other");
  const response = p.waitForResponse((r) => r.url().endsWith("/plan"));
  await click("Planları oluştur");
  const result = await (await response).json();
  assert.notEqual(result.best, null);
  assert.equal(result.target.available, 95 * 1073741824);
  for (const plan of result.plans) {
    assert.equal(plan.net, plan.gain - plan.moved);
    assert(
      Math.abs(plan.base + plan.pressure + plan.storage - plan.cost) < 1e-8,
    );
    assert.equal(plan.rows.find((r) => r.path.endsWith(name)).importance, 7);
    assert(
      plan.rows.some((r) => r.path.includes("Loglar") && r.importance === 9),
    );
  }
  await p.locator(".plan").last().click();
  const newScan = p.getByRole("button", { name: "Yeni tarama", exact: true });
  assert.equal(await newScan.count(), 0);
  await p.setViewportSize({ width: 375, height: 810 });
  await click("Onaya geç");
  await newScan.waitFor();
  const cards = p.locator(".approval");
  assert.equal(await notices.count(), 0);
  assert.equal(await cards.count(), result.plans.at(-1).changed);
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 375);
  const paths = p.locator(".approval strong");
  const before = await paths.allTextContents();
  await click("İptal et");
  await p.getByText("İptal edildi", { exact: true }).waitFor();
  assert.deepEqual(await paths.allTextContents(), [
    ...before.slice(1),
    before[0],
  ]);
  await click("Geri");
  await click("Onaya geç");
  await p.getByText("İptal edildi", { exact: true }).waitFor();
  await click("Geri");
  for (let step = 3; step >= 0; step--) {
    assert.equal(await notices.count(), 0);
    assert.equal(await p.evaluate(() => document.body.scrollWidth), 375);
    if (step) await click("Geri");
  }
  console.log("Wizard passed");
  if (process.env.AGE_DEMO) {
    await p.fill("#path", process.env.AGE_DEMO);
    await click("Taramayı başlat");
    const score = (name) =>
      p.locator(".row").filter({ hasText: name }).locator(".score").innerText();
    await click("Uygula");
    assert.equal(await score("old.txt"), "3");
    assert.equal(await score("empty.txt"), "0");
    assert.equal(await score("opened.txt"), "5");
    assert.equal(await score("edited.txt"), "5");
    await click("old.txt");
    await slider.fill("8");
    await p.selectOption("#time-field", "accessed");
    await p.fill("#time-score", "4");
    await click("Güncelle");
    assert.equal(await score("old.txt"), "8");
    assert.equal(await score("edited.txt"), "4");
    await click("Zaman kuralına dön");
    assert.equal(await score("old.txt"), "4");
    await click("Kuralı kaldır");
    assert.equal(await score("old.txt"), "5");
    await p.selectOption("#time-field", "modified");
    await click("Uygula");
    assert.equal(await score("opened.txt"), "4");
    assert.equal(await score("edited.txt"), "5");
    await click("İşlemleri seç");
    await click("Geri");
    assert.equal(await score("opened.txt"), "4");
    await click("İşlemleri seç");
    await p.fill("#amount", "0.000001");
    await click("Taşı");
    await p.fill("#dest", "C:/test");
    const response = p.waitForResponse((r) => r.url().endsWith("/plan"));
    await click("Planları oluştur");
    for (const plan of (await (await response).json()).plans) {
      assert.equal(
        plan.rows.find((r) => r.path.endsWith("opened.txt")).importance,
        4,
      );
      assert.equal(
        plan.rows.find((r) => r.path.endsWith("edited.txt")).importance,
        5,
      );
    }
    await p.locator("nav button").first().click();
    console.log("Age checks passed");
  }
  if (process.env.DOWNLOAD_DEMO) {
    await p.fill("#path", process.env.DOWNLOAD_DEMO);
    await click("Taramayı başlat");
    for (const [name, score] of [
      ["empty.txt", "0"],
      ["failed.download", "0"],
      ["active.crdownload", "5"],
      ["finished.txt", "5"],
    ]) {
      await click(name);
      assert.equal(await slider.inputValue(), score);
    }
    await click("failed.download");
    await slider.fill("6");
    await click("Yarım kalan indirme puanına dön");
    assert.equal(await slider.inputValue(), "0");
    await click("İşlemleri seç");
    assert(await p.isChecked("#cleanup-zero"));
    await p.fill("#amount", "0.000001");
    await click("Planları oluştur");
    await p.getByText("Otomatik · 0 puan").first().waitFor();
    assert.equal(await p.getByText("Otomatik · 0 puan").count(), 2);
    await p.locator("nav button").first().click();
    console.log("Download checks passed");
  }
  if (process.env.TEMP_DEMO) {
    await p.fill("#path", process.env.TEMP_DEMO);
    await click("Taramayı başlat");
    await click("old.tmp");
    assert.equal(await slider.inputValue(), "0");
    assert.equal(await p.locator(".s0").count(), 1);
    await slider.fill("8");
    await click("Geçici dosya puanına dön");
    assert.equal(await slider.inputValue(), "0");
    await click("Geri");
    console.log("Temporary checks passed");
  }
  if (process.env.DUPLICATE_DEMO) {
    await p.fill("#path", process.env.DUPLICATE_DEMO);
    await click("Taramayı başlat");
    await p.locator('.item-name [title="Kopya"] svg').click();
    assert.equal(await slider.inputValue(), "0");
    assert.equal(await p.locator(".s0").count(), 1);
    await slider.fill("6");
    await click("Kopya puanına dön");
    assert.equal(await slider.inputValue(), "0");
    await click("other.txt");
    await slider.fill("0");
    assert.equal(await slider.inputValue(), "5");
    console.log("Duplicate checks passed");
  }
} finally {
  await browser.close();
}
