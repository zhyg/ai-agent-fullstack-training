# week04 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1028370&class_sku=101178602
采集时间：2026-12-31T07:31:11+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1028370 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：2；各页数量：[2]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | 陈康 | G20261786020140 | 19898 | 1 | [链接1](https://github.com/colorlesswind/pi-long-term-memory)；[链接2](https://github.com/colorlesswind/llamaindex-rag-practice) |
| 2 | 陵宴 | G19701786020231 | 19890 | 1 | [链接1](https://github.com/Ninshar/llm-protocol-gateway/tree/main/chapter-04) |

## 完整提交原文

### 1. 陈康｜G20261786020140

记录 ID：19898；状态：1

1. build pi agent long term memory system - https://github.com/colorlesswind/pi-long-term-memory

2. simple RAG system based on LlamaIndex - https://github.com/colorlesswind/llamaindex-rag-practice

### 2. 陵宴｜G19701786020231

记录 ID：19890；状态：1

https://github.com/Ninshar/llm-protocol-gateway/tree/main/chapter-04
