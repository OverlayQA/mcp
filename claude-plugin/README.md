# OverlayQA

**Run Auto Review, compare a live page against Figma, and verify deployed fixes from your coding agent.** OverlayQA connects screenshot and issue evidence to the same projects your team uses in the dashboard and Chrome extension.

The plugin adds guidance for Auto Review, Figma comparison, evidence-preserving issue filing and fix verification, through the [OverlayQA skill](skills/overlayqa/SKILL.md).

## Connect

Add **OverlayQA**, connect your OverlayQA account, choose a workspace and allow access. The plugin uses OverlayQA's hosted OAuth endpoint; no Node.js install or API key is needed. Keep one OverlayQA connection active to avoid duplicate tool sets if you already added the OverlayQA connector or the standalone MCP server.

## What the plugin runs and sends

The plugin runs no code on your machine. It connects Claude to OverlayQA's hosted MCP server at `https://api.overlayqa.com/mcp` ([configuration](.mcp.json)) and sends that server the tool calls Claude makes, such as the project, public page URL, Figma frame or issue you name. The [privacy policy](https://overlayqa.com/privacy/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) covers how OverlayQA handles that data.

## Try it

Try these requests with your own project, public URL, Figma frame or issue ID:

- “Run Auto Review on this page in our Website project and show the findings before filing issues.”
- “Compare this page with this Figma frame and show the differences with screenshots.”
- “Read OQ-12 and verify whether its deployed fix passes. Keep its status unchanged.”

Reviews consume your plan's scan allowance. Verification uses a separate verification allowance and requires an eligible resolved issue with original screenshot evidence; an inconclusive result is not a pass. Pages behind sign-in or on localhost require the browser extension. The plugin is free; an OverlayQA account and the underlying service's permissions and plan limits still apply.

[MCP setup](https://overlayqa.com/docs/mcp-server/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) · [Auto Review](https://overlayqa.com/docs/auto-review/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) · [Figma comparison](https://overlayqa.com/docs/visual-comparison/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) · [Verify Fix](https://overlayqa.com/docs/verify-fix/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) · [Pricing](https://overlayqa.com/pricing/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) · [Terms](https://overlayqa.com/terms/?utm_source=claude&utm_medium=marketplace&utm_campaign=claude_plugin) · Support: hello@overlayqa.com

License: MIT
