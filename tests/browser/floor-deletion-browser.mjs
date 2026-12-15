import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const executablePath = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(path => path && existsSync(path));
const browser = await puppeteer.launch({ executablePath, headless: true });
const url = (process.env.UC13_URL || 'http://127.0.0.1:5178') + '/tests/fixtures/floor-deletion-preview.html';
const errors = [];
async function layout(page) {
  const fits = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog[open], .floor-actions, .prop-dialog-body')]
    .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.scrollWidth, el.clientWidth]));
  assert.deepEqual(fits, [], 'Horizontal overflow at ' + page.viewport().width + JSON.stringify(fits));
}
const save = 'dialog[open] button[type=submit]';
async function remove(page, level) {
  await page.bringToFront();
  await page.click('[aria-label="Thao tác khác cho Tầng ' + level + '"]');
  await page.click('.floor-more-panel button');
  await page.waitForSelector('#floor-delete-title');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Hủy');
  await layout(page);
  await page.click('dialog .prop-btn--danger');
  await page.waitForSelector('#floor-delete-title', { hidden: true });
}
try {
  const [a,b] = await Promise.all([browser.newPage(), browser.newPage()]);
  for (const page of [a,b]) {
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultNavigationTimeout(45000);
    page.setDefaultTimeout(12000);
  }
  for (const width of [390,768,1366,1440]) {
    for (const page of [a,b]) {
      await page.setViewport({ width, height: 850 });
      await page.goto(url, {waitUntil:'domcontentloaded'});
      if (page === a) {
        await page.evaluate(() => { localStorage.removeItem('uc13-floors'); sessionStorage.clear(); });
        await page.reload();
      }
      await page.waitForSelector('.floor-more');
      await layout(page);
    }
    await a.bringToFront();
    const addRoom = '.floor-section:last-child .floor-actions .prop-btn--primary';
    await a.click(addRoom);
    await a.waitForSelector('#room-floor:enabled');
    assert.equal(await a.evaluate(() => document.activeElement.id), 'room-code');
    await a.type('#room-code', 'DRAFT');
    await a.keyboard.press('Tab');
    assert.equal(await a.evaluate(() => document.activeElement.id), 'room-name');
    await a.keyboard.down('Shift');
    await a.keyboard.press('Tab');
    await a.keyboard.up('Shift');
    assert.equal(await a.evaluate(() => document.activeElement.id), 'room-code');
    const addFloor = 'dialog[open] .prop-link-action:not(.prop-link-action--muted)';
    await a.waitForSelector(addFloor + ':enabled');
    await a.focus(addFloor);
    await a.keyboard.press('Enter');
    await a.waitForSelector('#floor-name');
    assert.equal(await a.evaluate(() => document.activeElement.id), 'floor-name');
    await a.keyboard.type('Draft');
    await a.keyboard.press('Escape');
    await a.waitForSelector('#floor-name', {hidden:true});
    assert.equal(await a.$eval('#room-code', el => el.value), 'DRAFT');
    assert.ok(await a.$eval(addFloor, el => document.activeElement === el));
    await a.keyboard.press('Escape');
    await a.waitForSelector('dialog[open]', {hidden:true});
    assert.ok(await a.$eval(addRoom, el => document.activeElement === el));
    assert.equal(await a.evaluate(() => sessionStorage.getItem('uc13-saves')), null);
    assert.equal(await a.evaluate(() => sessionStorage.getItem('uc13-floor-request')), null);
    await a.evaluate(() => [...document.querySelectorAll('button')].find(el => el.textContent.trim() === '+ Thêm tầng').click());
    await a.waitForSelector('#floor-level');
    await a.focus('#floor-name');
    await a.keyboard.sendCharacter('Đ'.repeat(101));
    assert.equal(await a.$eval(save, el => el.disabled), true);
    assert.match(await a.$eval('#floor-name-hint', el => el.textContent), /100 ký tự.*bớt 1 ký tự/);
    await layout(a);
    await a.$eval('#floor-name', el => el.select());
    await a.type('#floor-name', 'Tầng 2.5');
    const replaceLevel = async (raw) => {
      await a.focus('#floor-level');
      await a.keyboard.down('Control');
      await a.keyboard.press('a');
      await a.keyboard.up('Control');
      await a.keyboard.sendCharacter(raw);
    };
    await replaceLevel('36');
    await a.setOfflineMode(true);
    await a.waitForFunction(() => document.querySelector('dialog')?.innerText.includes('Bạn đang mất kết nối Internet'));
    assert.equal(await a.$eval(save, el => el.disabled), true);
    assert.equal(await a.$eval('#floor-level', el => el.value), '36');
    await layout(a);
    await a.setOfflineMode(false);
    await a.waitForFunction(() => document.querySelector('dialog')?.innerText.includes('Đã kết nối Internet'));
    assert.equal(await a.evaluate(() => sessionStorage.getItem('uc13-floor-request')), null);
    await replaceLevel('2.5');
    assert.equal(await a.$eval('#floor-level-error', el => el.textContent), 'Cấp tầng phải là số nguyên.');
    assert.equal(await a.$eval(save, el => el.disabled), true);
    await a.keyboard.press('Enter');
    assert.equal(await a.evaluate(() => sessionStorage.getItem('uc13-floor-request')), null);
    await layout(a);
    await replaceLevel('01');
    await a.keyboard.press('Enter');
    await a.waitForFunction(() => document.querySelector('#floor-level-error')?.textContent.includes('đã tồn tại'));
    assert.equal(await a.$$eval('dialog [role=alert]', els => els.length), 1);
    assert.equal(await a.$eval('#floor-name', el => el.value), 'Tầng 2.5');
    await replaceLevel('-1');
    assert.equal(await a.$('#floor-level-error'), null);
    assert.equal(await a.$eval(save, el => el.disabled), false);
    await a.keyboard.press('Escape');
    await a.waitForSelector('#floor-level', {hidden:true});
    await a.click('.floor-section:last-child .floor-actions .prop-btn--primary');
    await a.waitForSelector('#room-floor');
    assert.equal(await a.$eval('#room-floor', el => el.value), 'f4');
    for (const [id, value] of Object.entries({code:'P401',name:'Phòng 401',area:'22',rent:'4000000',deposit:'4000000'})) {
      await a.click('#room-' + id, {clickCount:3});
      await a.keyboard.down('Control');
      await a.keyboard.press('a');
      await a.keyboard.up('Control');
      await a.keyboard.press('Backspace');
      await a.type('#room-' + id, value);
    }
    for (const [value, expected] of [['999999999','99.999.999,99 m²'],['0','phải lớn hơn 0'],['-15','không được là số âm'],['hai mươi','phải là số hợp lệ'],['@#$%','phải là số hợp lệ']]) {
      await a.$eval('#room-area', element => element.select());
      await a.keyboard.type(value);
      await a.click(save);
      await a.waitForSelector('#room-area-error');
      assert.ok((await a.$eval('#room-area-error', el => el.textContent)).includes(expected), value);
      assert.equal(await a.evaluate(() => document.activeElement.id), 'room-area');
      assert.equal(await a.evaluate(() => sessionStorage.getItem('uc13-saves')), null);
      await layout(a);
    }
    await a.$eval('#room-area', element => element.select());
    await a.keyboard.type('22');
    await a.waitForSelector('#room-area-error', {hidden:true});
    await b.bringToFront();
    await b.click('.floor-section:last-child .floor-actions .prop-btn--outline');
    await b.waitForSelector('#floor-name');
    await b.focus('#floor-name');
    await b.keyboard.press('End');
    await b.type('#floor-name', ' mới');
    await b.waitForSelector(save + ':enabled');
    await b.click(save);
    await b.waitForSelector('#floor-name', { hidden: true });
    await a.bringToFront();
    await a.waitForFunction(() => document.querySelector('#room-floor option:checked')?.textContent.includes('Tầng 4 mới'));
    assert.equal(await a.$eval('#room-code', el => el.value), 'P401');
    if (width === 768) await a.evaluate(() => sessionStorage.setItem('uc13-offline','1'));
    await remove(b,'4 mới');
    if (width === 390) await remove(b,1);
    await a.bringToFront();
    if (width === 768) {
      await a.waitForFunction(() => document.body.innerText.includes('Không tải được danh sách tầng'));
      await a.evaluate(() => sessionStorage.removeItem('uc13-offline'));
      await a.click('#room-floor-error + button');
    }
    await a.waitForFunction(() => document.querySelector('#room-floor-error')?.textContent.includes('Tầng được chọn không hợp lệ')
      && !document.querySelector('#room-floor-error').textContent.includes('Đang tải'));
    assert.equal(await a.$eval(save, el => el.disabled), true);
    assert.equal(await a.evaluate(() => sessionStorage.getItem('uc13-saves')), null);
    await layout(a);
    if (width === 390) {
      await a.click('.prop-link-action');
      await a.waitForSelector('#floor-name');
      await a.type('#floor-name','Tầng 4');
      await a.click('#floor-level', {clickCount:3});
      await a.keyboard.down('Control');
      await a.keyboard.press('a');
      await a.keyboard.up('Control');
      await a.keyboard.press('Backspace');
      await a.type('#floor-level','4');
      await a.setOfflineMode(true);
      await a.waitForSelector('dialog:has(#floor-name) .prop-banner--warn');
      assert.equal(await a.$eval('#room-code', el => el.value), 'P401');
      await a.setOfflineMode(false);
      await a.waitForSelector('dialog:has(#floor-name) button[type=submit]:enabled');
      await a.click('dialog:has(#floor-name) button[type=submit]');
      await a.waitForFunction(() => document.querySelector('#room-floor')?.value === 'new');
    } else {
      assert.equal(await a.$eval('#room-floor', el => el.value), '');
      assert.equal(await a.evaluate(() => document.activeElement.id), 'room-floor');
      assert.equal(await a.$('#room-floor option[value=f4]'), null);
      await a.select('#room-floor','f1');
    }
    assert.equal(await a.$('#room-floor-error'), null);
    await a.click(save);
    await a.waitForSelector('#room-code', {hidden:true});
    assert.deepEqual(await a.evaluate(() => JSON.parse(sessionStorage.getItem('uc13-saves'))),
      [{expectedFloorLevel:width === 390 ? 4 : 1,floorId:width === 390 ? 'new' : 'f1',code:'P401',name:'Phòng 401',area:22,defaultRent:4000000,defaultDeposit:4000000}]);
    const decimal = width < 1000 ? '18.5' : '24.75';
    await a.click('.floor-section:last-child .floor-actions .prop-btn--primary');
    await a.waitForSelector('#room-floor:enabled');
    for (const [id, limit] of [['room-code', 50], ['room-name', 150]]) {
      await a.focus('#' + id);
      await a.keyboard.sendCharacter('A'.repeat(limit + 1));
      assert.equal(await a.$eval('#' + id, el => el.value.length), limit + 1);
      assert.match(await a.$eval('#' + id + '-hint', el => el.textContent), /bớt 1 ký tự/);
    }
    await layout(a);
    await a.click(save);
    assert.equal(await a.evaluate(() => document.activeElement.id), 'room-code');
    await a.$eval('#room-code', el => el.select());
    await a.type('#room-code', 'P109');
    await a.$eval('#room-name', el => el.select());
    await a.type('#room-name', 'Phòng 109');
    await a.$eval('#room-area', element => element.select());
    await a.keyboard.type(decimal);
    for (const [id, value] of [['rent','150000000'], ['deposit','450000000']]) {
      const input = '#room-' + id;
      await a.$eval(input, el => el.select());
      await a.keyboard.type('999999999999999999');
      assert.equal(await a.$eval(input, el => el.value), '999.999.999.999.999.999');
      await a.click(save);
      assert.equal(await a.evaluate(() => document.activeElement.id), 'room-' + id);
      assert.ok((await a.$eval(input + '-error', el => el.textContent)).includes('999.999.999.999 đồng'));
      await layout(a);
      await a.$eval(input, el => el.select());
      await a.keyboard.type(value);
    }
    await a.click(save);
    await a.waitForSelector('#room-code', {hidden:true});
    assert.equal(await a.evaluate(() => JSON.parse(sessionStorage.getItem('uc13-saves'))[1].area), Number(decimal));
    const saved = await a.evaluate(() => JSON.parse(sessionStorage.getItem('uc13-saves')));
    assert.equal(saved.length, 2);
    assert.equal(saved[1].defaultRent, 150000000);
    assert.equal(saved[1].defaultDeposit, 450000000);
    await a.click('.floor-section:last-child .floor-actions .prop-btn--primary');
    await a.waitForSelector('#room-floor:enabled');
    const floorId = await a.$eval('#room-floor', el => el.value);
    const draft = {code:'P101', name:'Phòng 101 Ban Công Rộng', area:'28.5', rent:'5200000', deposit:'10400000'};
    for (const [field, value] of Object.entries(draft)) {
      await a.$eval('#room-' + field, el => el.select());
      await a.keyboard.sendCharacter(value);
    }
    await a.click(save);
    await a.waitForFunction(() => document.activeElement?.id === 'room-code' && document.querySelector('#room-code-hint[role=alert]'));
    assert.match(await a.$eval('#room-code-hint', el => el.textContent), /Mã phòng đã tồn tại trong tầng này/);
    assert.equal(await a.$('dialog .prop-banner--error'), null);
    assert.ok(await a.$eval('#room-code-hint', el => {
      const bounds = el.getBoundingClientRect();
      const dialog = el.closest('dialog').getBoundingClientRect();
      return bounds.top >= dialog.top && bounds.bottom <= dialog.bottom;
    }));
    await layout(a);
    await a.$eval('#room-code', el => el.select());
    await a.keyboard.sendCharacter('P102');
    assert.equal(await a.$('#room-code-hint[role=alert]'), null);
    await a.click(save);
    await a.waitForSelector('#room-code', {hidden:true});
    const records = await a.evaluate(() => JSON.parse(sessionStorage.getItem('uc13-saves')));
    assert.equal(records.length, 3);
    assert.deepEqual(records[2], {floorId, expectedFloorLevel: width === 390 ? 4 : 1,
      code:'P102', name:draft.name, area:28.5, defaultRent:5200000, defaultDeposit:10400000});
    await a.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('uc13-floors'); localStorage.removeItem('rentops:folds:a'); });
    await a.goto(url + '?demo', {waitUntil:'domcontentloaded'});
    if (width >= 1366) await a.addStyleTag({content: '.rooms-page { max-width: calc(100vw - 316px); }'});
    await a.waitForSelector('#room-r0');
    const labels = () => a.$$eval('.room-card-code', nodes => nodes.map(el => el.textContent));
    assert.deepEqual((await labels()).slice(1,4), ['P1','P2','P3']);
    assert.ok(await a.$eval('#room-r0', card => {
      const badge = card.querySelector('.prop-badge').getBoundingClientRect();
      const box = card.getBoundingClientRect();
      return badge.right <= box.right && badge.left >= box.left && card.scrollWidth <= card.clientWidth;
    }));
    await a.click('.floor-toggle');
    await a.waitForSelector('#room-r0', {hidden:true});
    await a.click('#floor-f1 .floor-actions .prop-btn--primary');
    await a.waitForSelector('#room-floor:enabled');
    await a.type('#room-code','P999');
    await a.type('#room-name','Moi');
    await a.click('dialog button[value=continue]');
    await a.waitForFunction(() => document.activeElement.id === 'room-code' && !document.activeElement.value);
    assert.deepEqual(await a.$$eval('dialog input', els => els.map(el => el.value)), ['', '', '28', '4.500.000', '4.500.000']);
    assert.equal(await a.$eval('#room-floor', el => el.value), 'f1');
    await a.type('#room-code','P1000');
    await a.type('#room-name','Next');
    await a.click(save);
    await a.waitForSelector('#room-r26.room-highlight');
    assert.equal((await labels()).filter(code => code === 'P999').length, 1);
    await a.click('.prop-segmented-btn:last-child');
    await a.waitForSelector('.room-results-table');
    assert.equal(await a.$eval('[aria-label="Tòa nhà"]', el => el.value), 'a');
    assert.equal(await a.$$eval('tbody tr', rows => rows.length), 20);
    assert.ok(await a.$eval('.prop-table-wrap', el => el.scrollWidth <= el.clientWidth + 1));
    await a.select('.room-results select','area');
    await a.select('.room-pages label:first-of-type select','50');
    assert.equal(await a.$$eval('tbody tr', rows => rows.length), 27);
    await a.type('.room-find input','phong dep 21');
    await a.keyboard.press('Enter');
    await a.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1);
    assert.equal(await a.$eval('tbody strong', el => el.textContent), 'P21');
    await a.click('.room-row-actions summary');
    await a.waitForSelector('details[open] button');
    await layout(a);
    await a.click('.prop-segmented-btn:first-child');
    await a.waitForSelector('.room-card-code');
    assert.deepEqual(await labels(), ['P21']);
    console.log('PASS UC13_UX_009 UC13_UX_006 UC13_UX_002 UC13_VAL_007 UC13_VAL_005 UC13_VAL_001 UC13_VAL_002 UC13_EXC_018 UC13_EXC_009',width);
  }
  assert.deepEqual(errors,[]);
} catch (err) {
  for (const page of await browser.pages()) console.log((await page.evaluate(() => document.body.innerText)).slice(-450));
  console.log(errors);
  throw err;
} finally { await browser.close(); }
