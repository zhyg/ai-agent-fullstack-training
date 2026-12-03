#!/usr/bin/env python3
"""将 Pi Agent JSONL 事件流转换为脱敏后的标准 TraceSession JSON。

用法示例:
    python3 scripts/convert_pi_trace.py sample-data/pi-session-sample.jsonl \
        --output sample-data/converted-trace.json --title "Pi 会话轨迹" --anonymize-paths
"""

from __future__ import annotations

import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SENSITIVE_KEY_RE = re.compile(
    r"^(api[_-]?key|authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|"
    r"auth[_-]?token|bearer[_-]?token|secret|client[_-]?secret|password|passwd|"
    r"cookie|set-cookie|x-api-key|private[_-]?key)$",
    re.IGNORECASE,
)

SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bBearer\s+[A-Za-z0-9._~+/-]{8,}=*", re.IGNORECASE), "Bearer [REDACTED]"),
    (re.compile(r"\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{12,}"), "[REDACTED]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}"), "[REDACTED]"),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{20,}"), "[REDACTED]"),
    (
        re.compile(
            r'((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret|password)\s*[:=]\s*["\']?)([^\s"\',;}\]]{6,})',
            re.IGNORECASE,
        ),
        r"\1[REDACTED]",
    ),
]

HOME_PATH_RE = re.compile(r"(?:/Users/[^/\s\"'<>]+|/home/[^/\s\"'<>]+|C:\\Users\\[^\\\s\"'<>]+)")


def redact_text(text: str, anonymize_paths: bool = False) -> str:
    result = text
    for pattern, replacement in SECRET_PATTERNS:
        result = pattern.sub(replacement, result)
    if anonymize_paths:
        result = HOME_PATH_RE.sub("/workspace", result)
    return result


def redact_data(value: Any, anonymize_paths: bool = False) -> Any:
    if isinstance(value, str):
        return redact_text(value, anonymize_paths)
    if isinstance(value, list):
        return [redact_data(item, anonymize_paths) for item in value]
    if isinstance(value, dict):
        output: dict[str, Any] = {}
        for k, v in value.items():
            if SENSITIVE_KEY_RE.match(str(k)):
                output[k] = "" if v == "" else (None if v is None else "[REDACTED]")
            else:
                output[k] = redact_data(v, anonymize_paths)
        return output
    return value


def parse_timestamp_ms(record: dict[str, Any]) -> int | None:
    payload = record.get("payload") if isinstance(record.get("payload"), dict) else record
    message = record.get("message") or payload.get("message")
    candidates = [
        record.get("timestamp"),
        record.get("ts"),
        record.get("created_at"),
        payload.get("timestamp"),
        message.get("timestamp") if isinstance(message, dict) else None,
    ]
    for val in candidates:
        if isinstance(val, (int, float)):
            if val > 1e11:
                return int(val)
            if val > 1e9:
                return int(val * 1000)
        if isinstance(val, str) and val.strip():
            try:
                dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                return int(dt.timestamp() * 1000)
            except ValueError:
                pass
    return None


def extract_text_from_content(content: Any) -> str:
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts = [
            part["text"]
            for part in content
            if isinstance(part, dict) and part.get("type") == "text" and isinstance(part.get("text"), str)
        ]
        return "\n".join(parts).strip()
    return ""


def compact(value: Any, limit: int = 70) -> str:
    if value is None:
        return ""
    if isinstance(value, dict) and isinstance(value.get("content"), list):
        extracted = extract_text_from_content(value["content"])
        if extracted:
            value = extracted
    elif isinstance(value, list):
        extracted = extract_text_from_content(value)
        if extracted:
            value = extracted
    if isinstance(value, str):
        text = " ".join(value.split())
    else:
        text = json.dumps(value, ensure_ascii=False)
    return text if len(text) <= limit else text[: limit - 1] + "…"


def convert_pi_events(
    events: list[dict[str, Any]],
    title: str = "Pi Agent 会话轨迹",
    anonymize_paths: bool = False,
) -> dict[str, Any]:
    spans: list[dict[str, Any]] = []
    warnings: list[str] = []
    fallback_clock = int(datetime(2026, 10, 7, 0, 0, 0, tzinfo=timezone.utc).timestamp() * 1000)

    for rec in events:
        ts = parse_timestamp_ms(rec)
        if ts is not None:
            fallback_clock = ts
            break

    def resolve_ts(rec: dict[str, Any], step: int = 20) -> int:
        nonlocal fallback_clock
        ts = parse_timestamp_ms(rec)
        if ts is not None:
            fallback_clock = max(fallback_clock, ts)
            return ts
        fallback_clock += step
        return fallback_clock

    turn = 0
    step_in_turn = 0
    req_seq = 0
    last_model_id: str | None = None
    detected_model: str | None = None
    active_model: dict[str, Any] | None = None
    active_tools: dict[str, dict[str, Any]] = {}
    completed_tools: dict[str, dict[str, Any]] = {}
    counter = 0

    def next_id(prefix: str) -> str:
        nonlocal counter
        counter += 1
        return f"{prefix}-{counter}"

    for rec in events:
        kind = str(rec.get("event_type") or rec.get("type") or "").removeprefix("pi.")
        payload = rec.get("payload") if isinstance(rec.get("payload"), dict) else rec

        if kind == "session":
            ts = parse_timestamp_ms(rec)
            if ts is not None:
                fallback_clock = max(fallback_clock, ts)
        elif kind == "turn_start":
            turn += 1
            step_in_turn = 0
            last_model_id = None
            ts = parse_timestamp_ms(rec)
            if ts is not None:
                fallback_clock = max(fallback_clock, ts)
        elif kind == "message_start":
            msg = rec.get("message") or payload.get("message") or {}
            role = msg.get("role") or payload.get("role")
            if turn == 0:
                turn = 1
            if role == "user":
                ts = resolve_ts(rec, 15)
                step_in_turn += 1
                text = extract_text_from_content(msg.get("content")) or compact(msg.get("content"), 120)
                spans.append(
                    {
                        "id": next_id("input"),
                        "turnIndex": turn,
                        "stepIndex": step_in_turn,
                        "type": "input",
                        "name": "user_input",
                        "status": "completed",
                        "startTimeMs": ts,
                        "endTimeMs": ts + 10,
                        "durationMs": 10,
                        "summary": compact(text, 120) or "(用户输入)",
                        "input": text,
                    }
                )
            elif role == "assistant":
                ts = resolve_ts(rec, 30)
                step_in_turn += 1
                req_seq += 1
                active_model = {
                    "id": next_id("model"),
                    "turnIndex": turn,
                    "stepIndex": step_in_turn,
                    "requestSeq": req_seq,
                    "startTimeMs": ts,
                    "firstUpdateMs": None,
                }
        elif kind == "message_update" and active_model is not None:
            ts = parse_timestamp_ms(rec)
            if ts is not None:
                fallback_clock = max(fallback_clock, ts)
                if active_model["firstUpdateMs"] is None:
                    active_model["firstUpdateMs"] = ts
        elif kind == "message_end":
            msg = rec.get("message") or payload.get("message") or {}
            role = msg.get("role") or payload.get("role")
            if role == "toolResult":
                call_id = str(msg.get("toolCallId") or payload.get("toolCallId") or "")
                tool_span = completed_tools.get(call_id)
                end_ts = parse_timestamp_ms(rec)
                reported_dur = msg.get("durationMs")
                if tool_span is not None and end_ts is not None:
                    dur = (
                        int(round(reported_dur))
                        if isinstance(reported_dur, (int, float)) and reported_dur >= 0
                        else max(0, end_ts - tool_span["startTimeMs"])
                    )
                    tool_span["endTimeMs"] = end_ts
                    tool_span["durationMs"] = dur
                    tool_span["startTimeMs"] = max(0, end_ts - dur)
                    fallback_clock = max(fallback_clock, end_ts)
                continue

            if role == "assistant":
                if turn == 0:
                    turn = 1
                ts = resolve_ts(rec, 100)
                start_ms = active_model["startTimeMs"] if active_model else ts
                reported_dur = msg.get("durationMs")
                if isinstance(reported_dur, (int, float)) and reported_dur >= 0:
                    duration_ms = int(round(reported_dur))
                    end_ms = start_ms + duration_ms
                else:
                    end_ms = max(start_ms, ts)
                    duration_ms = end_ms - start_ms
                fallback_clock = max(fallback_clock, end_ms)

                ttft_ms = (
                    max(0, active_model["firstUpdateMs"] - start_ms)
                    if active_model and active_model["firstUpdateMs"] is not None
                    else None
                )
                model_name = str(msg.get("model") or "assistant")
                if model_name != "assistant":
                    detected_model = model_name
                content = msg.get("content")
                text = extract_text_from_content(content)
                thinking_parts: list[str] = []
                has_tool_calls = False
                if isinstance(content, list):
                    for part in content:
                        if not isinstance(part, dict):
                            continue
                        if part.get("type") in ("thinking", "reasoning"):
                            thinking_parts.append(str(part.get("thinking") or part.get("text") or ""))
                        elif part.get("type") in ("toolCall", "tool_use"):
                            has_tool_calls = True
                thinking = "\n".join(thinking_parts).strip()
                usage = msg.get("usage") if isinstance(msg.get("usage"), dict) else {}
                stop_reason = str(msg.get("stopReason") or "")
                status = "error" if stop_reason == "error" else ("aborted" if stop_reason == "aborted" else "completed")
                span_id = active_model["id"] if active_model else next_id("model")
                spans.append(
                    {
                        "id": span_id,
                        "requestSeq": active_model["requestSeq"] if active_model else (req_seq + 1),
                        "turnIndex": active_model["turnIndex"] if active_model else turn,
                        "stepIndex": active_model["stepIndex"] if active_model else (step_in_turn + 1),
                        "type": "model",
                        "name": model_name,
                        "status": status,
                        "startTimeMs": start_ms,
                        "endTimeMs": end_ms,
                        "durationMs": duration_ms,
                        "summary": compact(text, 120)
                        or compact(thinking, 120)
                        or ("(仅工具调用)" if has_tool_calls else ("(模型调用失败)" if status == "error" else "(空响应)")),
                        "thinking": thinking or None,
                        "output": text or content,
                        "errorMessage": msg.get("errorMessage") if status == "error" else None,
                        "metrics": {
                            "inputTokens": usage.get("input"),
                            "outputTokens": usage.get("output"),
                            "totalTokens": usage.get("totalTokens"),
                            "ttftMs": ttft_ms,
                        },
                    }
                )
                last_model_id = span_id
                active_model = None
        elif kind == "tool_execution_start":
            if turn == 0:
                turn = 1
            real_ts = parse_timestamp_ms(rec)
            ts = real_ts if real_ts is not None else fallback_clock + 5
            if real_ts is not None:
                fallback_clock = max(fallback_clock, real_ts)
            step_in_turn += 1
            call_id = str(payload.get("toolCallId") or payload.get("tool_call_id") or next_id("call"))
            active_tools[call_id] = {
                "id": next_id("tool"),
                "toolCallId": call_id,
                "toolName": str(payload.get("toolName") or payload.get("tool_name") or "tool"),
                "args": payload.get("args"),
                "parentId": last_model_id,
                "turnIndex": turn,
                "stepIndex": step_in_turn,
                "startTimeMs": ts,
            }
        elif kind == "tool_execution_end":
            real_ts = parse_timestamp_ms(rec)
            call_id = str(payload.get("toolCallId") or payload.get("tool_call_id") or "")
            active = active_tools.pop(call_id, None)
            if active is None:
                warnings.append(f"缺少开始事件的工具调用：{call_id}")
                continue
            end_ms = max(active["startTimeMs"], real_ts) if real_ts is not None else active["startTimeMs"] + 10
            fallback_clock = max(fallback_clock, end_ms)
            is_error = payload.get("isError") is True or payload.get("is_error") is True
            result = payload.get("result")
            span = {
                "id": active["id"],
                "parentId": active["parentId"],
                "turnIndex": active["turnIndex"],
                "stepIndex": active["stepIndex"],
                "type": "tool",
                "name": active["toolName"],
                "status": "error" if is_error else "completed",
                "startTimeMs": active["startTimeMs"],
                "endTimeMs": end_ms,
                "durationMs": end_ms - active["startTimeMs"],
                "summary": f"{active['toolName']} {compact(active['args'], 55)} -> {compact(result, 70)}",
                "input": active["args"],
                "output": result,
                "errorMessage": compact(result, 200) if is_error else None,
            }
            spans.append(span)
            completed_tools[call_id] = span

    spans.sort(key=lambda s: (s["startTimeMs"], s["turnIndex"], s["stepIndex"]))
    started = min((s["startTimeMs"] for s in spans), default=0)
    ended = max((s["endTimeMs"] for s in spans), default=0)
    turns = len({s["turnIndex"] for s in spans if s["turnIndex"] > 0})

    result = {
        "sessionId": "pi-converted-session",
        "title": title,
        "agent": "pi",
        "model": detected_model,
        "startedAtMs": started,
        "endedAtMs": ended,
        "totalDurationMs": max(0, ended - started),
        "turnCount": turns,
        "spans": spans,
        "warnings": warnings or None,
    }
    return redact_data(result, anonymize_paths=anonymize_paths)


def main() -> None:
    parser = argparse.ArgumentParser(description="将 Pi JSONL 日志转换为标准脱敏 Trace JSON")
    parser.add_argument("input", type=Path, help="输入 JSONL 文件路径")
    parser.add_argument("--output", "-o", type=Path, required=True, help="输出 JSON 文件路径")
    parser.add_argument("--title", default="Pi Agent 会话轨迹", help="会话标题")
    parser.add_argument("--anonymize-paths", action="store_true", help="将本机用户路径脱敏为 /workspace")
    args = parser.parse_args()

    events = [
        json.loads(line)
        for line in args.input.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    trace = convert_pi_events(events, title=args.title, anonymize_paths=args.anonymize_paths)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(trace, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已导出 {len(trace['spans'])} 条调用记录 -> {args.output}")


if __name__ == "__main__":
    main()
