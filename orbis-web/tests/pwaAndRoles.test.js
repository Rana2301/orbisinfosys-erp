import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(webRoot, '..');

test('PWA manifest, service worker, icons, and HTML metadata are properly configured', () => {
  const manifestPath = path.join(webRoot, 'public', 'manifest.webmanifest');
  const swPath = path.join(webRoot, 'public', 'sw.js');
  const htmlPath = path.join(webRoot, 'index.html');

  assert.equal(fs.existsSync(manifestPath), true, 'manifest.webmanifest should exist');
  assert.equal(fs.existsSync(swPath), true, 'sw.js should exist');
  assert.equal(fs.existsSync(path.join(webRoot, 'public', 'orbis-logo.png')), true);
  assert.equal(fs.existsSync(path.join(webRoot, 'public', 'icon-192.png')), true);
  assert.equal(fs.existsSync(path.join(webRoot, 'public', 'icon-512.png')), true);
  assert.equal(fs.existsSync(path.join(webRoot, 'public', 'apple-touch-icon.png')), true);

  const swSource = fs.readFileSync(swPath, 'utf8');
  assert.match(swSource, /\/orbis-logo\.png/);
  for (const comp of ['LoginPage.jsx', 'Navbar.jsx', 'AdminPortal.jsx', 'PwaInstallBanner.jsx']) {
    const compSource = fs.readFileSync(path.join(webRoot, 'src', 'components', comp), 'utf8');
    assert.match(compSource, /\/orbis-logo\.png/);
  }
  const publicSource = fs.readFileSync(path.join(webRoot, 'src', 'components', 'PublicPortal.jsx'), 'utf8');
  assert.doesNotMatch(publicSource, /AUTO-SYNC/);
  assert.doesNotMatch(publicSource, /\/orbis-logo\.png/);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512'));

  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /rel="manifest"\s+href="\/manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"\s+href="\/apple-touch-icon\.png(\?v=\d+)?"/);
});

test('sub_admin shares admin permissions in web app and Firestore rules', () => {
  const appSource = fs.readFileSync(path.join(webRoot, 'src', 'App.jsx'), 'utf8');
  const ctxSource = fs.readFileSync(
    path.join(webRoot, 'src', 'context', 'OrbisDataContext.jsx'),
    'utf8'
  );
  const rulesSource = fs.readFileSync(path.join(repoRoot, 'firestore.rules'), 'utf8');

  assert.match(appSource, /\['admin',\s*'sub_admin'\]\.includes\(userProfile\?\.role\)/);
  assert.match(ctxSource, /actorRole === 'admin' \|\| actorRole === 'sub_admin'/);
  assert.match(rulesSource, /function isAdminOrSubAdminRole\(\)\s*\{\s*return hasRole\('admin'\) \|\| hasRole\('sub_admin'\);/);
  assert.match(rulesSource, /function isAdmin\(\)\s*\{\s*return isSuperAdmin\(\) \|\| isAdminOrSubAdminRole\(\);/);

  const functionsSource = fs.readFileSync(
    path.join(repoRoot, 'functions', 'index.js'),
    'utf8'
  );
  assert.match(functionsSource, /exports\.onUserDeletedAutoDeleteAuth\s*=\s*onDocumentDeleted/);
  assert.match(functionsSource, /exports\.onUserStatusChangedSyncAuth\s*=\s*onDocumentUpdated/);
  assert.match(functionsSource, /deleteUser\(/);
  assert.match(functionsSource, /getUserByEmail\(/);

  assert.doesNotMatch(appSource, /store_manager/);
  assert.doesNotMatch(appSource, /StoreInventoryPanel/);
  assert.doesNotMatch(rulesSource, /store_inventory/);
  assert.doesNotMatch(rulesSource, /inventory_transactions/);
  assert.doesNotMatch(rulesSource, /store_manager/);
  assert.match(ctxSource, /postToAppsScript/);
  assert.match(ctxSource, /GAS_WEBHOOK_URL/);
  assert.equal(fs.existsSync(path.join(repoRoot, 'google-apps-script', 'Code.gs')), true);
  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'components', 'admin', 'StoreInventoryPanel.jsx')), false);
  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'lib', 'appsScriptClient.js')), true);
  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'lib', 'dailyCallsSheetFormatter.js')), true);
  const codeGs = fs.readFileSync(path.join(repoRoot, 'google-apps-script', 'Code.gs'), 'utf8');
  assert.doesNotMatch(codeGs, /INWARD_STOCK|OUTWARD_STOCK|SYNC_INVENTORY_BATCH/);
});

test('engineer daily_calls update rule allows call assignment clearing pending_reason and sheets sync metadata', () => {
  const rulesSource = fs.readFileSync(path.join(repoRoot, 'firestore.rules'), 'utf8');
  assert.match(rulesSource, /'assigned_engineer_id'/);
  assert.match(rulesSource, /'pending_reason'/);
  assert.match(rulesSource, /'sheets_synced'/);
  assert.match(rulesSource, /'sheets_synced_at'/);
  assert.match(rulesSource, /request\.resource\.data\.status in \['Pending', resource\.data\.status\]/);
});

test('AssignTaskPage removes duplicate Complete Job button while keeping Completed dropdown option', () => {
  const assignSource = fs.readFileSync(
    path.join(webRoot, 'src', 'components', 'AssignTaskPage.jsx'),
    'utf8'
  );
  assert.doesNotMatch(assignSource, /<span>Complete Job<\/span>/);
  assert.match(assignSource, /<option value="Completed">Completed<\/option>/);
});

test('AttendancePage hides Network IP and Office Wi-Fi IP from employee logins', () => {
  const attendanceSource = fs.readFileSync(
    path.join(webRoot, 'src', 'components', 'AttendancePage.jsx'),
    'utf8'
  );
  assert.match(
    attendanceSource,
    /isAdmin\s*\?\s*\(\s*<>\s*<span[\s\S]*Your Network IP:[\s\S]*Office Wi-Fi IP:[\s\S]*<\/>/
  );
});

test('PWA auto-update uses updateViaCache none, no-cache headers, and versioned manifest icons', () => {
  const mainSource = fs.readFileSync(path.join(webRoot, 'src', 'main.jsx'), 'utf8');
  const firebaseConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'firebase.json'), 'utf8'));
  const swSource = fs.readFileSync(path.join(webRoot, 'public', 'sw.js'), 'utf8');

  assert.match(mainSource, /updateViaCache:\s*'none'/);
  assert.match(mainSource, /SKIP_WAITING/);
  assert.match(swSource, /SKIP_WAITING/);
  const headers = firebaseConfig?.hosting?.headers || [];
  assert.ok(
    headers.some(
      (entry) =>
        entry.source === '/manifest.webmanifest' &&
        entry.headers?.some((h) => h.key === 'Cache-Control' && h.value === 'no-cache')
    )
  );
});

test('PublicPortal maps _categories safely and App wraps root in ErrorBoundary', () => {
  const publicSource = fs.readFileSync(
    path.join(webRoot, 'src', 'components', 'PublicPortal.jsx'),
    'utf8'
  );
  const appSource = fs.readFileSync(path.join(webRoot, 'src', 'App.jsx'), 'utf8');

  assert.match(publicSource, /call\._categories\.map\(\(cat\)\s*=>/);
  assert.match(appSource, /getDerivedStateFromError/);
});
