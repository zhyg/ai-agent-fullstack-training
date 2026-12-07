---
name: downloading-feishu-homework
description: 从飞书文档下载训练营作业题目到 hw-guide。用户给出飞书 docx 链接，或要求下载作业、作业题目、参考图、题目附件时使用。不用于获取学员提交列表、批改作业或回填成绩。
---

# 从飞书下载作业题目

作业题目在飞书 docx 里。用浏览器打开文档后的访客会话取正文和原文件，再运行 `scripts/feishu_docx.py` 生成 Markdown。不要用 `read_web_page`、`curl` 或飞书导出工具代替：不带这个会话会返回 Login Required，页面正文也会被截断。

这和 `grading-homework` 取学员提交列表是两件事。本技能不使用 `GEEKBANG_COOKIE`，也不写入 `homework/`。

## 输入

用户给出 `https://<租户>.feishu.cn/docx/<token>`，以及目标目录，例如 `hw-guide/week06`。没有目标目录时先问，不根据周次猜测。

## 1. 打开文档

```bash
export AGENT_BROWSER_SESSION="$(agent-browser session id --scope worktree --prefix feishu-hw)"
agent-browser --session "$AGENT_BROWSER_SESSION" open "<文档 URL>"
agent-browser --session "$AGENT_BROWSER_SESSION" get url
```

`open` 落到 `about:blank` 时，用同一 URL 再打开一次。页面经过登录页后回到文档即可，不需要飞书账号。`get url` 仍不是这篇 docx 时停止，不要换接口猜测。

## 2. 保存正文、原图和附件

运行 `scripts/fetch_feishu_docx.sh <会话名> <暂存目录>`。暂存目录放在 `.amp/in/orb-backup/`，不放进仓库。

脚本在已打开的页面里请求 `/space/api/docx/pages/client_vars`，再按清单下载图片和附件的原文件。下载地址是页面同源的 `/space/api/box/stream/download/all/<token>/`，图片的 `mount_point` 是 `docx_image`，附件是 `docx_file`。用封面预览地址会拿到缩小图，不能代替原图。

脚本核对每个文件的字节数与文档记录一致。`has_more` 为 true 时它会退出；这表示正文不完整，不要用残缺响应生成作业。

完成后关闭浏览器会话。

## 3. 生成作业文件

运行：

```bash
python3 .agents/skills/downloading-feishu-homework/scripts/feishu_docx.py convert <暂存目录>/client_vars.json --out-dir <目标目录> --source-url <文档 URL>
```

脚本用文档标题作为 `<标题>.md`，标题下写来源 URL。有序列表、嵌套列表、行内代码和加粗由脚本处理。图片和附件用文档里的原文件名链接到同目录。

把暂存目录里的图片、附件和 Markdown 放进目标目录。`feishu-assets.json` 只留在暂存目录。目标 Markdown 已存在时脚本拒绝覆盖；确认是同一次下载的重跑再加 `--force`。

嵌入表格不是图片或附件。脚本会在 Markdown 标出表格 token，并在终端写“嵌入表格未下载”。交付时说明这一段没有单元格内容，不根据页面截图手写表格。

## 4. 核对

`convert` 成功时会打印按源块顺序核对过的字符数。之后用同一暂存响应再跑一次：

```bash
python3 .agents/skills/downloading-feishu-homework/scripts/feishu_docx.py check <暂存目录>/client_vars.json <目标目录>/<标题>.md
```

核对失败时改脚本，不手工补 Markdown。图片用 `identify` 核对宽高和文档记录一致。

遇到脚本不认识的块类型时，它会退出并写出类型。先扩展 `scripts/feishu_docx.py` 并用已保存的响应复跑，再交付。

文档表格的单元格不在 `children` 里，顺序由 `rows_id`、`columns_id` 和 `cell_set` 决定。流程图是 `isv` 块，源码在 `data.data`。附件可以嵌在文字的 `inlineblock` 里，不在页面的 `children` 里；下载时 `mount_node_token` 用文件块自己的 id。这三种都由 `scripts/feishu_docx.py` 渲染和列入清单，不手写。
