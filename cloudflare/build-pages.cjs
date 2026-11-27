'use strict';

const { copyFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(__dirname, 'pages', '.wrangler', 'public');
mkdirSync(output, { recursive: true });
copyFileSync(path.join(__dirname, 'short-url.mjs'), path.join(output, '_worker.js'));
copyFileSync(path.join(root, 'index.html'), path.join(output, 'index.html'));
