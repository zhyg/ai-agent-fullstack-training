# week01 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1009056&class_sku=101178602
采集时间：2026-12-13T11:50:50+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1009056 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：3；各页数量：[3]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | Geek_1d10b0 | G19701786020273 | 19688 | 1 | [链接1](https://github.com/sssss3001/llm-gateway) |
| 2 | Geek_249645546 | G19701786020272 | 19676 | 2 | [链接1](https://api.deepseek.com/chat/completions)；[链接2](https://api.deepseek.com/anthropic/v1/messages)；[链接3](https://api.deepseek.com/anthropic/v1/messages) |
| 3 | 祢、 | G20261339010123 | 19674 | 2 | 无链接 |

## 完整提交原文

### 1. Geek_1d10b0｜G19701786020273

记录 ID：19688；状态：1

https://github.com/sssss3001/llm-gateway

### 2. Geek_249645546｜G19701786020272

记录 ID：19676；状态：2

老师您好，针对您提出的四点，逐条回复如下。

一、两种协议适配（Anthropic Messages）
已新增 AnthropicMessagesProvider，手写 HTTP 实现，未引入新依赖；DeepSeek 同时支持两套协议：

chat_completions → 
https://api.deepseek.com/chat/completions
anthropic_messages → 
https://api.deepseek.com/anthropic/v1/messages

gateway通过 protocol 字段选择适配器

脱敏证据（验收脚本第 7 项）：

PASS  7. Anthropic Messages 协议
endpoint=https://api.deepseek.com/anthropic/v1/messages content=Hello! How c

另外千问在本机验收中真实调用通过，也新增了环境无 Key 的测试case.


二、response_format 与正文规范化
2.1 统一入口新增 response_format 支持：
{"type":"json_schema","json_schema":{"schema":...}} → 内部 output.schema
{"type":"json_object"} → 内部宽松 object 校验

2.2 成功返回前对正文做规范化：content = json.dumps(structured, ensure_ascii=False)，保证可直接 json.loads；模型原始文本保留在 raw_content；

2.3 解析前先清理代码围栏与前后解释文字，再提取 JSON；

2.4 新增有效性标志位：valid + invalid_reason，取值为 json_parse_error / schema_mismatch / truncated / empty。结构化失败返回 200 + valid=false，不再抛 502，调用方可自行决定重试或降级。


测试覆盖：围栏与前后文字提取（test_extract_json_*）、response_format 映射（test_response_format_maps_to_output）、非法 JSON（test_structured_output_rejects_non_json）、schema 不匹配（test_structured_output_rejects_schema_mismatch）、截断（test_output_truncation_is_detected）；空输出走 invalid_reason=empty 分支。

三、流式终态与本地限流
3.1 流式结束后检查 last_finish_reason：
缺失（异常 EOF）→ provider_connection，记录 error，不发 done；
length → output_truncated，记录 error，不发 done；

3.2 本地限流前移：路由函数内先创建流（agent.chat_stream 立即执行 preflight），再构造 StreamingResponse；限流失败时异常发生在响应头之前，返回真实 HTTP 429，而不是 200 + 事件。


对应测试case：
test_stream_without_finish_reason_raises
test_stream_rate_limit_returns_http_429

四、准入失败记录与 Token 分类
4.1 preflight（限流 / 预算）失败时写入 attempts=0 的 Trace，error_code=rate_limited 或 budget_exceeded，可在 /gateway/traces 查询；
4.2 Trace 新增 reasoning_tokens，从 usage 的 reasoning_tokens / thinking_tokens 提取；
4.3 补充限流隔离与恢复断言：模型 A 超限时模型 B 正常；窗口前进 60 秒后模型 A 恢复（test_rate_limit_is_isolated_per_model_and_recovers）；
4.4 验收脚本改为 PASS / FAIL / SKIP 三态：无 Key 时真实调用项显示 SKIP 并打印原因（如「缺少 DASHSCOPE_API_KEY，跳过…」），退出码为 0；有 FAIL 才返回 1。

### 3. 祢、｜G20261339010123

记录 ID：19674；状态：2

仓库权限已经修改为public
