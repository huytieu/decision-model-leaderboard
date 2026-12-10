# Third-party logos

Updated 2026-12-10. Huy accepted the brand-guideline risk below and asked for the makers' own icons. Every file here is the maker's own favicon or site icon, downloaded from the maker's official site and stored unmodified: no redraw, recolour, crop or pixelation. The page shows them at 16 px with alt text "<Maker> logo".

To remove all of them, set `SHOW_VENDOR_LOGOS = False` in `scripts/home.py` and rebuild. The hero cards, job cards, agent picker, model legends and catalog rows then show text only. The plug icon for "Other (MCP JSON)" is drawn for this site and stays.

## Decision-model makers

| File | Maker | Source URL | Guideline note |
|---|---|---|---|
| subq.svg | SubQ | https://subq.ai/favicon.svg | No published guideline found. |
| typesafe.png | TypeSafe | https://framerusercontent.com/images/aNFzSFxM4fjICmnibw7npfZjcQ.png (the icon linked from https://typesafe.ai/) | No published guideline found. |
| google.svg | Google | https://www.gstatic.com/images/branding/googleg_gradient/svg/googleg_gradient_standard_48px.svg (the icon linked from https://ai.google.dev/) | https://partnermarketinghub.withgoogle.com/brands/google/trademarks-and-terms/terms-and-conditions/ asks for a permission request. Risk accepted by Huy, no approval on file. |
| openai.svg | OpenAI | https://openai.com/favicon.svg | https://openai.com/brand/ limits logo use to content that directly relates to OpenAI services. Risk accepted by Huy. |

## Coding agents in the install picker

| File | Product | Source URL |
|---|---|---|
| claude.svg | Claude Code | https://claude.com/icon.svg (linked from https://claude.com/product/claude-code) |
| cursor.svg | Cursor | https://cursor.com/marketing-static/favicon-light.svg |
| codex.png | Codex | https://learn.chatgpt.com/favicon.png (developers.openai.com/codex redirects there) |
| gemini-cli.ico | Gemini CLI | https://geminicli.com/favicon.ico |
| vscode.png | VS Code | https://code.visualstudio.com/assets/apple-touch-icon.png |
| windsurf.ico | Windsurf | https://windsurf.com/favicon.ico |
| cline.svg | Cline | https://cline.bot/assets/branding/logos/cline-icon-dark.svg |
| zed.png | Zed | https://zed.dev/favicon_black_64.png |
| plug.svg | Other (MCP JSON) | Drawn for this site. |

## Product links

The model names and "Try it" links go to each maker's official page for the model (each returned HTTP 200 on 2026-12-10):

- SubQ Snap 1.3: https://docs.subq.ai/endpoints/decisions-api/
- TypeSafe Jev 1.14: https://docs.typesafe.ai/models
- Gemini Decision 1: https://ai.google.dev/gemini-api/docs/decisions-api
- GPT-6 Luna Decisions: https://developers.openai.com/api/docs/guides/decisions
