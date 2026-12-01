# week03 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1025938&class_sku=101178602
采集时间：2026-12-01T16:26:58+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1025938 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：2；各页数量：[2]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | 梦幻若水 | G20190343020090 | 19570 | 1 | [链接1](https://gitee.com/menghaibin2009/smolagents.git) |
| 2 | Sunny | G20261786020038 | 19569 | 1 | [链接1](https://gitee.com/futokorogin/h3-smolagents-recoverable-harness#guarded-coding-harness)；[链接2](https://gitee.com/futokorogin/h3-smolagents-recoverable-harness/tree/dev/src/smolagents/guarded_harness)；[链接3](https://gitee.com/futokorogin/h3-smolagents-recoverable-harness/tree/dev/prd/evidence) |

## 完整提交原文

### 1. 梦幻若水｜G20190343020090

记录 ID：19570；状态：1

https://gitee.com/menghaibin2009/smolagents.git

### 2. Sunny｜G20261786020038

记录 ID：19569；状态：1

https://gitee.com/futokorogin/h3-smolagents-recoverable-harness#guarded-coding-harness（fork自原repo）

主目錄：https://gitee.com/futokorogin/h3-smolagents-recoverable-harness/tree/dev/src/smolagents/guarded_harness

運行、審計和測試結果地址：https://gitee.com/futokorogin/h3-smolagents-recoverable-harness/tree/dev/prd/evidence
