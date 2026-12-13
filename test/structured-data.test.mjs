// Home page structured data (2026-12-13): the schema.org TravelAgency JSON-LD block in index.html.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.omytravel.com/';
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const blocks = (page) => [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const metaContent = (name) => html.match(new RegExp(`<meta name="${name}" content="([^"]*)"`))?.[1];

describe('TravelAgency structured data in index.html', () => {
  const data = () => JSON.parse(blocks(html)[0]);

  test('there is exactly one JSON-LD block, inside <head>', () => {
    assert.equal(blocks(html).length, 1);
    const at = html.indexOf('application/ld+json');
    assert.ok(at > html.indexOf('<head>') && at < html.indexOf('</head>'));
  });

  test('the block is valid JSON with the schema.org context and TravelAgency type', () => {
    assert.doesNotThrow(data);
    assert.equal(data()['@context'], 'https://schema.org');
    assert.equal(data()['@type'], 'TravelAgency');
  });

  test('no field is empty, at any level', () => {
    const walk = (v, at) => {
      if (v && typeof v === 'object') {
        assert.ok(Object.keys(v).length > 0, `${at} is empty`);
        for (const [k, x] of Object.entries(v)) walk(x, `${at}.${k}`);
      } else assert.ok(String(v ?? '').trim(), `${at} is empty`);
    };
    walk(data(), 'data');
  });

  test('business name, phone and price range are as supplied', () => {
    assert.equal(data().name, 'OMy Travel');
    assert.equal(data().telephone, '+91 98918 06143');
    assert.match(data().telephone.replace(/ /g, ''), /^\+91[6-9]\d{9}$/);
    assert.equal(data().priceRange, '₹₹');
  });

  test('opening hours are every day 08:30 to 20:00, in the form Google documents', () => {
    const h = data().openingHoursSpecification;
    assert.equal(h['@type'], 'OpeningHoursSpecification');
    assert.deepEqual(h.dayOfWeek, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    for (const t of [h.opens, h.closes]) assert.match(t, /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/);
    assert.deepEqual([h.opens, h.closes], ['08:30:00', '20:00:00']);
    assert.equal(data().openingHours, undefined, 'hours must be given once only');
  });

  test('url matches the canonical link and description matches the meta description', () => {
    assert.equal(data().url, SITE);
    assert.equal(data().url, html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]);
    assert.equal(data().description, metaContent('description'));
  });

  test('address is a complete Indian PostalAddress', () => {
    const a = data().address;
    assert.equal(a['@type'], 'PostalAddress');
    assert.match(a.streetAddress, /Logix technova, Sector 132/);
    assert.equal(a.addressLocality, 'Noida');
    assert.equal(a.addressRegion, 'Uttar Pradesh');
    assert.match(a.postalCode, /^[1-9]\d{5}$/);
    assert.equal(a.addressCountry, 'IN');
  });

  test('PIN code is 201304 everywhere: postalCode, street address, footer and Contact page', () => {
    const a = data().address;
    assert.equal(a.postalCode, '201304');
    assert.deepEqual(a.streetAddress.match(/\b\d{6}\b/g), ['201304']);
    for (const f of ['Footer.tsx', 'ContactPage.tsx']) {
      const pins = fs.readFileSync(path.join(ROOT, 'src/components', f), 'utf8').match(/\b2013\d{2}\b/g);
      assert.deepEqual([...new Set(pins)], ['201304'], f);
    }
  });

  test('geo coordinates are numeric and fall within Noida', () => {
    const g = data().geo;
    assert.equal(g['@type'], 'GeoCoordinates');
    const lat = Number(g.latitude); const lng = Number(g.longitude);
    assert.ok(lat > 28.4 && lat < 28.7, `latitude ${g.latitude}`);
    assert.ok(lng > 77.2 && lng < 77.6, `longitude ${g.longitude}`);
  });

  test('map location is the same in the structured data, geo.position and ICBM tags', () => {
    const g = data().geo;
    assert.deepEqual([g.latitude, g.longitude], ['28.513685', '77.376205']);
    assert.equal(metaContent('geo.position'), `${g.latitude};${g.longitude}`);
    assert.equal(metaContent('ICBM'), `${g.latitude}, ${g.longitude}`);
  });
});

describe('TravelAgency structured data after a production build', () => {
  let out;
  before(async () => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), 'omt-site-'));
    const { build } = await import('vite');
    await build({ root: ROOT, configFile: path.join(ROOT, 'vite.config.mts'), logLevel: 'error', build: { outDir: out, emptyOutDir: true } });
  });
  after(() => fs.rmSync(out, { recursive: true, force: true }));

  test('the built page keeps the block unchanged', () => {
    const built = blocks(fs.readFileSync(path.join(out, 'index.html'), 'utf8'));
    assert.equal(built.length, 1);
    assert.deepEqual(JSON.parse(built[0]), JSON.parse(blocks(html)[0]));
  });

  // The logo file name carries a content hash: changing omtlogo.svg renames it and would break the image link.
  test('the image URL points to a logo file that the build really produces', () => {
    const { image } = JSON.parse(blocks(html)[0]);
    assert.ok(image.startsWith(SITE));
    assert.ok(fs.existsSync(path.join(out, image.slice(SITE.length))), `${image} is not in the build: update "image" in index.html`);
  });
});

describe('robots.txt', () => {
  const robots = fs.readFileSync(path.join(ROOT, 'public/robots.txt'), 'utf8');

  test('the Sitemap line points to a sitemap file of this site that exists and lists the home page', () => {
    const maps = [...robots.matchAll(/^Sitemap:\s*(\S+)\s*$/gm)].map((m) => m[1]);
    assert.deepEqual(maps, [`${SITE}sitemap.xml`]);
    const xml = fs.readFileSync(path.join(ROOT, 'public/sitemap.xml'), 'utf8');
    assert.match(xml, /<urlset[\s\S]*<\/urlset>/);
    assert.ok(xml.includes(`<loc>${SITE}</loc>`));
  });

  test('crawling of the whole site stays allowed', () => {
    assert.match(robots, /^User-agent: \*\s*$/m);
    assert.doesNotMatch(robots, /^Disallow:[ \t]*\S/m);
  });
});
