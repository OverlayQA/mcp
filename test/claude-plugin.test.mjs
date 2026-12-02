import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The Claude directory submits claude-plugin/, never the repo root: the root holds the npm
// client's package.json and lockfile, which the directory holds for review because Claude Code
// would install them for every user (https://claude.com/docs/plugins/pre-submission-checklist).
const root = new URL('..', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const CLAUDE_UTM = 'utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin';
const CURSOR_UTM = 'utm_source=cursor&utm_medium=marketplace&utm_campaign=cursor_plugin';

test('the repository root is not a Claude plugin', () => {
  assert.equal(existsSync(new URL('.claude-plugin', root)), false);
});

test('claude-plugin/ has the manifest, the hosted server and no install step', () => {
  const plugin = JSON.parse(read('claude-plugin/.claude-plugin/plugin.json'));
  assert.equal(plugin.name, 'overlayqa');
  assert.equal(plugin.license, 'MIT');
  assert.equal(plugin.repository, 'https://github.com/OverlayQA/mcp');
  assert.equal(new URL(plugin.homepage).search, `?${CLAUDE_UTM}`);
  // The portal takes the listing icon only once, on first save, so it must be right before then.
  const icon = readFileSync(new URL('claude-plugin/.claude-plugin/icon.png', root));
  const [width, height] = [icon.readUInt32BE(16), icon.readUInt32BE(20)];
  assert.equal(icon.toString('latin1', 1, 4), 'PNG');
  assert(width === height && width >= 512 && width <= 2048, `icon is ${width}x${height}`);
  assert.deepEqual(JSON.parse(read('claude-plugin/.mcp.json')), {
    mcpServers: { overlayqa: { type: 'http', url: 'https://api.overlayqa.com/mcp' } },
  });
  const files = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(fileURLToPath(new URL('claude-plugin', root)));
  for (const file of files) {
    assert(!/(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|\.DS_Store)$/.test(file), file);
    assert(statSync(file).size < 256 * 1024, `${file} is over the directory's 256 KiB file limit`);
  }
});

test('the Claude skill is the shared skill with Claude attribution', () => {
  const shared = read('skills/overlayqa/SKILL.md');
  assert(shared.includes(CURSOR_UTM), 'the shared skill must carry Cursor links to swap');
  // To update after editing skills/overlayqa/SKILL.md: copy it here and swap the UTM string.
  assert.equal(read('claude-plugin/skills/overlayqa/SKILL.md'), shared.replaceAll(CURSOR_UTM, CLAUDE_UTM));
});

test('the listing README is long enough and attributes its links to Claude', () => {
  const readme = read('claude-plugin/README.md');
  const prose = readme.replace(/```[\s\S]*?```/g, '');
  assert(prose.split(/\s+/).filter(Boolean).length >= 40, 'the directory blocks a README under 40 words');
  assert(!readme.includes('utm_source=cursor'));
  const links = [...readme.matchAll(/https:\/\/overlayqa\.com[^\s)]+/g)].map(match => new URL(match[0]));
  assert(links.length > 0);
  for (const link of links) assert.equal(link.search, `?${CLAUDE_UTM}`);
});
