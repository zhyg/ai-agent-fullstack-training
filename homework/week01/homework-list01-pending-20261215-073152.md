# week01 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1009056&class_sku=101178602
采集时间：2026-12-15T07:31:52+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1009056 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：2；各页数量：[2]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | Geek_249645546 | G19701786020272 | 19713 | 2 | 无链接 |
| 2 | 祢、 | G20261339010123 | 19711 | 2 | 无链接 |

## 完整提交原文

### 1. Geek_249645546｜G19701786020272

记录 ID：19713；状态：2

老师您好，感谢您的反馈。四个问题均已修复，具体如下。

1. Anthropic 结构化
已在 AnthropicMessagesProvider._payload 中，当请求包含结构化要求时，把「只输出合法 JSON + JSON Schema」追加到 system提示词，并保留网关统一的出口校验。

验证：使用自然语言请求「推荐一本 AI 书」，且没有主动要求 JSON；上游返回结果后，网关得到 valid=true、structured={"title": ...}。验收脚本已新增第 7b 项，测试 test_payload_injects_schema_into_system 验证了请求体确实包含 Schema 提示。

2. Anthropic 流式终止
已解析 Anthropic 的 error 事件，并按类型映射为统一错误；新增 last_completed，只有收到 message_stop 才视为完整终止；流结束时如果没有 message_stop，就抛出 ProviderConnection。

测试覆盖了三种顺序：

正文 → stop_reason → message_stop：成功
正文 → stop_reason → error：报错，且不发 done
正文 → EOF：报错，且不发 done

3. 网关流式限流
Gateway.stream 改为在调用时立即执行 preflight，/gateway/chat 路由先创建流、再构造 StreamingResponse。超限时，异常会在响应头之前抛出，返回真实的 HTTP 429。

测试同时覆盖：

/agents/chat 流式超限 → 429
/gateway/chat 流式超限 → 429
admitted 语义下不会重复消耗配额

4. 推理 Token 与失败统计
新增 reasoning_tokens_from_usage，兼容 completion_tokens_details.reasoning_tokens 和 output_tokens_details.thinking_tokens 两种结构；
结构化 valid=false 时，Trace 记 status="error"、error_code 为具体原因、valid=false，summary 的错误率随之增加；
用带嵌套结构的 usage 走完 Provider → Gateway → Trace 全链路断言，不再只用简化假数据。


当前结果
测试：104 passed
验收脚本：9 通过 / 0 失败 / 0 未验证（含 Anthropic 消息协议与 Anthropic 结构化）
新增 Anthropic 适配器单测 tests/test_anthropic.py，覆盖请求映射、流式终态、错误事件和 usage 映射。

再次感谢您的点评。

### 2. 祢、｜G20261339010123

记录 ID：19711；状态：2

根据改进建议，在原仓库继续提交了一版
