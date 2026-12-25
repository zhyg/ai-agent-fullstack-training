#!/usr/bin/env python3
"""把飞书 docx 的 client_vars 转成作业 Markdown，并核对没有丢字。

用法：
  python feishu_docx.py convert client_vars.json --out-dir hw-guide/week06 --source-url URL
  python feishu_docx.py check client_vars.json markdown.md

convert 读取浏览器保存的 client_vars（可以是接口 JSON，也可以是 eval 再包了一层的 JSON 字符串）。
它写出 Markdown、图片和附件清单。图片与附件的字节由下载步骤另存，本脚本不访问网络。
"""

import argparse
import json
import re
import sys
from pathlib import Path

TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{20,}$")
HEADING_LEVEL = {
    "heading1": 1,
    "heading2": 2,
    "heading3": 3,
    "heading4": 4,
    "heading5": 5,
    "heading6": 6,
    "heading7": 7,
    "heading8": 8,
    "heading9": 9,
}


def load_payload(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8")
    value = json.loads(raw)
    if isinstance(value, str):
        value = json.loads(value)
    if not isinstance(value, dict):
        raise SystemExit(f"{path} 不是 JSON 对象")
    data = value.get("data", value)
    document = data.get("document") if isinstance(data, dict) else None
    if isinstance(document, dict) and "block_map" in document:
        data = document
    if not isinstance(data, dict) or "block_map" not in data:
        raise SystemExit(f"{path} 没有 block_map。确认保存的是 client_vars 的完整响应。")
    if value.get("code") not in (None, 0):
        raise SystemExit(f"client_vars 返回 code={value.get('code')} msg={value.get('msg')}")
    return data


def plain_text(block: dict) -> str:
    text = (block.get("text") or {}).get("initialAttributedTexts", {}).get("text") or {}
    if not isinstance(text, dict):
        return ""
    return "".join(text[key] for key in sorted(text, key=int))


def formatted_text(block: dict, blocks: dict | None = None) -> str:
    text_node = block.get("text") or {}
    attributed = text_node.get("initialAttributedTexts") or {}
    pieces = attributed.get("text") or {}
    attribs = attributed.get("attribs") or {}
    pool = (text_node.get("apool") or {}).get("numToAttrib") or {}
    if not isinstance(pieces, dict):
        return ""
    groups = []

    def append(part: str, names: set) -> None:
        if not part:
            return
        formats = frozenset(names & {"bold", "italic", "strikethrough"})
        if groups and groups[-1][0] == formats:
            groups[-1][1].append(part)
        else:
            groups.append((formats, [part]))

    for key in sorted(pieces, key=int):
        segment = pieces[key]
        markup = attribs.get(key) if isinstance(attribs, dict) else None
        if not markup:
            append(segment, set())
            continue
        position = 0
        for match in re.finditer(r"((?:\*[0-9a-z]+)*)\+([0-9a-z]+)", markup):
            length = int(match.group(2), 36)
            part = segment[position:position + length]
            position += length
            names = set()
            embedded = []
            for number in re.findall(r"\*([0-9a-z]+)", match.group(1)):
                entry = pool.get(str(int(number, 36)))
                if not entry:
                    continue
                names.add(entry[0])
                if entry[0] == "inlineblock":
                    embedded.append(entry[1])
            if embedded:
                if blocks is None:
                    raise SystemExit("行内块需要 block_map 才能渲染")
                part = "".join(render_inline_block(blocks[block_id]["data"], block_id) for block_id in embedded)
            if "inlineCode" in names:
                part = f"`{part}`"
            append(part, names)
        append(segment[position:], set())

    rendered = []
    for formats, parts in groups:
        text = "".join(parts)
        if not formats or not text.strip():
            rendered.append(text)
            continue
        leading_length = len(text) - len(text.lstrip())
        trailing_start = len(text.rstrip())
        leading = text[:leading_length]
        core = text[leading_length:trailing_start]
        trailing = text[trailing_start:]
        if "bold" in formats:
            core = f"**{core}**"
        if "italic" in formats:
            core = f"*{core}*"
        if "strikethrough" in formats:
            core = f"~~{core}~~"
        rendered.append(leading + core + trailing)
    return "".join(rendered)


def markdown_table(rows: list[list[str]]) -> list[str]:
    width = len(rows[0])
    if any(len(row) != width for row in rows):
        raise SystemExit("表格各行列数不一致")
    escaped = [[cell.replace("|", "\\|") for cell in row] for row in rows]
    header = escaped[0]
    body = escaped[1:] or [[""] * width]
    return [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join("---" for _ in header) + " |",
        *["| " + " | ".join(row) + " |" for row in body],
    ]


def safe_name(name: str, token: str) -> str:
    cleaned = Path(name or "").name.strip() or token
    cleaned = cleaned.replace("/", "_").replace("\\", "_")
    if cleaned in {".", ".."} or "\x00" in cleaned:
        raise SystemExit(f"附件名不合法：{name!r}")
    return cleaned


def render_inline_block(block: dict, block_id: str) -> str:
    kind = block["type"]
    if kind == "file":
        file_info = block.get("file") or {}
        filename = safe_name(file_info.get("name"), file_info.get("token") or block_id)
        return f"[{filename}](./{filename})"
    raise SystemExit(f"未处理的行内块类型 {kind}（{block_id}）。先扩展脚本，不要手写内容。")


def structural_children(blocks: dict, block: dict) -> list[str]:
    """返回能确定顺序的子块。表格用 cell_set 按 rows_id、columns_id 定位单元格。"""
    kind = block["type"]
    if kind == "table":
        rows = block.get("rows_id") or []
        columns = block.get("columns_id") or []
        cells = block.get("cell_set") or {}
        if not rows or not columns or not isinstance(cells, dict):
            raise SystemExit("表格块缺少 rows_id、columns_id 或 cell_set，不能确认单元格顺序")
        ordered = []
        for row_id in rows:
            for column_id in columns:
                cell = cells.get(f"{row_id}{column_id}")
                block_id = cell.get("block_id") if isinstance(cell, dict) else None
                if not block_id or block_id not in blocks:
                    raise SystemExit(f"表格单元格 {row_id}{column_id} 没有对应块")
                if blocks[block_id]["data"]["type"] != "table_cell":
                    raise SystemExit(f"表格引用的 {block_id} 不是 table_cell")
                ordered.append(block_id)
        if len(ordered) != len(cells):
            raise SystemExit(f"表格 cell_set 有 {len(cells)} 项，行列只有 {len(ordered)} 格")
        return ordered
    if kind == "text":
        pool = ((block.get("text") or {}).get("apool") or {}).get("numToAttrib") or {}
        embedded = [entry[1] for entry in pool.values() if entry and entry[0] == "inlineblock"]
        for block_id in embedded:
            if block_id not in blocks:
                raise SystemExit(f"行内块 {block_id} 不在 block_map 里")
        return list(block.get("children") or []) + embedded
    return list(block.get("children") or [])


def walk(data: dict):
    blocks = data["block_map"]
    root = data.get("id") or next(bid for bid, block in blocks.items() if block["data"]["type"] == "page")
    page = blocks[root]["data"]
    if page["type"] != "page":
        raise SystemExit(f"根块 {root} 不是 page")

    def children(block_id):
        for child_id in structural_children(blocks, blocks[block_id]["data"]):
            yield child_id
            yield from children(child_id)

    ordered = [root, *children(root)]
    seen = set(ordered)
    missing = [bid for bid in blocks if bid not in seen]
    if missing:
        raise SystemExit(f"有 {len(missing)} 个块不在根块树里，不能确认顺序：{', '.join(missing[:5])}")
    if len(ordered) != len(seen):
        raise SystemExit("块树里有重复引用，不能确认每个块只出现一次")
    return root, page, ordered


def render(data: dict, source_url: str) -> tuple[str, list[dict]]:
    blocks = data["block_map"]
    root, page, ordered = walk(data)
    title = plain_text(page).strip()
    if not title:
        raise SystemExit("页面标题为空")
    lines = [f"# {title}", "", f"来源：{source_url}", ""]
    assets = []
    counters = {}
    heading_sequences = {}

    def record_file(block: dict, block_id: str) -> None:
        file_info = block.get("file") or {}
        token = file_info.get("token")
        if not token or not TOKEN_RE.fullmatch(token):
            raise SystemExit(f"文件块 {block_id} 没有合法 token")
        filename = safe_name(file_info.get("name"), token)
        assets.append({
            "kind": "file",
            "token": token,
            "filename": filename,
            "mount_node_token": block_id,
            "size": file_info.get("size"),
            "mime_type": file_info.get("mimeType"),
        })

    def emit(block_id, depth):
        block = blocks[block_id]["data"]
        kind = block["type"]
        if kind == "page":
            return
        if kind == "divider":
            return
        if kind == "view":
            for child_id in block.get("children") or []:
                emit(child_id, depth)
            return
        if kind == "file":
            record_file(block, block_id)
            return
        text = formatted_text(block, blocks)
        indent = "   " * depth
        if kind in HEADING_LEVEL:
            counters.clear()
            level = HEADING_LEVEL[kind]
            if block.get("seq_level") == "auto":
                for existing_level in list(heading_sequences):
                    if existing_level > level:
                        del heading_sequences[existing_level]
                sequence = block.get("seq")
                number = int(sequence) if str(sequence).isdigit() else heading_sequences.get(level, 0) + 1
                heading_sequences[level] = number
                text = f"{number}. {text}"
            else:
                heading_sequences.clear()
            lines.append(f"{'#' * level} {text}")
            lines.append("")
        elif kind == "text":
            if text:
                lines.append(text)
                lines.append("")
            for child_id in structural_children(blocks, block):
                if child_id not in (block.get("children") or []):
                    emit(child_id, depth)
        elif kind in {"ordered", "bullet"}:
            counters[depth] = counters.get(depth, 0) + 1 if kind == "ordered" else 0
            marker = f"{counters[depth]}." if kind == "ordered" else "-"
            lines.append(f"{indent}{marker} {text}")
            for child_id in block.get("children") or []:
                emit(child_id, depth + 1)
        elif kind == "quote_container":
            for child_id in block.get("children") or []:
                quote = formatted_text(blocks[child_id]["data"], blocks)
                if quote:
                    lines.append(f"> {quote}")
            lines.append("")
        elif kind == "code":
            language = (block.get("language") or "").lower()
            fence = "shell" if language in {"shell", "bash", "sh"} else language
            lines.extend([f"```{fence}", plain_text(block), "```", ""])
        elif kind == "image":
            image = block.get("image") or {}
            token = image.get("token")
            if not token or not TOKEN_RE.fullmatch(token):
                raise SystemExit(f"图片块 {block_id} 没有合法 token")
            filename = safe_name(image.get("name") or "image.png", token)
            assets.append({
                "kind": "image",
                "token": token,
                "filename": filename,
                "mount_node_token": block_id,
                "size": image.get("size"),
                "width": image.get("width"),
                "height": image.get("height"),
                "mime_type": image.get("mimeType"),
            })
            lines.append(f"![{filename}](./{filename})")
            lines.append("")
        elif kind == "sheet":
            token = block.get("token") or ""
            if not TOKEN_RE.fullmatch(token):
                raise SystemExit(f"表格块 {block_id} 没有合法 token")
            assets.append({"kind": "sheet", "token": token, "block_id": block_id, "filename": None})
            lines.append(f"> 嵌入表格未下载（token：{token}）。飞书表格使用另一套接口，本技能不猜测单元格内容。")
            lines.append("")
        elif kind == "whiteboard":
            token = block.get("token") or ""
            if not TOKEN_RE.fullmatch(token):
                raise SystemExit(f"画板块 {block_id} 没有合法 token")
            filename = f"whiteboard-{token}.jpg"
            assets.append({
                "kind": "whiteboard",
                "token": token,
                "filename": filename,
                "mount_node_token": block_id,
                "size": None,
                "mime_type": "image/jpeg",
            })
            lines.append(f"![嵌入画板](./{filename})")
            lines.append("")
        elif kind == "table":
            rows = block.get("rows_id") or []
            columns = block.get("columns_id") or []
            cells = block.get("cell_set") or {}
            rendered_rows = []
            for row_id in rows:
                rendered_cells = []
                for column_id in columns:
                    cell_id = cells[f"{row_id}{column_id}"]["block_id"]
                    cell = blocks[cell_id]["data"]
                    parts = []
                    for child_id in cell.get("children") or []:
                        child = blocks[child_id]["data"]
                        if child["type"] != "text":
                            raise SystemExit(f"单元格 {cell_id} 含有未处理的 {child['type']}，先扩展脚本")
                        parts.append(formatted_text(child, blocks).replace("\n", " "))
                    rendered_cells.append(" ".join(part for part in parts if part).strip())
                rendered_rows.append(rendered_cells)
            lines.extend(markdown_table(rendered_rows))
            lines.append("")
        elif kind == "table_cell":
            return
        elif kind == "isv":
            chart = (block.get("data") or {}).get("data")
            view = (block.get("data") or {}).get("view")
            if view != "chart" or not isinstance(chart, str) or not chart.strip():
                raise SystemExit(f"未处理的嵌入块 {block_id}（view={view!r}）。先扩展脚本，不要手写内容。")
            lines.extend(["```mermaid", chart.strip(), "```", ""])
        else:
            raise SystemExit(f"未处理的块类型 {kind}（{block_id}）。先扩展 scripts/feishu_docx.py，不要手写 Markdown。")

    for block_id in page.get("children") or []:
        if blocks[block_id]["data"]["type"] not in {"ordered", "bullet"}:
            counters.clear()
        emit(block_id, 0)

    markdown = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip() + "\n"
    names = [item["filename"] for item in assets if item["filename"] is not None]
    if len(names) != len(set(names)):
        raise SystemExit(f"附件文件名重复：{names}")
    return markdown, assets


def block_units(data: dict) -> list[str]:
    blocks = data["block_map"]
    _, _, ordered = walk(data)
    units = []
    for block_id in ordered:
        block = blocks[block_id]["data"]
        if block["type"] in {"image", "file", "divider", "view", "page", "table", "table_cell", "isv"}:
            continue
        text = re.sub(r"[\s*`~]+", "", plain_text(block))
        if text:
            units.append(text)
    return units


def check(data: dict, markdown: str) -> None:
    actual = re.sub(r"[\s*`~]+", "", markdown)
    position = 0
    count = 0
    for unit in block_units(data):
        found = actual.find(unit, position)
        if found < 0:
            raise SystemExit(f"Markdown 缺少源块文字：{unit[:40]}")
        position = found + len(unit)
        count += len(unit)
    print(f"核对通过：{count} 个非空白字符按源块顺序都在 Markdown 中")


def convert(args) -> None:
    data = load_payload(args.input)
    if data.get("has_more"):
        raise SystemExit("client_vars 的 has_more 为 true，这一页不是完整文档。先按 next_cursors 续取后再转换。")
    markdown, assets = render(data, args.source_url)
    out_dir = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    title = plain_text(data["block_map"][data["id"]]["data"]).strip()
    markdown_path = out_dir / f"{title}.md"
    if markdown_path.exists() and not args.force:
        raise SystemExit(f"{markdown_path} 已存在。确认要覆盖时加 --force。")
    markdown_path.write_text(markdown, encoding="utf-8")
    manifest = out_dir / "feishu-assets.json"
    manifest.write_text(json.dumps(assets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    check(data, markdown)
    print(markdown_path)
    print(manifest)
    print(f"待下载附件：{len(assets)}")


def verify(args) -> None:
    check(load_payload(args.input), args.markdown.read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    convert_parser = commands.add_parser("convert", help="把 client_vars 转成 Markdown 和附件清单")
    convert_parser.add_argument("input", type=Path)
    convert_parser.add_argument("--out-dir", type=Path, required=True)
    convert_parser.add_argument("--source-url", required=True)
    convert_parser.add_argument("--force", action="store_true")
    convert_parser.set_defaults(func=convert)
    check_parser = commands.add_parser("check", help="核对已有 Markdown 是否覆盖源块文字")
    check_parser.add_argument("input", type=Path)
    check_parser.add_argument("markdown", type=Path)
    check_parser.set_defaults(func=verify)
    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
