/**
 * Zod schemas for MCP tool inputs.
 *
 * These schemas drive both runtime validation (the `inputSchema.shape` is
 * passed to the MCP SDK's `server.registerTool()`) and the descriptions
 * the LLM sees when deciding how to call a tool. Every field should have a
 * `.describe(...)` so the tool docs are self-explanatory.
 */
import { z } from 'zod';

export const ScanAccessibilityInput = z.object({
  url: z.string().url().describe('The URL to scan for accessibility issues'),
  projectId: z
    .string()
    .uuid()
    .optional()
    .describe('Optional project ID to associate results with'),
});

export const ScanContrastInput = z.object({
  url: z.string().url().describe('The URL to scan for color contrast issues'),
});

const reviewIdentity = {
  url: z.string().url().max(2000).describe('Public page URL'),
  projectId: z.string().uuid().describe('Readable project UUID'),
  requestId: z.string().uuid().describe('New UUID for this review; reuse after a lost response'),
};
export const RunAutoReviewInput = z.object({
  ...reviewIdentity,
  url: z
    .string()
    .url()
    .max(2000)
    .describe('Public page URL, or a signed-in staging or localhost URL currently connected via Connect this tab in the OverlayQA Chrome extension'),
  viewport: z.object({ width: z.number(), height: z.number() }).default({ width: 1280, height: 800 }).describe('Browser viewport in CSS pixels'),
  breakpointLabel: z.string().max(40).optional().describe('Optional label, such as Desktop or Mobile'),
});
export const CompareVisualInput = z.object({
  ...reviewIdentity,
  figmaFileKey: z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional().describe('Figma file key; use with figmaNodeId instead of reference'),
  figmaNodeId: z.string().min(1).max(64).optional().describe('Figma frame node ID'),
  measureSpacing: z.boolean().optional().describe('Include supported element measurements and layout tolerances'),
  reference: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('figma'), fileKey: z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/), nodeId: z.string().min(1).max(64),
      name: z.string().min(1).max(200), width: z.number().positive().max(20000).optional(), height: z.number().positive().max(40000).optional() }),
    z.object({ kind: z.literal('saved'), id: z.string().uuid() }),
    z.object({ kind: z.literal('upload'), name: z.string().min(1).max(200), width: z.number().positive().max(20000).optional(),
      dataUrl: z.string().min(1).max(Math.ceil(10 * 1024 * 1024 * 4 / 3) + 100).describe('PNG, JPEG, WebP or GIF data URL, up to 10 MiB before base64 encoding') }),
  ]).optional().describe('Figma, saved design, or uploaded image reference'),
});
export const GetReviewResultInput = z.object({ jobId: z.string().uuid().describe('Review job ID returned at start') });

export const AuditTokensInput = z.object({
  url: z.string().url().describe('The URL to audit for design token usage'),
  figmaFileKey: z
    .string()
    .optional()
    .describe('Optional Figma file key for token comparison'),
});

export const ScanAndCreateIssuesInput = z.object({
  url: z.string().url().describe('The URL to scan'),
  projectId: z.string().uuid().describe('Project to create issues in'),
  minSeverity: z
    .enum(['critical', 'high', 'medium', 'low'])
    .optional()
    .describe('Minimum severity to create issues for (default: medium)'),
});

const MAX_ISSUE_SCREENSHOT_DATA_URL_CHARS = Math.ceil((10 * 1024 * 1024 * 4) / 3) + 100;
const ISSUE_SCREENSHOT_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,.+$/is;

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export const CreateIssueInput = z.object({
  projectId: z.string().uuid().describe('Project to create the issue in'),
  title: z.string().max(200).optional().describe('Optional issue title. Empty or placeholder titles use the issue context.'),
  severity: z
    .enum(['critical', 'high', 'medium', 'low'])
    .optional()
    .describe('Issue severity (default: medium)'),
  type: z
    .enum(['design-bug', 'design-gap', 'improvement', 'general', 'design-debt', 'accessibility', 'design-token'])
    .optional()
    .describe('Issue type (default: general)'),
  description: z.string().optional().describe('Issue description'),
  assigneeId: z.string().uuid().nullable().optional().describe('Teammate userId from list_project_members; null means Unassigned; omitted assigns to you'),
  pageUrl: z
    .string()
    .max(2000)
    .refine(isSafeHttpUrl, 'Must be an http or https URL without embedded credentials')
    .optional()
    .describe('Optional HTTP or HTTPS page URL where the issue was observed (public, staging, or localhost). When screenshotDataUrl is omitted on a publicly reachable URL, the server attempts a best-effort viewport screenshot capture; private or localhost URLs are stored as context only.'),
  screenshotDataUrl: z
    .string()
    .min(1)
    .max(MAX_ISSUE_SCREENSHOT_DATA_URL_CHARS)
    .refine((value) => ISSUE_SCREENSHOT_DATA_URL_RE.test(value), 'Must be a data:image/* base64 URL (png, jpeg, webp, or gif)')
    .optional()
    .describe('Optional PNG, JPEG, WebP or GIF data URL (up to 10 MiB before base64 encoding) to attach as the issue screenshot.'),
});

const status = z.enum(['open', 'in-progress', 'resolved', 'verified', 'closed']);
const severity = z.enum(['critical', 'high', 'medium', 'low']);
const issueType = CreateIssueInput.shape.type.unwrap();
const oneOrMany = <T extends z.ZodTypeAny>(value: T) => z.union([value, z.array(value).min(1)]);
export const issueIdentifier = z.string().min(1).max(100).describe('Issue UUID or display id such as OQ-12');

export const ListIssuesInput = z.object({
  projectId: z.string().uuid().describe('Project to list issues from'),
  status: oneOrMany(status).optional().describe('One or more statuses; combines with state'),
  severity: oneOrMany(severity).optional().describe('One or more severities'),
  type: oneOrMany(issueType).optional().describe('One or more issue types'),
  labelIds: z.array(z.union([z.string().uuid(), z.literal('unlabeled')])).optional().describe('Match any selected tag, or use unlabeled for issues with no tags'),
  assigneeId: z.union([z.string().uuid(), z.literal('unassigned'), z.literal('me')]).optional().describe('Filter by teammate userId, me, or unassigned'),
  createdById: z.union([z.string().uuid(), z.literal('me')]).optional().describe('Filter by creator userId or me'),
  state: z.enum(['all', 'active', 'finished', 'ignored']).optional().describe('Default all. Active means open/in-progress and not ignored. Finished means resolved/verified/closed and not ignored. Ignored is separate from status.'),
  notDetected: z.boolean().optional().describe('true: only issues flagged No longer detected; false: issues without that flag, including those never checked. This flag is not proof of a fix. Combines with state and status.'),
  createdAfter: z.string().datetime({ offset: true }).optional().describe('Only issues created after this ISO-8601 instant with a zone, such as 2026-10-05T22:00:00Z. Pass the createdAt of the newest issue already seen to ask for what is new.'),
  pageUrl: z.string().url().max(2000).optional().describe('Only issues captured on this page URL, as returned in pageUrl. The query string is ignored.'),
  page: z.number().int().min(1).optional().describe('Page number, starting at 1; use hasMore to continue'),
  pageSize: z.number().int().min(1).max(100).optional().describe('Issues per page, up to 100 (default 100)'),
});

export const ListProjectsInput = z
  .object({})
  .describe("No input. Lists all projects in the user's team");

export const CreateProjectInput = z.object({
  name: z.string().min(1).max(100).describe('Project name'),
  url: z.string().url().optional().describe('Primary URL for this project'),
});

export const UpdateIssueInput = z.object({
  issueId: issueIdentifier,
  status: status.optional().describe('New status; marking verified records a status, it does not run verification'),
  title: z.string().max(200).optional().describe('Replacement title. Empty or placeholder titles preserve an existing meaningful title.'),
  description: z.string().optional().describe('Replacement description, or empty to clear'),
  severity: severity.optional().describe('New severity'),
  type: issueType.optional().describe('New issue type'),
  assigneeId: z.string().uuid().nullable().optional().describe('Teammate userId from list_project_members, or null to unassign'),
  ignored: z.boolean().optional().describe('Ignore (true) or restore (false), without changing status'),
});
