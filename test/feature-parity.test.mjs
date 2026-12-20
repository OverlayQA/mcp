import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startFixture, json, payload, id } from './helpers/stdio-fixture.mjs';

test('issues can use the product title fallback without losing their saved analysis', async t => {
  const issue = { id, title: 'Button is hard to read', aiAnalysis: { findings: [{ description: 'Contrast is too low' }] } };
  const f = await startFixture(t, (req, res) => json(res, req.method === 'POST' ? 201 : 200, { issue }));
  for (const title of [undefined, '']) {
    const args = { projectId: id, description: 'Button is hard to read', ...(title === undefined ? {} : { title }) };
    assert.notEqual((await f.client.callTool({ name: 'create_issue', arguments: args })).isError, true);
    assert.deepEqual(f.requests.at(-1).body, args);
  }
  const withShot = {
    projectId: id,
    title: 'Header overlap',
    pageUrl: 'http://localhost:3000/pricing',
    screenshotDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC',
  };
  assert.notEqual((await f.client.callTool({ name: 'create_issue', arguments: withShot })).isError, true);
  assert.deepEqual(f.requests.at(-1).body, withShot);
  const result = await f.client.callTool({ name: 'get_issue', arguments: { issueId: id } });
  assert.deepEqual(payload(result).issue, issue);
  assert.notEqual((await f.client.callTool({ name: 'update_issue', arguments: { issueId: id, title: '' } })).isError, true);
  assert.deepEqual(f.requests.at(-1).body, { title: '' });
});

test('saved versions preserve review identity and retry input through the shipped client', async t => {
  const f = await startFixture(t, (_req, res) => json(res, 200, { data: { id, status: 'capturing' } }));
  const names = (await f.client.listTools()).tools.map(tool => tool.name);
  for (const name of ['list_client_review_versions', 'get_client_review_version', 'create_client_review_version']) assert(names.includes(name), name);
  const args = { reviewId: id, requestId: id, baseVersionId: null, name: 'Build two' };
  await f.client.callTool({ name: 'create_client_review_version', arguments: args });
  await f.client.callTool({ name: 'create_client_review_version', arguments: args });
  await f.client.callTool({ name: 'list_client_review_versions', arguments: { reviewId: id } });
  await f.client.callTool({ name: 'get_client_review_version', arguments: { reviewId: id, versionId: id } });
  assert.deepEqual(f.requests.map(r => [r.method, r.path]), [
    ['POST', `/api/mcp/client-reviews/${id}/versions`],
    ['POST', `/api/mcp/client-reviews/${id}/versions`],
    ['GET', `/api/mcp/client-reviews/${id}/versions`],
    ['GET', `/api/mcp/client-reviews/${id}/versions/${id}`],
  ]);
  assert.deepEqual(f.requests[0].body, { requestId: id, baseVersionId: null, name: 'Build two' });
  assert.deepEqual(f.requests[1].body, f.requests[0].body);
  const before = f.requests.length;
  assert.equal((await f.client.callTool({ name: 'create_client_review_version', arguments: { reviewId: id, requestId: id } })).isError, true);
  assert.equal(f.requests.length, before, 'The caller must identify the version being replaced');
});

test('recordings reach the product validator and refusal remains an error', async t => {
  const f = await startFixture(t, (req, res) => req.body.attachments[0].filename === 'bad.mp4'
    ? json(res, 400, { error: { message: 'Choose a valid PNG, JPG, PDF or recording file.' } })
    : json(res, 201, { data: { id, attachments: req.body.attachments } }));
  for (const [filename, contentType] of [['recording.mp4', 'video/mp4'], ['recording.webm', 'video/webm']]) {
    const file = { filename, contentType, base64: 'Zml4dHVyZQ==' };
    const response = await f.client.callTool({ name: 'create_comment', arguments: { issueId: id, requestId: id, content: '', visibility: 'internal', attachments: [file] } });
    assert.notEqual(response.isError, true);
    assert.deepEqual(payload(response).data.attachments, [file]);
    assert.equal(f.requests.at(-1).headers['idempotency-key'], id);
  }
  const refused = await f.client.callTool({ name: 'create_comment', arguments: { issueId: id, requestId: id, content: '', visibility: 'internal', attachments: [{ filename: 'bad.mp4', contentType: 'video/mp4', base64: 'Zml4dHVyZQ==' }] } });
  assert.equal(refused.isError, true);
  assert.match(payload(refused).error.message, /valid/);
});

test('a full-budget upload and multipart download keep the default MCP connection alive', async t => {
  const bytes = Buffer.alloc(10 * 1024 * 1024, 123);
  const partSize = 2 * 1024 * 1024;
  const f = await startFixture(t, (req, res) => {
    if (req.method === 'POST') {
      assert.equal(Buffer.from(req.body.attachments[0].base64, 'base64').length, bytes.length);
      return json(res, 201, { data: { id, attachments: [{ id, size: bytes.length }] } });
    }
    const offset = Number(new URL(req.path, f.apiBase).searchParams.get('offset'));
    const end = Math.min(offset + partSize, bytes.length);
    return json(res, 200, { data: { filename: 'recording.mp4', base64: bytes.subarray(offset, end).toString('base64'), offset, totalBytes: bytes.length, nextOffset: end < bytes.length ? end : null } });
  });
  const saved = await f.client.callTool({ name: 'create_comment', arguments: { issueId: id, requestId: id, content: '', visibility: 'internal', attachments: [{ filename: 'recording.mp4', contentType: 'video/mp4', base64: bytes.toString('base64') }] } });
  assert.notEqual(saved.isError, true);
  const parts = []; let offset = 0;
  do {
    const result = await f.client.callTool({ name: 'get_comment_attachment', arguments: { issueId: id, commentId: id, attachmentId: id, offset } });
    assert.notEqual(result.isError, true);
    const data = payload(result).data;
    assert.equal(data.offset, offset);
    parts.push(Buffer.from(data.base64, 'base64')); offset = data.nextOffset;
  } while (offset !== null);
  assert.deepEqual(Buffer.concat(parts), bytes);
  assert.equal(parts.length, 5);
  assert((await f.client.listTools()).tools.length > 0);
});

test('create_issue schema advertises server-side public pageUrl viewport screenshot capture', async t => {
  const f = await startFixture(t, (_req, res) => json(res, 201, { issue: { id } }));
  const { tools } = await f.client.listTools();
  const createTool = tools.find(tool => tool.name === 'create_issue');
  assert.ok(createTool, 'create_issue tool is advertised');
  assert.match(createTool.description, /best-effort headless viewport capture/i);
  assert.doesNotMatch(createTool.description, /does not capture a live screenshot/i);
  assert.doesNotMatch(createTool.description, /\u2014/);
  const pageUrlDesc = createTool.inputSchema?.properties?.pageUrl?.description ?? '';
  assert.match(pageUrlDesc, /viewport screenshot capture/i);
  assert.doesNotMatch(pageUrlDesc, /Stored as context; not fetched\./i);
  assert.doesNotMatch(pageUrlDesc, /\u2014/);
});

test('an older API cannot send an oversized download or repeat its first part as a later part', async t => {
  const f = await startFixture(t, (_req, res) => json(res, 200, { data: { base64: Buffer.alloc(3 * 1024 * 1024).toString('base64') } }));
  for (const offset of [0, 2 * 1024 * 1024]) {
    const result = await f.client.callTool({ name: 'get_comment_attachment', arguments: { issueId: id, commentId: id, attachmentId: id, offset } });
    assert.equal(result.isError, true); assert.match(payload(result).message, /does not support large attachment parts/);
  }
  assert((await f.client.listTools()).tools.length > 0);
});
