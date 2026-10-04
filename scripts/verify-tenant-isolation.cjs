// Run with: node scripts/verify-tenant-isolation.cjs
// Executes real TypeScript modules against controlled auth/database boundaries.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function load(file, mocks = {}, globals = {}) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, process: { env: {} }, console,
    require(name) {
      if (name in mocks) return mocks[name];
      throw new Error(`Unexpected dependency: ${name}`);
    }, ...globals }, { filename: file });
  return exports;
}

async function main() {
  const { resolvePostLoginPath: route, safeBookingRedirect } = load('lib/post-login-routing.ts', {}, { URL, URLSearchParams });
  assert.equal(route({ role: 'owner', status: 'pending' }, '/admin/dashboard'), '/criar-barbearia');
  assert.equal(route({ role: 'owner', status: 'active' }), '/criar-barbearia');
  assert.equal(route({ role: 'staff', status: 'pending' }), '/aguardando-aprovacao');
  assert.equal(route({ role: 'staff', status: 'active' }), '/aguardando-aprovacao');
  assert.equal(route({ role: 'owner', status: 'active', barbershopId: 'A' }), '/admin/dashboard');
  assert.equal(route({ role: 'owner', status: 'disabled', barbershopId: 'A' }), '/login');
  assert.equal(route({ role: 'client', status: 'active' }, '/agendar/studio-kalyane?vip=pro-123'), '/agendar/studio-kalyane?vip=pro-123');
  assert.equal(route({ role: 'client', status: 'active' }, '/admin/dashboard'), '/agendar');
  assert.equal(route({ role: 'client', status: 'active' }), '/agendar');
  assert.equal(route({ role: 'client', status: 'active' }, '//attacker.example/agendar/shop'), '/agendar');
  assert.equal(route({ role: 'client', status: 'active' }, '/agendar/shop/../../admin'), '/agendar');
  assert.equal(safeBookingRedirect('/agendar/shop?access=vip&next=https%3A%2F%2Fattacker.example'), '/agendar/shop?access=vip');

  let authCallback;
  const navigations = [], cleared = [];
  load('lib/supabase.ts', { '@supabase/ssr': { createBrowserClient: () => ({
    auth: { onAuthStateChange: (fn) => { authCallback = fn; } },
  }) } }, { window: {
    location: { replace: (url) => navigations.push(url) },
    localStorage: { removeItem: (key) => cleared.push(key) },
  } });
  authCallback('INITIAL_SESSION', null);
  authCallback('SIGNED_IN', { user: { id: 'A' } });
  authCallback('TOKEN_REFRESHED', { user: { id: 'A' } });
  assert.equal(navigations.length, 0, 'Normal login must preserve invite redemption');
  authCallback('SIGNED_IN', { user: { id: 'B' } });
  authCallback('SIGNED_OUT', null);
  assert.deepEqual(navigations, ['/login', '/login']);
  assert.deepEqual(cleared, ['shop-settings-v1', 'shop-settings-v1']);

  const defaults = load('lib/settings-types.ts', { './config': { USE_MOCK_DATA: false } });
  assert.equal(defaults.defaultShopSettings().name, '');
  assert.equal(defaults.defaultShopSettings().phone, '');
  let shop = { id: 'A', name: 'Company A', slug: 'company-a', primary_color: '#112233' };
  let updates = 0;
  const channel = { on() { return this; }, subscribe() { return this; } };
  const settings = load('lib/settings-service.ts', {
    '@/lib/supabase': { supabase: {
      rpc: async () => ({ data: shop ? [shop] : [], error: null }),
      channel: () => channel, removeChannel: async () => {},
      from() { updates++; throw new Error('Unexpected write'); },
    } },
    '@/lib/config': { USE_MOCK_DATA: false },
    '@/lib/settings-types': defaults,
  }, { window: { localStorage: {
    getItem() { throw new Error('Shared cache must never be read'); },
    setItem() { throw new Error('Shared cache must never be written'); },
    removeItem() {},
  } } });
  settings.subscribeShopSettings(() => {});
  await new Promise(setImmediate);
  assert.equal(settings.getShopSettings().name, 'Company A');
  shop = { id: 'B', name: 'Company B', slug: 'company-b', primary_color: '#445566' };
  await assert.rejects(settings.saveShopSettings({ name: 'Stale A form' }), /sessão mudou/);
  assert.equal(updates, 0, 'An old form must never write into the new company');
  assert.equal(settings.getShopSettings().name, 'Company B');
  shop = null;
  await assert.rejects(settings.saveShopSettings({ name: 'Stale B form' }), /sessão mudou/);
  assert.equal(settings.getShopSettings().name, '', 'Revoked membership clears settings');
  console.log('PASS: independent onboarding, staff invites routing, disabled accounts, account changes, stale cache and cross-company settings writes');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
