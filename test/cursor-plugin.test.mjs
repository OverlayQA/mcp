import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { readToolCatalog } from '../scripts/read-tool-catalog.mjs';

const root = new URL('..', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');

test('Cursor discovers the skill, local logo and hosted OAuth server without credentials', () => {
  const plugin = JSON.parse(read('.cursor-plugin/plugin.json'));
  assert.match(plugin.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  assert.equal(plugin.repository, 'https://github.com/OverlayQA/mcp');
  assert(existsSync(new URL(plugin.logo, root)), 'logo must ship in the repository');
  assert.deepEqual(JSON.parse(read('mcp.json')), {
    mcpServers: { overlayqa: { url: 'https://api.overlayqa.com/mcp' } },
  });
  const skill = read('skills/overlayqa/SKILL.md');
  assert.match(skill, /^---\nname: overlayqa\ndescription: .+\n---\n/);
  const links = [plugin.homepage, ...skill.matchAll(/https:\/\/overlayqa\.com[^\s)]+/g)].map(value =>
    new URL(typeof value === 'string' ? value : value[0]));
  assert(links.length > 1, 'the skill must link to product documentation');
  for (const link of links) {
    assert.equal(link.searchParams.get('utm_source'), 'cursor');
    assert.equal(link.searchParams.get('utm_medium'), 'marketplace');
    assert.equal(link.searchParams.get('utm_campaign'), 'cursor_plugin');
  }
});

test('Cursor workflow examples stay compatible with the real MCP tool catalog', async () => {
  const catalog = await readToolCatalog(fileURLToPath(root));
  const tools = new Map(catalog.map(tool => [tool.name, tool]));
  const examples = [...read('skills/overlayqa/SKILL.md').matchAll(/```json\n([\s\S]*?)\n```/g)]
    .map(match => JSON.parse(match[1]));
  const validator = new AjvJsonSchemaValidator();
  for (const name of ['run_auto_review', 'compare_visual', 'get_review_result', 'create_review_issues', 'verify_issue']) {
    assert(examples.some(example => example.name === name), `${name} needs a usable example`);
  }
  for (const example of examples) {
    const tool = tools.get(example.name);
    assert(tool, `${example.name} must exist in the shipped catalog`);
    const validate = validator.getValidator(tool.inputSchema);
    const result = validate(example.arguments);
    assert.equal(result.valid, true, `${example.name}: ${result.errorMessage}`);
    if ('requestId' in example.arguments) {
      const { requestId, ...withoutRetryIdentity } = example.arguments;
      assert.equal(validate(withoutRetryIdentity).valid, false, `${example.name} must require retry identity`);
    }
  }
});
