/**
 * The playground is the public page where a visitor tries every component. Like
 * the skill, it drifts silently: nothing fails when a new component is missing
 * from it, so these tests make that mechanical.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const pages = readdirSync(new URL('playground/', root)).filter((f) => f.endsWith('.html'));
const html = pages.map((f) => read(`playground/${f}`)).join('\n');
const tags = readdirSync(new URL('src/wc/', root), { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name);

describe('playground', () => {
  test('has pages to check', () => {
    assert.ok(pages.includes('index.html'), 'playground/index.html is missing');
    assert.ok(tags.length >= 13, `found only ${tags.length} components`);
  });

  test('puts every component on a page', () => {
    for (const tag of tags) {
      assert.ok(new RegExp(`<${tag}[\\s>]`).test(html), `no <${tag}> in the playground`);
    }
  });

  test('links a section for every component from the index', () => {
    const index = read('playground/index.html');
    const toc = index.match(/<nav class="toc"[\s\S]*?<\/nav>/)?.[0] ?? '';
    for (const tag of tags) {
      const name = tag.replace(/^neodigm-/, '');
      if (name === 'icon' || name === 'conductor') continue;   // shown with acticon and effects
      assert.ok(toc.includes(`href="#${name}"`), `the contents never link #${name}`);
      assert.ok(index.includes(`id="${name}"`), `no section with id="${name}"`);
    }
  });

  test('runs the code beside it, not a published copy', () => {
    // Locally that is the working tree; on Pages it is the tagged release.
    for (const f of pages) {
      const src = read(`playground/${f}`);
      const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      assert.ok(imports.length, `${f} imports nothing`);
      for (const spec of imports) assert.equal(spec, '../index.js', `${f} imports ${spec}`);
    }
  });

  test('is kept out of the npm tarball', () => {
    const { files } = JSON.parse(read('package.json'));
    assert.ok(!files.some((f) => f.startsWith('playground')), 'playground/ would ship to npm');
  });

  test('deploys from its own workflow, fast-forwarding gh-pages on a release tag', () => {
    // npm's trusted publisher is bound to publish.yml by name; keep Pages out of it.
    assert.doesNotMatch(read('.github/workflows/publish.yml'), /pages/i);
    const wf = read('.github/workflows/playground.yml');
    assert.match(wf, /tags: \['v\*'\]/);
    assert.match(wf, /git push origin HEAD:refs\/heads\/gh-pages/);
    // Never force: gh-pages is someone's branch, and a force would erase their commits.
    assert.doesNotMatch(wf, /--force|push -f|\+HEAD/);
    assert.match(wf, /merge-base --is-ancestor origin\/gh-pages HEAD/);
  });
});
