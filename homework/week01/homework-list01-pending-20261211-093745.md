# week01 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1009056&class_sku=101178602
采集时间：2026-12-11T09:37:45+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1009056 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：2；各页数量：[2]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | Geek_249645546 | G19701786020272 | 19667 | 1 | [链接1](https://gitee.com/my249645546/geekbang-ai-agent-learning/tree/master/chapter1) |
| 2 | 祢、 | G20261339010123 | 19664 | 1 | [链接1](https://github.com/wm123666/ai-chat-api.git) |

## 完整提交原文

### 1. Geek_249645546｜G19701786020272

记录 ID：19667；状态：1

代码仓库链接：https://gitee.com/my249645546/geekbang-ai-agent-learning/tree/master/chapter1

验收脚本：
cd chapter1
source .venv/bin/activate
python scripts/acceptance.py


需要配置LLM的key. 放在 chapter1/.env（已被 Git 忽略），模板在 .env.example

### 2. 祢、｜G20261339010123

记录 ID：19664；状态：1

https://github.com/wm123666/ai-chat-api.git
