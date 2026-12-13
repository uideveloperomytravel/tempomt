// Header contact links (2026-12-13): the "Call us" action next to the email address.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Call us in the website header', () => {
  let server; let desktop; let mobile; let cacheDir;
  before(async () => {
    cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-vite-')); // node_modules/.vite is tracked in git: keep it untouched
    server = await createServer({ root: ROOT, cacheDir, configFile: path.join(ROOT, 'vite.config.mts'), logLevel: 'error', appType: 'custom', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false } });
    const { Header } = await server.ssrLoadModule('/src/components/Header.tsx');
    const html = renderToStaticMarkup(createElement(Header, { currentPage: 'home', onNavigate() {}, onEnquireNow() {} }));
    desktop = html.slice(html.lastIndexOf('<header'));
    mobile = html.slice(0, html.lastIndexOf('<header'));
  });
  after(async () => { await server?.close(); fs.rmSync(cacheDir, { recursive: true, force: true }); });

  const link = () => desktop.match(/<a href="tel:[^"]*"[\s\S]*?<\/a>/)?.[0] ?? '';

  test('shows "Call us" with the number and dials +919891806143', () => {
    assert.match(link(), /^<a href="tel:\+919891806143"/);
    assert.equal(link().replace(/<[^>]+>/g, '').trim(), 'Call us: +91 98918 06143');
  });

  test('sits directly to the left of the email link, before Enquire Now', () => {
    const tel = desktop.indexOf('href="tel:'); const mail = desktop.indexOf('href="mailto:sales@omytravel.com"'); const enquire = desktop.indexOf('Enquire Now');
    assert.ok(tel > 0 && tel < mail && mail < enquire, `${tel} ${mail} ${enquire}`);
  });

  test('the number is the same as in the structured data', () => {
    const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const { telephone } = JSON.parse(page.match(/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(link().includes(telephone));
  });

  test('the phone icon in the mobile header dials the number, with a label for screen readers', () => {
    assert.match(mobile, /<a href="tel:\+919891806143"[^>]*aria-label="Call us: \+91 98918 06143"[^>]*><svg/);
    assert.doesNotMatch(mobile, /aria-label="Enquire now"/);
  });

  test('Enquire Now stays available in the phone menu', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/Header.tsx'), 'utf8');
    const drawer = src.slice(src.indexOf('Mobile Menu Drawer'), src.indexOf('Desktop Header'));
    assert.match(drawer, /onEnquireNow\(\);[\s\S]*Enquire Now/);
  });

  test('the phone menu offers the same call link', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/Header.tsx'), 'utf8');
    const drawer = src.slice(src.indexOf('Mobile Menu Drawer'), src.indexOf('Desktop Header'));
    assert.match(drawer, /<a\s+href=\{PHONE_HREF\}[\s\S]*Call us: \{PHONE_DISPLAY\}/);
  });
});
