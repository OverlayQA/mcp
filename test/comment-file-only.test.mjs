import { test } from 'node:test';
import assert from 'node:assert/strict';
import { id, json, payload, startFixture } from './helpers/stdio-fixture.mjs';

const file = { id: '00000000-0000-4000-8000-000000000002', filename: 'evidence.pdf', contentType: 'application/pdf', size: 3 };
const args = { issueId: 'OQ-12', commentId: id, content: '', mentionedUserIds: [] };

test('compiled stdio accepts a file-only edit, carries only text/mentions, and retains returned file evidence', async t => {
  const saved = { id, content: '', mentionedUserIds: [], visibility: 'internal', attachments: [file] };
  const f = await startFixture(t, (req, res) => json(res, 200, { data: req.method === 'PATCH' ? saved : [saved] }));
  const result = await f.client.callTool({ name: 'update_comment', arguments: args });
  assert.notEqual(result.isError, true);
  assert.deepEqual(payload(result), { data: saved });
  assert.equal(f.requests[0].method, 'PATCH');
  assert.equal(f.requests[0].path, `/api/mcp/issues/OQ-12/comments/${id}`);
  assert.deepEqual(f.requests[0].body, { content: '', mentionedUserIds: [] });
  const listed = await f.client.callTool({ name: 'list_comments', arguments: { issueId: 'OQ-12' } });
  assert.deepEqual(payload(listed), { data: [saved] });
});

test('compiled stdio preserves the server refusal for a blank comment without files', async t => {
  const error = { code: 'BAD_REQUEST', message: 'Write a comment or keep an attached file.' };
  const f = await startFixture(t, (_req, res) => json(res, 400, { error }));
  const result = await f.client.callTool({ name: 'update_comment', arguments: args });
  assert.equal(result.isError, true); assert.equal(f.requests.length, 1);
  assert.deepEqual(payload(result), { error });
});

test('compiled stdio preserves an author or write-scope refusal for an empty edit', async t => {
  const error = { code: 'FORBIDDEN', message: 'Only the author can edit this comment.' };
  const f = await startFixture(t, (_req, res) => json(res, 403, { error }));
  const result = await f.client.callTool({ name: 'update_comment', arguments: args });
  assert.equal(result.isError, true); assert.equal(f.requests.length, 1);
  assert.deepEqual(payload(result), { error });
});

test('a following text edit still carries its complete mention list to the same saved identity', async t => {
  const f = await startFixture(t, (req, res) => json(res, 200, { data: { id, ...req.body, attachments: [file] } }));
  const result = await f.client.callTool({ name: 'update_comment', arguments: { ...args, content: `New caption @[${file.id}]`, mentionedUserIds: [file.id] } });
  assert.notEqual(result.isError, true);
  assert.deepEqual(f.requests[0].body, { content: `New caption @[${file.id}]`, mentionedUserIds: [file.id] });
  assert.equal(payload(result).data.id, id);
  assert.deepEqual(payload(result).data.attachments, [file]);
});
