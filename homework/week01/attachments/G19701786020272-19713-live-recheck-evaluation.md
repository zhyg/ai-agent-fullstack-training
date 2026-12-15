# 第一周真实模型补测：19713

固定提交 `8203c188933f10d2590b32d85eb6b09d631a31a5`。沿用离线评测的源码快照，以原网关及适配器调用 DeepSeek 官方接口。`deepseek-flash` 走 `/chat/completions`，`deepseek-v4-pro` 走 `/anthropic/v1/messages`。两路各跑普通、流式、结构化三项，均返回 HTTP 200，网关均产出预期内容。Anthropic 的结构化用例只用自然语言询问，网关加入 Schema 后得到 `{"answer":"Paris"}`，校验为 `valid=true`。

真实双协议验收 6/6。分数维持 99/100（优秀），验收结论更新为「通过，需修复」：离线已确认的异常断流丢失已知用量仍未修复。代理缓冲上游响应，流式用例验证实际 SSE 解析及正常完成，不用于评估公网首 Token 延迟。

证据包：`G19701786020272-19713-live-recheck-evidence.tar.gz`。仅宿主 Unix socket 代理持有凭据，学员源码在无外网、无宿主凭据的独立环境运行；未改动原归档，未回填平台。
