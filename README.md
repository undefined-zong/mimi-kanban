# 咪咪的看板

一屏看板：已过期 / 进行中 / 提前做，按课程分栏。数据在 `board.json`。

## 页面（GitHub Pages）

`index.html` 读 `board.json`。要在页面上保存改动：点右上 **GitHub**，贴一个 fine-grained token（只选这个仓库，Contents: Read and write）。token 只存在这台设备的浏览器里。

## MCP 服务（`mcp/`）

Cloudflare Worker，让 Claude 直接读写看板。工具：get_board、add_item、update_item、delete_item、add_column、rename_column、delete_column。

部署：和 ai-mobile 一样用 GitHub Actions（`.github/workflows/mcp.yml`）。在仓库 Settings → Secrets and variables → Actions 里加好：

- Variable `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 账号 ID（和 ai-mobile 的同一个）
- Secret `CLOUDFLARE_API_TOKEN`：Cloudflare API token（模板 “Edit Cloudflare Workers”）
- Secret `BOARD_TOKEN`：GitHub fine-grained token，只选 mimi-kanban，Contents: Read and write
- Secret `MCP_SECRET`：随便一串长字母数字

然后在 Actions 页手动运行一次 “MCP Worker”。以后改了 `mcp/` 推到 main 会自动部署。

在 Claude 里添加自定义连接器，地址填：

```
https://mimi-kanban-mcp.<你的子域>.workers.dev/mcp/<MCP_SECRET>
```
