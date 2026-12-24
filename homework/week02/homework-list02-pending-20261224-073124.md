# week02 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1025885&class_sku=101178602
采集时间：2026-12-24T07:31:24+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1025885 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：3；各页数量：[3]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | LEAF | G20200343050343 | 19801 | 1 | [链接1](https://gitee.com/leafshi/agent/tree/master/ch2/p6-governance) |
| 2 | Geek_9c8af2 | G19701786020302 | 19800 | 1 | [链接1](https://gitee.com/jack002233/geekbang/tree/master/homework/week02/homework-transfer) |
| 3 | Geek_249645546 | G19701786020272 | 19796 | 1 | [链接1](https://gitee.com/my249645546/geekbang-ai-agent-learning/tree/master/chapter2) |

## 完整提交原文

### 1. LEAF｜G20200343050343

记录 ID：19801；状态：1

https://gitee.com/leafshi/agent/tree/master/ch2/p6-governance

### 2. Geek_9c8af2｜G19701786020302

记录 ID：19800；状态：1

https://gitee.com/jack002233/geekbang/tree/master/homework/week02/homework-transfer

### 3. Geek_249645546｜G19701786020272

记录 ID：19796；状态：1

代码地址：https://gitee.com/my249645546/geekbang-ai-agent-learning/tree/master/chapter2
验收：python -m pytest tests/test_tool_governance.py -v -k "transfer"
