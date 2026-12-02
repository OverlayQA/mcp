import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// GitHub Copilot / awesome-copilot install agent-plugin/ as an Agent Plugins 1.0 plugin:
// root plugin.json with $schema, skills/ and a root mcp.json with its own $schema.
// It lives in its own folder because the repo-root mcp.json belongs to the Cursor plugin.
const root = new URL('..', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const COPILOT_UTM = 'utm_source=github_copilot&utm_medium=marketplace&utm_campaign=copilot_plugin';
const CURSOR_UTM = 'utm_source=cursor&utm_medium=marketplace&utm_campaign=cursor_plugin';

test('agent-plugin/plugin.json is an Agent Plugins 1.0 manifest', () => {
  const plugin = JSON.parse(read('agent-plugin/plugin.json'));
  assert.equal(plugin.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  assert.equal(plugin.name, 'overlayqa');
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  assert.equal(plugin.repository, 'https://github.com/OverlayQA/mcp');
  assert.equal(plugin.license, 'MIT');
  // awesome-copilot's spec gate refuses any field outside Agent Plugins 1.0.
  const allowed = ['$schema', 'name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions'];
  for (const field of Object.keys(plugin)) assert(allowed.includes(field), `"${field}" is not an Agent Plugins 1.0 field`);
  for (const field of Object.keys(plugin.author)) assert(['name', 'email', 'url'].includes(field), `author.${field}`);
  assert(plugin.keywords.every(k => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(k)));
  assert.equal(new URL(plugin.homepage).search, `?${COPILOT_UTM}`);
});

test('agent-plugin/mcp.json points Copilot at the hosted OAuth server', () => {
  assert.deepEqual(JSON.parse(read('agent-plugin/mcp.json')), {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { overlayqa: { type: 'streamable-http', url: 'https://api.overlayqa.com/mcp' } },
  });
});

test('the Copilot skill is the shared skill with Copilot attribution', () => {
  assert.deepEqual(readdirSync(new URL('agent-plugin/skills/', root)), ['overlayqa']);
  const shared = read('skills/overlayqa/SKILL.md');
  assert(shared.includes(CURSOR_UTM), 'the shared skill must carry Cursor links to swap');
  // To update after editing skills/overlayqa/SKILL.md: copy it here and swap the UTM string.
  assert.equal(read('agent-plugin/skills/overlayqa/SKILL.md'), shared.replaceAll(CURSOR_UTM, COPILOT_UTM));
});
