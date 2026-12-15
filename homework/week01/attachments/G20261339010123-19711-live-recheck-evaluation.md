# 第一周真实模型补测：19711

固定提交 `43fc96b3095623d4d662c22c334d18da5a2a6036`。沿用离线评测的源码快照，以原网关及适配器调用 DeepSeek 官方接口。`deepseek-flash` 走 `/chat/completions`，`deepseek-v4-pro` 走原生 `/responses`。两路各跑普通、流式、结构化三项，均返回 HTTP 200，网关均产出预期内容。Chat 使用 `json_object`，Responses 使用 `json_schema`，两者均得到 `{"answer":"Paris"}`。

真实双协议验收 6/6。分数维持 89/100（优秀），验收结论更新为「通过，需修复」：离线已确认的统一 HTTP 入口拒绝 `stream=true`、异常终态、JSON 校验、失败用量与流式限流等问题仍在。补测运行到网关编排和 SDK 层，注入测试模型配置并在内存收集审计字段，未重测 HTTP 路由或数据库。代理缓冲上游响应，实测流式解析不代表验证了公网首 Token 延迟。

证据包：`G20261339010123-19711-live-recheck-evidence.tar.gz`。仅宿主 Unix socket 代理持有凭据，学员源码在无外网、无宿主凭据的独立环境运行；未改动原归档，未回填平台。
