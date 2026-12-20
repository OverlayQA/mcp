// packages/mcp/src/tools/create-issue.ts
import { mcpFetch } from '../client.js';
import { CreateIssueInput } from '../types.js';

interface ToolResponse {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export const createIssueTool = {
  name: 'create_issue',
  description:
    'Create an issue in an OverlayQA project. Title is optional; severity, type, and description default to medium / general / empty. Assignee defaults to you; pass null for Unassigned. Optionally attach an existing PNG, JPEG, WebP or GIF screenshot (screenshotDataUrl, up to 10 MiB) and pageUrl. When screenshotDataUrl is omitted on a publicly reachable pageUrl, OverlayQA attempts a best-effort headless viewport capture and returns screenshotNote if private, local, or unreachable. Does not run a full page scan.',
  inputSchema: CreateIssueInput,
  async handler(input: {
    projectId: string;
    title?: string;
    severity?: string;
    type?: string;
    description?: string;
    assigneeId?: string | null;
    pageUrl?: string;
    screenshotDataUrl?: string;
  }): Promise<ToolResponse> {
    const { status, data } = await mcpFetch('/issues', {
      method: 'POST',
      body: input,
    });

    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      ...(status !== 201 ? { isError: true } : {}),
    };
  },
};
