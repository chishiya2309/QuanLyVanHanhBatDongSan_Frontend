import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.APP_URL ?? 'http://localhost:5173';
const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium',
].find(path => path && existsSync(path));
assert.ok(chrome, 'Set CHROME_PATH to a Chromium executable.');

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7ioAAAAASUVORK5CYII=';
const transfer = {
  status: 'READY',
  bankName: 'Ngân hàng A',
  accountNumber: '00123456',
  accountHolder: 'CHU TAI KHOAN',
  reference: 'P101 T12 HD045',
  amount: 3_500_000,
  png,
};
const invoice = {
  invoiceNumber: 'HD045',
  roomCode: 'P101',
  buildingName: 'Tòa Alpha',
  maskedCustomerName: 'Nguyễn V*** A',
  dueDate: '2026-12-10',
  remaining: 3_500_000,
  displayStatus: 'AWAITING_PAYMENT',
  pendingProofAmount: null,
  transfer,
};

const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const failures = [];
    const requests = [];
    let pending = false;
    const click = text => page.locator(`::-p-xpath(//button[normalize-space(.)=${JSON.stringify(text)}])`)
      .setTimeout(8000).click().catch(error => { throw new Error('Could not click: ' + text, { cause: error }); });
    const see = text => page.waitForFunction(value => document.body.innerText.includes(value), { timeout: 8000 }, text)
      .catch(error => { throw new Error('Could not find: ' + text, { cause: error }); });
    const selectImage = async () => {
      await page.waitForSelector('#vietqr-receipt');
      await page.evaluate(async data => {
        const image = await fetch('data:image/png;base64,' + data).then(response => response.blob());
        const input = document.querySelector('#vietqr-receipt');
        const files = new DataTransfer();
        files.items.add(new File([image], 'receipt.png', { type: 'image/png' }));
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, png);
    };

    await page.setViewport({ width, height: 850 });
    await page.setRequestInterception(true);
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: async value => { window.copiedPaymentField = value; } },
      });
    });
    page.on('pageerror', error => failures.push(error.message));
    page.on('request', async request => {
      const url = new URL(request.url());
      const path = url.pathname;
      if (!path.startsWith('/api/v1/')) {
        await (url.origin === new URL(base).origin || url.protocol === 'data:' || url.protocol === 'blob:'
          ? request.continue() : request.abort());
        return;
      }
      const respond = (data, status = 200, message = 'Thành công') => request.respond({
        status, contentType: 'application/json', body: JSON.stringify({ code: status, message, data }),
      });
      if (path === '/api/v1/public/pay/demo') {
        await respond(pending ? { ...invoice, displayStatus: 'PENDING_CONFIRMATION', pendingProofAmount: 1_250_000 } : invoice);
      } else if (path.endsWith('/demo/vietqr')) {
        requests.push(url.search);
        await respond({ ...transfer, amount: Number(url.searchParams.get('amount') ?? transfer.amount) });
      } else if (path.endsWith('/demo/proofs')) {
        const body = await request.fetchPostData() ?? '';
        requests.push(body);
        const replacing = body.includes('name="replacePending"');
        if (!replacing && !body.includes('name="confirmMismatch"')) {
          await respond({
            status: 'MISMATCH_WARNING', requiresConfirmation: true,
            mismatchWarning: 'Số tiền đọc từ biên lai không khớp.', matchStatus: 'NEEDS_REVIEW',
          });
        } else {
          pending = true;
          await respond({ status: 'SUBMITTED', requiresConfirmation: false, matchStatus: 'NEEDS_REVIEW' });
        }
      } else {
        if (!path.endsWith('/expired')) failures.push('Unexpected API request: ' + path);
        await respond(null, 410, 'Liên kết thanh toán đã hết hạn hoặc bị thu hồi.');
      }
    });

    let step = 'open invoice';
    try {
      await page.goto(base + '/pay/demo');
      await see('Hóa đơn HD045');
      await click('Thanh toán chuyển khoản (VietQR)');
      step = 'load and download the QR';
      const qr = await page.waitForSelector('img[alt="Mã VietQR chuyển khoản"]');
      assert.ok(await qr.evaluate(image => image.naturalWidth > 0));
      const download = await page.$eval('a[download]', link => ({ filename: link.download, url: link.href }));
      assert.equal(download.filename, 'HD045-VietQR.png');
      assert.equal(download.url, 'data:image/png;base64,' + png);
      step = 'copy the account number';
      await page.locator('button[aria-label="Sao chép số tài khoản"]').click();
      assert.equal(await page.evaluate(() => window.copiedPaymentField), '00123456');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      step = 'request a smaller amount';
      await click('Thanh toán số tiền khác');
      await page.locator('#vietqr-amount').fill('1250000');
      await click('Cập nhật mã QR');
      await page.waitForSelector('#vietqr-receipt');
      step = 'choose a different image from the warning';
      await selectImage();
      await click('Gửi xác nhận thanh toán');
      await see('Số tiền đọc từ biên lai không khớp.');
      assert.ok(await page.$('dialog[open]'));
      await click('Chọn lại ảnh');
      assert.equal(await page.$eval('#vietqr-receipt', input => input.files.length), 0);
      step = 'send despite the OCR warning';
      await selectImage();
      await click('Gửi xác nhận thanh toán');
      await click('Vẫn gửi biên lai này');
      await see('Đang chờ chủ trọ xác nhận');
      assert.equal(await page.$('a[download]'), null);

      step = 'reload and replace the receipt';
      await page.reload();
      await click('Gửi lại biên lai khác');
      await selectImage();
      await click('Gửi xác nhận thanh toán');
      await see('Đã gửi biên lai thành công');
      assert.equal(requests[0], '');
      assert.equal(requests[1], '?amount=1250000');
      assert.ok(requests.slice(2).every(body => /name="amount"\r?\n\r?\n1250000/.test(body)));
      assert.ok(requests[4].includes('name="confirmMismatch"'));
      assert.ok(requests[5].includes('name="replacePending"'));
      step = 'expire the link';
      await page.goto(base + '/pay/expired');
      await see('Liên kết thanh toán đã hết hạn');
      assert.deepEqual(failures, []);
      await page.close();
      console.log(`UC45 public payment passed at ${width}px with mocked API responses.`);
    } catch (error) {
      const screen = await page.evaluate(() => document.body.innerText);
      throw new Error(`UC45 at ${width}px: ${step}\n${screen}\n${failures.join('\n')}`, { cause: error });
    }
  }
} finally {
  await browser.close();
}
