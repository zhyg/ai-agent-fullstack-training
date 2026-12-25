#!/usr/bin/env bash
# 用已打开飞书文档的浏览器会话保存 client_vars，并下载原图和附件。
# 会话必须已经打开目标文档。本脚本不打开页面，也不打印 Cookie。
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "用法：$0 <agent-browser 会话名> <输出目录>" >&2
  echo "先打开文档，再运行本脚本。输出目录会写入 client_vars.json、assets.json 和附件。" >&2
  exit 2
fi

session=$1
out_dir=$2
script_dir=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out_dir"

token=$(agent-browser --session "$session" get url | rg -o '/docx/([A-Za-z0-9]+)' -r '$1' | head -1)
if [[ -z "$token" ]]; then
  echo "当前页面不是飞书 docx。先在该会话打开文档，再重试。" >&2
  exit 1
fi

agent-browser --session "$session" eval --stdin >"$out_dir/client_vars.raw" <<EOF
(async () => {
  const response = await fetch("/space/api/docx/pages/client_vars?id=${token}", {credentials: "include"});
  return await response.text();
})()
EOF

python3 - "$out_dir/client_vars.raw" "$out_dir/client_vars.json" <<'PY'
import json, pathlib, sys
raw, dest = map(pathlib.Path, sys.argv[1:])
value = json.loads(raw.read_text())
if isinstance(value, str):
    value = json.loads(value)
if not isinstance(value, dict) or value.get("code") != 0:
    raise SystemExit(f"client_vars 失败：{json.dumps(value, ensure_ascii=False)[:300]}")
data = value["data"]
if data.get("has_more"):
    raise SystemExit("文档超过一页，本脚本还不能续取。不要用残缺响应生成作业。")
dest.write_text(json.dumps(value, ensure_ascii=False))
print(f"client_vars：{len(data['block_map'])} 个块")
PY

python3 "$script_dir/feishu_docx.py" convert "$out_dir/client_vars.json" \
  --out-dir "$out_dir/preview" \
  --source-url "https://geekbang.feishu.cn/docx/${token}" \
  --force >/dev/null
cp "$out_dir/preview/feishu-assets.json" "$out_dir/assets.json"

python3 - "$out_dir/assets.json" >"$out_dir/downloads.js" <<'PY'
import json, pathlib, sys
assets = json.loads(pathlib.Path(sys.argv[1]).read_text())
lines = ["(async () => {", "  const jobs = " + json.dumps(assets, ensure_ascii=False) + ";", "  const saved = [];"]
lines += [
    "  for (const job of jobs) {",
    "    if (job.kind === 'sheet') { saved.push({kind: 'sheet', token: job.token, skipped: true}); continue; }",
    "    const mount = job.kind === 'image' ? 'docx_image' : 'docx_file';",
    "    const url = job.kind === 'whiteboard'",
    "      ? `/space/api/file/f/cdp-whiteboard-${job.token}~noop/`",
    "      : `/space/api/box/stream/download/all/${job.token}/?mount_node_token=${job.mount_node_token}&mount_point=${mount}`;",
    "    const response = await fetch(url, {credentials: 'include'});",
    "    if (!response.ok) return JSON.stringify({error: response.status, token: job.token, mount});",
    "    const bytes = new Uint8Array(await response.arrayBuffer());",
    "    let binary = '';",
    "    for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));",
    "    saved.push({filename: job.filename, size: bytes.length, expected: job.size, b64: btoa(binary)});",
    "  }",
    "  return JSON.stringify(saved);",
    "})()",
]
print("\n".join(lines))
PY

if [[ $(python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1]))))' "$out_dir/assets.json") == 0 ]]; then
  echo "没有图片或附件"
  exit 0
fi

agent-browser --session "$session" eval --stdin <"$out_dir/downloads.js" >"$out_dir/downloads.raw"
python3 - "$out_dir/downloads.raw" "$out_dir" <<'PY'
import base64, json, pathlib, sys
raw, out_dir = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
value = json.loads(raw.read_text())
if isinstance(value, str):
    value = json.loads(value)
if isinstance(value, dict) and value.get("error"):
    raise SystemExit(f"附件下载失败：{value}。确认文档仍在该会话中打开。")
for item in value:
    if item.get("skipped"):
        print(f"嵌入表格未下载：{item.get('token')}")
        continue
    target = out_dir / pathlib.Path(item["filename"]).name
    target.write_bytes(base64.b64decode(item["b64"]))
    expected = item.get("expected")
    if expected is not None and target.stat().st_size != expected:
        raise SystemExit(f"{target.name} 大小 {target.stat().st_size}，文档记录 {expected}")
    print(f"{target.name} {target.stat().st_size}")
PY
