'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { files, contentSecurityPolicy } = require('../public-files.cjs');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, '.wrangler', 'public');
fs.rmSync(publicDir, { recursive: true, force: true });
for (const file of files) {
  const target = path.join(publicDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, file), target);
}
fs.writeFileSync(path.join(publicDir, '_headers'), [
  '/*',
  `  Content-Security-Policy: ${contentSecurityPolicy}`,
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: same-origin',
  '  Cache-Control: no-cache',
  '',
].join('\n'));
