import { z } from 'zod';
import { mcpFetch } from '../client.js';

const projectId = z.string().uuid().describe('A project in the workspace whose tags to use');
const labelId = z.string().uuid().describe('Tag id returned by list_labels or create_label');
const name = z.string().min(1).max(50).describe('Tag name, shared across the workspace');
async function request(path: string, method = 'GET', body?: unknown) {
  const result = await mcpFetch(path, { method, body });
  return { content: [{ type: 'text' as const, text: JSON.stringify(result.data, null, 2) }],
    ...(result.status < 200 || result.status >= 300 ? { isError: true } : {}) };
}

export function listLabelsPath(input: { projectId: string; issueId?: string }): string {
  const params = new URLSearchParams(
    input.issueId ? { projectId: input.projectId, issueId: input.issueId } : { projectId: input.projectId },
  );
  return `/labels?${params}`;
}

export const listLabelsTool = {
  name: 'list_labels',
  annotations: { title: 'List tags' },
  description: 'List the workspace tag library and your write/manage permissions. Optionally include an issue UUID to see its assigned tags.',
  inputSchema: z.object({ projectId, issueId: z.string().uuid().optional() }),
  handler: (input: { projectId: string; issueId?: string }) => request(listLabelsPath(input)),
};
export const createLabelTool = {
  name: 'create_label',
  annotations: { title: 'Create tag' },
  description: 'Create a reusable workspace tag. Editors can create tags; retries and case-insensitive duplicate names return the existing tag. Apply it with set_issue_label.',
  inputSchema: z.object({ projectId, name }),
  handler: (input: { projectId: string; name: string }) => request('/labels', 'POST', input),
};
export const renameLabelTool = {
  name: 'rename_label',
  annotations: { title: 'Rename tag' },
  description: 'Rename a tag throughout its workspace. Requires workspace owner or admin permission. Assignments are preserved; existing shared reports keep their original names.',
  inputSchema: z.object({ projectId, labelId, name }),
  handler: (input: { projectId: string; labelId: string; name: string }) => request(`/labels/${input.labelId}`, 'PATCH', { projectId: input.projectId, name: input.name }),
};
export const deleteLabelTool = {
  name: 'delete_label',
  annotations: { title: 'Delete tag' },
  description: 'Delete a tag from the workspace and all its issues. Requires workspace owner or admin permission. Issues themselves are retained.',
  inputSchema: z.object({ projectId, labelId }),
  handler: (input: { projectId: string; labelId: string }) => request(`/labels/${input.labelId}?${new URLSearchParams({ projectId: input.projectId })}`, 'DELETE'),
};
export const setIssueLabelTool = {
  name: 'set_issue_label',
  annotations: { title: 'Set issue tag' },
  description: 'Apply (applied=true) or remove (applied=false) one workspace tag on an issue. Other tags and issue text remain unchanged. Safe to retry.',
  inputSchema: z.object({ issueId: z.string().uuid().describe('Issue UUID from list_issues'), labelId, applied: z.boolean() }),
  handler: (input: { issueId: string; labelId: string; applied: boolean }) => request(`/labels/${input.labelId}/assignment`, 'PUT', { issueId: input.issueId, applied: input.applied }),
};
