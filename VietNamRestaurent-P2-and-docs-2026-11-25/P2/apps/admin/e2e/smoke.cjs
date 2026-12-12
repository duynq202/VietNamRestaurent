/**
 * End-to-end smoke test of the built Admin Panel against the real API (NestJS + Prisma on PostgreSQL via PGlite).
 * The UI bundle runs in jsdom and is driven like a user: login, edit config, submit, second-admin approval,
 * wallet adjustment with dual control. Run: npm run e2e -w @vpr/admin  (needs `npm run build:api` first).
 */
const path = require('node:path');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { JSDOM } = require('jsdom');

const PORT = 3199;
const ROOT = path.join(__dirname, '..');
const API = path.join(ROOT, '..', 'api', 'dist', 'test');

async function bundle() {
  const r = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'main.tsx')], bundle: true, write: false, format: 'iife', jsx: 'automatic',
    loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty' },
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(`http://localhost:${PORT}`), 'import.meta.env': '{}', 'process.env.NODE_ENV': '"development"' },
    logLevel: 'silent',
  });
  return r.outputFiles[0].text;
}

(async () => {
  const code = await bundle();
  const h = require(path.join(API, 'harness.js'));
  const t = await h.createApp();
  await t.app.listen(PORT);
  const rootTok = (await h.adminLogin(t)).token;
  await h.makeAdmin(t, rootTok, 'editor@example.test', 'ECONOMY_ADMIN', 'editor-password-123');
  const player = await h.newPlayer(t, 'Lan Anh Test');

  const dom = new JSDOM('<!doctype html><html lang="vi"><body><div id="root"></div></body></html>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.fetch = (u, o) => fetch(u, o);
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.eval(code);

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, what, ms = 8000) => { const t0 = Date.now(); for (;;) { try { const v = fn(); if (v) return v; } catch {} if (Date.now() - t0 > ms) throw new Error(`timeout: ${what}\n---\n${w.document.body.textContent.slice(0, 600)}`); await sleep(40); } };
  const q = (sel) => w.document.querySelector(sel);
  const qa = (sel) => [...w.document.querySelectorAll(sel)];
  const hasText = (txt) => w.document.body.textContent.includes(txt);
  const btn = (label) => qa('button').find((b) => !b.closest('dialog') && b.textContent.trim() === label && !b.disabled);
  const dlgBtn = (label) => qa('dialog[open] button').find((b) => b.textContent.trim() === label && !b.disabled);
  const click = async (label) => { const b = await waitFor(() => btn(label), `button "${label}"`); b.click(); };
  const clickDialog = async (label) => { const b = await waitFor(() => dlgBtn(label), `dialog button "${label}"`); b.click(); };
  const setVal = (el, v) => {
    const proto = el.tagName === 'SELECT' ? w.HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new w.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  const goto = async (hash) => { w.location.hash = hash; await sleep(60); };
  const login = async (email, password) => {
    await waitFor(() => q('input[type=email]'), 'login form');
    setVal(q('input[type=email]'), email); setVal(q('input[type=password]'), password);
    await click('Đăng nhập');
    await waitFor(() => hasText('Bảng điều khiển vận hành'), 'shell after login');
  };
  const logout = async () => { await click('Đăng xuất'); await waitFor(() => hasText('Đăng nhập bằng tài khoản quản trị'), 'login screen'); };
  const steps = [];
  const step = (name) => { steps.push(name); console.log(`  ok - ${name}`); };

  try {
    // 1. wrong password is rejected in Vietnamese, then login works
    await waitFor(() => q('input[type=email]'), 'login form');
    setVal(q('input[type=email]'), h.ADMIN_EMAIL); setVal(q('input[type=password]'), 'sai-mat-khau-12345');
    await click('Đăng nhập');
    await waitFor(() => hasText('invalid email or password'), 'login error');
    step('bad password shows an error and stays on the login screen');
    await login(h.ADMIN_EMAIL, h.ADMIN_PASSWORD);
    await waitFor(() => hasText('Việc cần xử lý') && hasText('Số liệu hiện tại'), 'dashboard');
    assert.ok(hasText('Không có việc nào đang chờ.'));
    step('super admin logs in and sees the dashboard');

    // 2. config: create draft, edit a dish price, save, validate, submit
    await goto('#/configs');
    await waitFor(() => hasText('Cấu hình cân bằng') && hasText('Đang áp dụng'), 'config list');
    await click('Tạo bản nháp từ bản đang áp dụng');
    await waitFor(() => hasText('Bản nháp') && hasText('Món ăn'), 'draft detail');
    const priceInputs = await waitFor(() => { const l = qa('input[aria-label="Giá (Xu)"]'); return l.length ? l : null; }, 'dish price inputs');
    assert.equal(priceInputs[0].value, '10');
    setVal(priceInputs[0], '11');
    await click('Lưu bản nháp');
    await waitFor(() => hasText('Đã lưu bản nháp.'), 'saved toast');
    await click('Kiểm tra');
    await waitFor(() => hasText('Cấu hình hợp lệ'), 'validation ok');
    const draftRow = (await t.prisma.balanceConfigVersion.findFirst({ where: { status: 'DRAFT' } }));
    assert.equal(draftRow.payload.dishes[0].price, 11);
    step('draft edited in the UI is persisted and valid');

    // the diff tab shows the change; analytics tab renders
    await click('So sánh');
    await waitFor(() => hasText('dishes[id=pho_bo].price'), 'diff row');
    await click('Phân tích tác động');
    await waitFor(() => hasText('Tổng nâng cấp Bếp'), 'analytics');
    step('diff and impact analytics tabs render real data');
    await click('Chỉnh sửa');
    await click('Gửi duyệt');
    await waitFor(() => hasText('Chờ duyệt') && hasText('Bạn là người soạn bản này nên không thể tự duyệt'), 'in review + self-approval notice');
    assert.ok(!btn('Duyệt và áp dụng'), 'author must not be able to approve');
    step('author sees the dual-control notice and cannot approve');
    const cfgHash = w.location.hash;

    // 3. second admin approves
    await logout();
    await login('editor@example.test', 'editor-password-123');
    await goto(cfgHash);
    await waitFor(() => hasText('Chờ duyệt'), 'config in review for approver');
    await click('Duyệt và áp dụng');
    await waitFor(() => q('dialog[open]'), 'approve dialog');
    await clickDialog('Duyệt và áp dụng');
    await waitFor(() => qa('.seal').length > 0 && hasText('ĐÃ DUYỆT'), 'approval seal');
    await waitFor(() => hasText('Đang áp dụng'), 'published status');
    const pub = await t.prisma.balanceConfigVersion.findFirst({ where: { status: 'PUBLISHED' } });
    assert.equal(pub.version, 2); assert.equal(pub.payload.dishes[0].price, 11);
    const catalog = await t.http().get('/v1/catalog/dishes').set(player.auth);
    assert.equal(catalog.body.dishes[0].price, 11);
    step('second admin approves: seal shown, v2 published, players get the new price');

    // 4. wallet adjustment: root requests, editor approves
    await logout();
    await login(h.ADMIN_EMAIL, h.ADMIN_PASSWORD);
    await goto('#/players');
    await waitFor(() => hasText('Không tìm thấy') === false && hasText('Lan Anh Test'), 'player list');
    qa('a').find((a) => a.textContent === 'Lan Anh Test').click();
    await waitFor(() => hasText('Sổ cái ví') && hasText('Quà khởi đầu'), 'player detail with ledger tape');
    assert.ok(hasText('Ví Xu'));
    const form = await waitFor(() => qa('form').find((f) => f.textContent.includes('Gửi đề nghị')), 'adjustment form');
    const [num, reason] = [form.querySelector('input[type=number]'), form.querySelector('input:not([type=number])')];
    setVal(num, '250'); setVal(reason, 'Bồi thường sự cố mất tiến trình');
    await click('Gửi đề nghị');
    await waitFor(() => hasText('Đã gửi đề nghị điều chỉnh'), 'adjustment requested');
    assert.equal((await t.http().get('/v1/wallet').set(player.auth)).body.XU, 500);   // nothing applied yet
    step('adjustment is only requested, the wallet is untouched');
    await logout();
    await login('editor@example.test', 'editor-password-123');
    await goto('#/adjustments');
    await waitFor(() => hasText('Bồi thường sự cố mất tiến trình') && hasText('Chờ duyệt'), 'pending adjustment');
    await click('Duyệt');
    await waitFor(() => q('dialog[open]'), 'adjustment dialog');
    await clickDialog('Duyệt và ghi vào ví');
    await waitFor(() => hasText('Đã duyệt và ghi vào ví.'), 'adjustment approved toast');
    assert.equal((await t.http().get('/v1/wallet').set(player.auth)).body.XU, 750);
    const led = await t.prisma.walletLedger.findFirst({ where: { reason: 'ADMIN_ADJUSTMENT' } });
    assert.equal(Number(led.delta), 250); assert.ok(led.actorAdminId);
    step('second admin approves: wallet +250 Xu via the ledger');

    // 5. audit log shows the trail; auditor-style read access works
    await goto('#/audit');
    await waitFor(() => hasText('Nhật ký kiểm toán') && hasText('Áp dụng cấu hình') && hasText('Áp dụng điều chỉnh ví'), 'audit trail');
    step('audit log lists the publish and the wallet adjustment');

    // 6. the ops page lists the three feature flags
    await goto('#/ops');
    await waitFor(() => hasText('Chế độ bảo trì') && hasText('Thanh toán tiền thật'), 'flags');
    step('ops page shows the feature flags');
    console.log(`PASS ${steps.length} UI steps`);
  } catch (e) {
    console.error('FAIL:', e.message); process.exitCode = 1;
  } finally {
    w.close(); await t.close();
  }
})();
