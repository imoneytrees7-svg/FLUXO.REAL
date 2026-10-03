const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, console, process: { env: {} },
    require(name) { if (name in mocks) return mocks[name]; return require(name); },
  });
  return exports;
}
async function main() {
  const shopA = '11111111-1111-4111-8111-111111111111';
  const shopB = '22222222-2222-4222-8222-222222222222';
  let user = null, calls = 0;
  const fixtures = [
    { user: 'alice', shop: shopA, id: 'alice-A' },
    { user: 'alice', shop: shopB, id: 'alice-B' },
    { user: 'bob', shop: shopA, id: 'bob-A' },
  ];
  const route = load('app/api/booking/history/route.ts', {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200, headers: options.headers }) } },
    '@/lib/supabase-server': { createSupabaseServerClient: () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }) },
    '@/lib/public-booking-server': { isUuid: (v) => /^[0-9a-f-]{36}$/.test(v) },
    '@/lib/calendar-server': { calendarDatabase: () => ({ from: (table) => {
      assert.equal(table, 'booking_customer_accounts'); calls++;
      const filters = {};
      return { select() { return this; }, eq(k,v) { filters[k] = v; return this; }, order() { return this; },
        async limit() {
          assert.equal(filters.user_id, user.id);
          assert.ok(filters['booking.barbershop_id']);
          return { error: null, data: fixtures.filter(f => f.user === filters.user_id && f.shop === filters['booking.barbershop_id']).map(f => ({ booking: {
            id: f.id, barbershop_id: f.shop, date_iso: '2026-09-01', time: '10:00', price: 100, status: 'concluido',
            service: { title: 'Own service' }, professional: { name: 'Own professional' },
          } })) };
        } };
    } }) },
  });
  const request = (shop) => ({ nextUrl: new URL(`https://example.test/api/booking/history?shopId=${shop}&userId=bob`) });
  assert.equal((await route.GET(request(shopA))).status, 401);
  assert.equal(calls, 0);
  user = { id: 'alice' };
  assert.deepEqual(JSON.parse(JSON.stringify((await route.GET(request(shopA))).body.appointments.map(b => b.id))), ['alice-A']);
  assert.deepEqual(JSON.parse(JSON.stringify((await route.GET(request(shopB))).body.appointments.map(b => b.id))), ['alice-B']);
  user = { id: 'new-customer' };
  assert.equal((await route.GET(request(shopA))).body.appointments.length, 0);
  user = { id: 'anonymous', is_anonymous: true };
  assert.equal((await route.GET(request(shopA))).status, 401);

  const defaults = load('lib/settings-types.ts', { './config': { USE_MOCK_DATA: false } });
  const color = load('lib/color.ts');
  const { ClientBookingFlow } = load('components/booking/client-booking-flow.tsx', {
    'next/navigation': { useRouter: () => ({}) },
    '@/lib/booking-data': { generateDaySlots: () => [] },
    '@/lib/service-store': { getActiveServices() { throw new Error('Public page read admin catalog'); } },
    '@/lib/booking-payment-service': {}, '@/lib/booking-store': {}, '@/lib/booking-service': {}, '@/lib/financial-service': {},
    '@/hooks/use-booking-routing': { useSlotAvailability: () => ({ daySlots: [] }) },
    '@/lib/supabase': {}, '@/lib/settings-types': defaults,
    '@/lib/settings-service': { getShopSettings() { throw new Error('Public page read admin branding'); } },
    '@/lib/color': color, '@/lib/notify': {}, '@/lib/utils': { cn: (...v) => v.filter(Boolean).join(' ') },
  });
  for (const company of ['company-a', 'company-b']) {
    const html = renderToStaticMarkup(React.createElement(ClientBookingFlow, {
      shopName: company, shopTagline: '', publicShopId: shopA,
      publicShop: { name: company, logoUrl: `https://example.test/${company}.png`, bannerUrl: null, primaryColor: '#123456' },
      publicServices: [], publicBarbers: [], visibleBarbers: [], lockedBarbers: [], isVipAccess: false, preselectedBarber: null,
    }));
    assert.ok(html.includes(`${company}.png`));
    assert.ok(!html.includes(company === 'company-a' ? 'company-b.png' : 'company-a.png'));
    assert.ok(!html.includes('Meus agendamentos anteriores'));
    assert.ok(!html.includes('Corte Degradê Navalhado'));
  }

  let savedRow, fail = false;
  const shop = { id: shopA, slug: 'old-company', name: 'Company A', primary_color: '#123456' };
  const channel = { on() { return this; }, subscribe() { return this; } };
  const settings = load('lib/settings-service.ts', {
    '@/lib/config': { USE_MOCK_DATA: false }, '@/lib/settings-types': defaults,
    '@/lib/supabase': { supabase: {
      rpc: async () => ({ data: [shop], error: null }), channel: () => channel,
      from: () => ({ update(row) { savedRow = row; return this; }, eq(k,v) { assert.equal(v, shopA); return this; }, select() { return this; },
        single: async () => fail ? { error: { code: '23505' } } : { data: { id: shopA, slug: savedRow.slug } },
      }),
    } },
  });
  settings.subscribeShopSettings(() => {});
  await new Promise(setImmediate);
  const saved = await settings.saveShopSettings({ slug: 'Espaço Curva Natural' });
  assert.equal(savedRow.slug, 'espaco-curva-natural');
  assert.equal(saved.slug, savedRow.slug);
  fail = true;
  await assert.rejects(settings.saveShopSettings({ slug: 'other-company' }), /pertence a outra empresa/);
  assert.equal(settings.getShopSettings().slug, 'espaco-curva-natural');
  console.log('PASS: history isolates customer AND company; anonymous/empty history hidden; public logos isolated; slug persistence and duplicate rejection');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
