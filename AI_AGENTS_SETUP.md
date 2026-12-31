# EBOOK LEARN — 13 AI Agents setup

The 13 custom subagents are stored in `.claude/agents/` and project-wide rules are in `CLAUDE.md`.

## Mobile setup (Android)
1. Open https://claude.ai/code in Chrome, or use the Claude app's Code tab if available on your account.
2. Sign in to an Anthropic account with Claude Code access (eligible Claude plan or Console/API access).
3. Connect GitHub when prompted and grant access only to the EBOOK LEARN repository.
4. Choose repository `Swrang120/Ebook` and branch `ai-agents-setup` (not `main`).
5. Start a session and ask: "Read CLAUDE.md and list the 13 available project subagents. Do not edit any files yet."
6. If the agent list is available, test one read-only task first, e.g. "Use the tester subagent to inspect the README and identify test gaps. Do not run against production."
7. Review any proposed changes. Keep work on a separate branch and use a pull request for review before merging.

## Agent names
- Startup/product team: ceo, product-manager, designer, developer, tester, marketer, support
- First-users team: user-finder, interviewer, page-fixer, post-writer, demo-maker, feedback-reader

## Safety
- The setup branch is separate from main. Nothing in this setup has been deployed to the live website.
- Do not paste API keys, Supabase service-role keys, passwords, customer information or payment details into chat.
- Do not let an agent deploy, push to main, alter production Supabase settings, or publish marketing content.
- Verify all code changes and test results before merging.
