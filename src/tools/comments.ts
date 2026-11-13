import { z } from 'zod';
import { issueIdentifier } from '../types.js';
import { request, toolError } from './request.js';

const commentId = z.string().uuid().describe('Native comment UUID from list_comments');
const mentions = z.array(z.string().uuid()).max(20).describe('Teammate userIds from list_project_members. In content, use @[userId] for each mention.');
// Same product budget as shared/commentAttachments.ts: ten files, 10 MiB total.
const files = z.array(z.object({
  filename: z.string().min(1).max(255).describe('Filename with .png, .jpg, .jpeg, .pdf, .mp4 or .webm extension'),
  contentType: z.enum(['image/png', 'image/jpeg', 'application/pdf', 'video/mp4', 'video/webm']).describe('File MIME type'),
  base64: z.string().min(1).max(Math.ceil(10 * 1024 * 1024 / 3) * 4).describe('Base64 file bytes, without a data URL prefix'),
})).max(10).optional().describe('Optional attachments; at most 10 MiB total. Server validates file bytes.');
const createInput = z.object({
  issueId: issueIdentifier,
  content: z.string().max(5000).describe('Comment text; may be empty when attaching files'),
  visibility: z.enum(['internal', 'public']).describe('internal = Team only; public = Team and clients'),
  mentionedUserIds: mentions.optional(),
  attachments: files,
  requestId: z.string().uuid().describe('New UUID for this comment. Reuse it only when retrying the same comment after an uncertain response, to avoid duplicates.'),
});

export const listCommentsTool = {
  name: 'list_comments',
  description: 'Read an issue discussion, including comment authors, audience, mentions and attachment metadata. Returns native and linked comments; edit/delete accept native comment IDs only.',
  inputSchema: z.object({ issueId: issueIdentifier }),
  handler: ({ issueId }: { issueId: string }) => request(`/issues/${encodeURIComponent(issueId)}/comments`),
};
export const createCommentTool = {
  name: 'create_comment',
  description: 'Post a comment with explicit audience (Team only or Team and clients), optional teammate mentions and PNG/JPG/PDF or MP4/WebM recording files, at most 10 MiB combined. Attaches an existing recording; does not record a browser tab. Reuse requestId when retrying the same submission after a lost response.',
  inputSchema: createInput,
  handler({ issueId, requestId, ...body }: z.infer<typeof createInput>) {
    if (!body.content.trim() && !body.attachments?.length) return Promise.resolve(toolError('Write a comment or attach a file.'));
    return request(`/issues/${encodeURIComponent(issueId)}/comments`, 'POST', { ...body, mentionedUserIds: body.mentionedUserIds ?? [] }, requestId);
  },
};
const updateInput = z.object({ issueId: issueIdentifier, commentId, content: z.string().max(5000).describe('Replacement comment text; may be empty only when an attached file remains'), mentionedUserIds: mentions });
export const updateCommentTool = {
  name: 'update_comment',
  description: 'Edit your own native comment text and mention list. Empty text is allowed only when an attached file remains. Audience and attached files stay unchanged. Supply the complete mention list, including retained mentions.',
  inputSchema: updateInput,
  handler({ issueId, commentId, ...body }: z.infer<typeof updateInput>) { return request(`/issues/${encodeURIComponent(issueId)}/comments/${commentId}`, 'PATCH', body); },
};
export const deleteCommentTool = {
  name: 'delete_comment',
  description: 'Delete your own native comment and its attached files. This also removes it from client-visible discussions when its audience was public.',
  inputSchema: z.object({ issueId: issueIdentifier, commentId }),
  handler: ({ issueId, commentId }: { issueId: string; commentId: string }) => request(`/issues/${encodeURIComponent(issueId)}/comments/${commentId}`, 'DELETE'),
};
export const getCommentAttachmentTool = {
  name: 'get_comment_attachment',
  description: 'Read a native comment attachment using the issue’s read permissions. Returns up to 2 MiB as base64. Start at offset 0; decode each part separately and concatenate the bytes, following nextOffset until null. totalBytes and sha256 describe the whole file. Attachment IDs come from list_comments.',
  inputSchema: z.object({ issueId: issueIdentifier, commentId, attachmentId: z.string().uuid().describe('Attachment UUID from list_comments'), offset: z.number().int().min(0).max(10 * 1024 * 1024).optional().describe('Byte offset from nextOffset; omit or use 0 for the first part') }),
  async handler({ issueId, commentId, attachmentId, offset = 0 }: { issueId: string; commentId: string; attachmentId: string; offset?: number }) {
    const result = await request(`/issues/${encodeURIComponent(issueId)}/comments/${commentId}/attachments/${attachmentId}?offset=${offset}`);
    // An older API ignores offset and returns the whole file; never disconnect
    // the editor by forwarding that oversized response or mislabel a later part.
    if (!result.isError) {
      const data = JSON.parse(result.content[0].text).data;
      if (data?.offset === undefined && (offset > 0 || data?.base64?.length > Math.ceil(2 * 1024 * 1024 / 3) * 4)) {
        return toolError('This API does not support large attachment parts yet. Update the OverlayQA server before reading this file through MCP.', 'SERVER_UPDATE_REQUIRED');
      }
    }
    return result;
  },
};
