# week03 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1025938&class_sku=101178602
采集时间：2026-12-29T09:33:41+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1025938 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：3；各页数量：[3]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | fuyu-fwj | G20210447120132 | 19880 | 2 | [链接1](https://gitee.com/nd-fuyu/geek-ai/tree/master/week3/smolagents-main) |
| 2 | Geek_69a26d | G19701786020281 | 19876 | 1 | [链接1](https://gitee.com/jim_cjt/llm-practice-lab/tree/main/exercises/103-smolagent) |
| 3 | 牧月 | G20261786020129 | 19875 | 1 | [链接1](https://github.com/includeYou/AI-Agent-Training.git) |

## 完整提交原文

### 1. fuyu-fwj｜G20210447120132

记录 ID：19880；状态：2

https://gitee.com/nd-fuyu/geek-ai/tree/master/week3/smolagents-main

### 2. Geek_69a26d｜G19701786020281

记录 ID：19876；状态：1

https://gitee.com/jim_cjt/llm-practice-lab/tree/main/exercises/103-smolagent

### 3. 牧月｜G20261786020129

记录 ID：19875；状态：1

https://github.com/includeYou/AI-Agent-Training.git
