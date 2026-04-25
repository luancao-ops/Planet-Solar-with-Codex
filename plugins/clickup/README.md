# ClickUp Codex Plugin

This local plugin connects Codex to ClickUp with a personal API token.

## Setup

1. Set your token before launching Codex:

```bash
export CLICKUP_API_KEY="your-clickup-api-key"
```

2. The plugin starts `scripts/clickup-mcp.js` through `.mcp.json`.

3. Install or load the local plugin from this repo's marketplace entry.

## Included MCP tools

- `clickup_get_workspaces`
- `clickup_get_spaces`
- `clickup_get_folders`
- `clickup_get_lists`
- `clickup_get_tasks`
- `clickup_get_task`
- `clickup_create_task`
- `clickup_update_task`

## Notes

- ClickUp API v2 still uses `team_id` in many endpoints, but this maps to a workspace in current ClickUp terminology.
- The server uses the `Authorization` header with your personal token, based on ClickUp's current docs.
