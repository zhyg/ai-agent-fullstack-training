# 第 2 课：角色权限与 DeerFlow 真实绑定配置说明

## 1. 离线课程配置改动 (`roles/product.json`)
- 从 `tools` 中移除 `repo.write`，仅保留 `["repo.read", "artifact.write"]`（教学别名，不直接作为 DeerFlow 工具名）。
- 将 `allow_authors_bypass_mention` 由 `true` 改为 `false`。
- 保留 `allow_authors: ["course-student"]`、`require_mention: true`、`allow_author_associations: []` 及四个 `output_fields`。
- `python3 course.py check-role` 返回 `passed=true`。

## 2. 本机 DeerFlow (`da72cebebc898691c150e426098b8978cdbaca82`) 真实映射配置（脱敏）
- **部署级配置** (`/home/zhangyangong/workspace/deer-flow-class/config.yaml`)：
  - `agents_api.enabled: true`
  - `channels.github.enabled: true`
  - `channels.github.default_mention_login: course-factory-bot`
  - `models`: `deepseek-v4` (`deepseek-v4-pro`, `PatchedChatDeepSeek`), `deepseek-flash`
- **只读 GitHub MCP 工具** (`/home/zhangyangong/workspace/deer-flow-class/extensions_config.json`)：
  - `github-app`: `/home/zhangyangong/.local/bin/github-mcp-server` (v2.2.0) `stdio --read-only --tools=issue_read,pull_request_read,get_file_contents`
  - 对应 `product` 角色 `mcp_plugins: ["947850b2-54f5-5674-97fe-4140a7f0cf38"]`（UUIDv5 安装标识）与 `tool_groups: ["file:read"]`
  - 已独立实测线程 `c7cfcf44-77c4-4f7e-aa25-b58bb8668c62` 成功调用 `github-app_issue_read` 与 `github-app_get_file_contents` 读取 `zhyg/sw-factory-course` Issue #1 与 `app/tickets.py`。
- **角色级 GitHub 绑定** (`backend/.deer-flow/users/eebb5f24-250f-41fa-b84b-7a17f6019696/agents/product/config.yaml`)：
  - `github.bot_login: course-factory-bot`
  - `repo: zhyg/sw-factory-course`, `triggers.issue_comment`: `actions: [created]`, `require_mention: true`, `allow_authors: [zhyg]`, `allow_authors_bypass_mention: false`, `allow_author_associations: []`
- **诚实边界说明**：
  - 两条真实评论均发布于 `https://github.com/zhyg/sw-factory-course/issues/1`（正例 `8250660636`、负例 `8250660975`）。
  - Webhook 请求通过本地 `GITHUB_WEBHOOK_SECRET` 进行真实 HMAC-SHA256 签名并投递至本机运行的 DeerFlow Gateway `POST http://127.0.0.1:8001/api/webhooks/github`（已验证错签名 401、ping 200、正例触发 `run_id=cba5a092-1fcf-4c2b-93f8-f7b82e41d4e6`、负例跳过且无新增 run、未授权作者跳过）；因本机未注册公网 GitHub App 与公网 HTTPS 反向代理，外部 GitHub App 投递与 PEM 私钥认证记为待验证项。
