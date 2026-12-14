# 咪咪的看板

一屏看板：已过期 / 进行中 / 提前做，按课程分栏。

网页：https://undefined-zong.github.io/mimi-kanban/ （仓库 Settings → Pages 选 main / root 后生效）

## 装到 iPhone（PWA）

用 Safari 打开上面的网页 → 点下面的分享按钮 → 「添加到主屏幕」。之后从主屏幕打开，没网也能用。

- 改动直接存在这台设备上（浏览器的本地存储），不需要 GitHub，也不需要 Cloudflare。
- 想在几台设备之间同步、或者让 Claude 改的内容出现在手机上：点右上 **同步**，贴一个 fine-grained token（只选这个仓库，Contents: Read and write）。token 只存在这台设备。哪一边更新就用哪一边。
- 没连同步时，仓库里的 `board.json` 比手机上的新（`at` 更大），打开时也会换成它。

## 给 Claude

这个仓库接在 Claude 的频道里，Claude 可以直接用 git 读写 `board.json`，不需要 MCP。改的时候把 `at` 设成当前毫秒时间戳，页面才会认它比本机新。

## MCP 服务（`mcp/`，可选）

不装也能用。装了以后，别的地方的 Claude 也能通过自定义连接器读写看板。Cloudflare Worker，工具：get_board、add_item、update_item、delete_item、add_column、rename_column、delete_column。

部署和 ai-mobile 一样用 GitHub Actions（`.github/workflows/mcp.yml`）。在仓库 Settings → Secrets and variables → Actions 里加好：

- Variable `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 账号 ID（和 ai-mobile 的同一个）
- Secret `CLOUDFLARE_API_TOKEN`：Cloudflare API token（模板 “Edit Cloudflare Workers”）
- Secret `BOARD_TOKEN`：GitHub fine-grained token，只选 mimi-kanban，Contents: Read and write
- Secret `MCP_SECRET`：随便一串长字母数字

然后在 Actions 页手动运行一次 “MCP Worker”。没设这些时推送不会部署，也不影响网页。

连接器地址：

```
https://mimi-kanban-mcp.<你的子域>.workers.dev/mcp/<MCP_SECRET>
```
