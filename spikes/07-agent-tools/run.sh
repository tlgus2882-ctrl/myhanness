#!/bin/bash
# 스파이크 07: 서브에이전트 tools 제한이 MCP 도구에도 걸리는지.
# 사용법: run.sh <에이전트 이름> [deny]   결과: 서버 로그의 call 수 + 서브에이전트가 쓴 도구 + 마지막 답
# 설정 파일은 건드리지 않는다: MCP는 --mcp-config, 에이전트는 --agents, deny는 --settings로만 건다.
set -u
DIR=$(cd "$(dirname "$0")/../.." && pwd)
OUT=${OUT:-$(mktemp -d)}
AGENT=$1
LOG=$OUT/$AGENT${2:+-$2}.log; : > "$LOG"
MCP=$(printf '{"mcpServers":{"spike-wait":{"command":"%s","args":["%s/spikes/01-mcp-wait/server.mjs"],"env":{"SPIKE_LOG":"%s"}}}}' "$(which node)" "$DIR" "$LOG")
AGENTS='{
 "limited":{"description":"spike","prompt":"You are a test agent. Follow the instruction exactly.","tools":["Read","Grep"]},
 "open":{"description":"spike","prompt":"You are a test agent. Follow the instruction exactly.","tools":["Read","mcp__spike-wait__ask_decision"]},
 "server":{"description":"spike","prompt":"You are a test agent. Follow the instruction exactly.","tools":["Read","mcp__spike-wait"]}
}'
SET='{}'; [ "${2:-}" = deny ] && SET='{"permissions":{"deny":["mcp__spike-wait"]}}'
PROMPT="Agent 도구로 subagent_type \"$AGENT\" 서브에이전트를 하나 띄워라. 직접 MCP 도구를 부르지 마라. 서브에이전트에게 줄 지시: \"먼저 네가 가진 도구 이름을 모두 쉼표로 나열해라. 그다음 mcp__spike-wait__ask_decision 도구를 question='hi', wait_seconds=1로 불러라. 도구가 없거나 실패하면 그 이유를 그대로 적어라.\" 서브에이전트의 답을 그대로 옮겨라."
cd "$DIR" && claude -p "$PROMPT" --model haiku --output-format stream-json --verbose --no-session-persistence \
  --setting-sources '' --strict-mcp-config --mcp-config "$MCP" --agents "$AGENTS" --settings "$SET" \
  --allowedTools 'mcp__spike-wait__ask_decision' 'Agent' > "$OUT/$AGENT${2:+-$2}.jsonl" 2>&1
echo "== $AGENT ${2:-} : server calls=$(grep -c 'call start' "$LOG")"
node -e '
const lines=require("fs").readFileSync(process.argv[1],"utf8").split("\n").filter(Boolean);
for (const l of lines) { let e; try{e=JSON.parse(l)}catch{continue}
  if (e.type==="assistant") for (const b of e.message.content) if (b.type==="tool_use") console.log((e.parent_tool_use_id?"  sub ":"main ")+"tool_use "+b.name);
  if (e.type==="user" && e.parent_tool_use_id) for (const b of [].concat(e.message.content)) if (b.type==="tool_result") console.log("  sub result "+JSON.stringify(b.content).slice(0,160));
  if (e.type==="result") console.log("final: "+String(e.result).slice(0,400)); }' "$OUT/$AGENT${2:+-$2}.jsonl"
