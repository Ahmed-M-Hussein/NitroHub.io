// QA end-to-end checks, Sprint 1: locally measurable non-functional requirements for the pages
// changed in this sprint: no script errors, no missing resources, no third-party scripts (NFR-4),
// load timing on a local server (NFR-1 smoke level), and no horizontal overflow (NFR-11).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve, skipE2E } from './cdp.mjs';

const PAGES = ['index.html', 'features.html', 'marketplace.html', 'generator.html', 'download.html'];
let browser, server;
before(async () => { if (skipE2E) return; server = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await server?.close(); });

/** Results per page, shared with the report (printed as a diagnostic). */
const timings = {};

test('NFR: every page loads with no script error and no missing resource', { skip: skipE2E }, async () => {
  for (const page of PAGES) {
    const p = await browser.newPage();
    await p.viewport(1280, 800);
    await p.goto(server.url + page);
    await new Promise((r) => setTimeout(r, 300));
    const r = await p.run(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const res = performance.getEntriesByType('resource');
      return {
        dcl: Math.round(nav.domContentLoadedEventEnd),
        load: Math.round(nav.loadEventEnd),
        bytes: res.reduce((n, e) => n + (e.transferSize || e.encodedBodySize || 0), 0) + (nav.encodedBodySize || 0),
        broken: res.filter((e) => e.responseStatus >= 400).map((e) => `${e.responseStatus} ${e.name}`),
        thirdPartyScripts: [...document.scripts].map((s) => s.src).filter((src) => src && new URL(src).origin !== location.origin),
      };
    });
    timings[page] = r;
    assert.deepEqual(p.errors, [], `${page}: script errors`);
    assert.deepEqual(r.broken, [], `${page}: missing resources`);
    assert.deepEqual(r.thirdPartyScripts, [], `${page}: third-party scripts (NFR-4)`);
    await p.close();
  }
});

test('NFR: download page loads in under 1 s on a local server (smoke level, not a field LCP measurement)', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  const runs = [];
  for (let i = 0; i < 5; i++) {
    await p.goto(server.url + 'download.html?run=' + i);
    runs.push(await p.run(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const lcp = performance.getEntriesByType('largest-contentful-paint');
      return { load: nav.loadEventEnd, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, lcp: lcp.length ? lcp.at(-1).startTime : null };
    }));
  }
  const median = (xs) => xs.filter((x) => x !== null).sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const load = median(runs.map((r) => r.load));
  timings['download.html (median of 5)'] = { load: Math.round(load), fcp: Math.round(median(runs.map((r) => r.fcp)) ?? -1) };
  assert.ok(load < 1000, `median load ${load} ms`);
  await p.close();
});

test('NFR-11: no horizontal page overflow at 320, 768, 1280 and 2560 px on any page', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  for (const width of [320, 768, 1280, 2560]) {
    await p.viewport(width, 900);
    for (const page of PAGES) {
      await p.goto(server.url + page);
      const overflow = await p.run(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `${page} at ${width}px overflows by ${overflow}px`);
    }
  }
  await p.close();
});

after(() => { if (Object.keys(timings).length) console.log('# NFR timings (local server):', JSON.stringify(timings)); });
