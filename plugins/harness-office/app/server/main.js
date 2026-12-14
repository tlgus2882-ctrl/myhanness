import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { appendFile, mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { spawn } from "node:child_process";
// src/domain/guard.ts
function normalize(path) {
	const p = path.replace(/\\/g, "/");
	if (p.startsWith("/") || /^[a-zA-Z]:/.test(p)) throw new Error(`절대 경로는 쓸 수 없습니다: ${path}`);
	const out = [];
	for (const seg of p.split("/")) {
		if (seg === "" || seg === ".") continue;
		if (seg === "..") {
			if (!out.pop()) throw new Error(`프로젝트 밖 경로는 쓸 수 없습니다: ${path}`);
		} else out.push(seg);
	}
	return out;
}
function assertWritable(path) {
	const segs = normalize(path).map((s) => s.toLowerCase());
	const [a, b] = segs;
	const isEnv = segs.some((s) => s.startsWith(".env") && s !== ".env.example");
	if (a === ".github" && b === "workflows" || a === "secrets" || isEnv) throw new Error(`쓰기 금지 경로입니다: ${path}`);
}
var CONTEXT7_PATCHED_AFTER = [
	2,
	1,
	2
];
function checkInstall(tool, version) {
	if (tool.id !== "context7") return { ok: true };
	const m = /^[vV]?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/.exec((version ?? "").trim());
	if (!m) return {
		ok: false,
		reason: `Context7 버전을 확인할 수 없어 설치하지 않습니다 (${version || "없음"})`
	};
	const v = [
		m[1],
		m[2],
		m[3]
	].map((x) => Number(x ?? 0));
	for (let i = 0; i < 3; i++) {
		const d = v[i] - CONTEXT7_PATCHED_AFTER[i];
		if (d > 0) return { ok: true };
		if (d < 0) break;
	}
	return {
		ok: false,
		reason: `Context7 ${version} 이하는 CVE-2026-75130 취약 버전이라 설치할 수 없습니다 (2.1.3 이상 필요)`
	};
}
// src/domain/pinnedVersion.ts
/** 설치 명령에서 고정된 패키지 버전을 읽는다. 옵션(-로 시작)은 보지 않고, @가 맨 앞이 아닌 마지막 인자의 마지막 @ 뒤가 버전이다. */
function pinnedVersion(argv) {
	const pkg = argv.filter((a) => !a.startsWith("-") && a.lastIndexOf("@") > 0).at(-1);
	return pkg?.slice(pkg.lastIndexOf("@") + 1);
}
// src/domain/installRisks.ts
var CASK = "종류: 앱(brew cask) — 앱을 설치하고 설치 스크립트가 관리자 권한을 요청할 수 있어요";
/** 설치 명령(argv)이 컴퓨터에 하는 일 중 위험·종류 줄. 받는 직원 줄은 상태가 필요해서 OfficeCore가 붙인다. */
function installRisks(argv, via) {
	if (via === "mcp") {
		const sep = argv.indexOf("--"), head = sep < 0 ? argv : argv.slice(0, sep);
		const t = head.findIndex((a) => a === "-t" || a === "--transport");
		const transport = t < 0 ? void 0 : head[t + 1];
		const out = [];
		const pos = [];
		for (let i = 3; i < head.length; i++) if (/^(-t|--transport|-s|--scope)$/.test(head[i])) i++;
		else if (!head[i].startsWith("-")) pos.push(head[i]);
		const program = transport === "http" || transport === "sse" ? [] : [...pos.slice(1), ...sep < 0 ? [] : argv.slice(sep + 1)];
		if (program.length) out.push(`⚠ Claude를 실행할 때마다 이 프로그램이 함께 떠요: ${program.join(" ")}`);
		if (transport === "http" || transport === "sse") {
			let host = "알 수 없음";
			try {
				host = new URL(argv.find((a) => /^https?:\/\//.test(a)) ?? "").host || host;
			} catch {}
			out.push(`외부 서버: ${host}`, "설치 뒤 로그인(인증)이 필요할 수 있어요");
		}
		return [...out, "바뀌는 것: ~/.claude.json의 이 프로젝트 항목에 MCP 서버를 더해요"];
	}
	const [mgr, , ...rest] = argv, pkg = rest.find((a) => !a.startsWith("-")) ?? "";
	if (mgr === "brew") {
		const parts = pkg.split("/");
		if (parts.length === 3) return [`⚠ 제3자 저장소(${parts[0]}/${parts[1]})를 자동으로 추가해요. 그 저장소의 설치 코드가 이 컴퓨터에서 실행돼요`, ...rest.includes("--cask") ? [CASK] : []];
		return [rest.includes("--cask") ? CASK : "종류: 명령줄 도구(brew)"];
	}
	if (mgr === "pipx") return ["종류: 명령줄 도구(pipx)"];
	return ["⚠ 패키지의 설치 스크립트(postinstall 등)가 이 컴퓨터에서 실행될 수 있어요"];
}
/** 이름이 달라도 @upstash/context7-mcp 패키지를 쓰면 Context7 CVE 규칙을 적용한다. */
function context7Check(argv) {
	return argv.map((a) => a.replace(/^--?[\w-]+=/, "").replace(/^npm:/, "")).filter((a) => a !== "context7-mcp" && a.includes("context7-mcp")).map((p) => checkInstall({ id: "context7" }, pinnedVersion([p]))).find((r) => !r.ok) ?? { ok: true };
}
// src/domain/allowlist.ts
var cli = (id, name, category, home) => ({
	id,
	name,
	category,
	home,
	install: {
		via: "cli",
		argv: [
			"brew",
			"install",
			id === "github" ? "gh" : id
		]
	}
});
var mcp = (id, name, category, home, rest) => ({
	id,
	name,
	category,
	home,
	install: {
		via: "mcp",
		argv: [
			"claude",
			"mcp",
			"add",
			"--scope",
			"local",
			...rest
		]
	}
});
var ALLOWLIST = [
	cli("github", "GitHub", "code", "teamA"),
	cli("vercel", "Vercel", "deploy", "server"),
	cli("supabase", "Supabase", "db", "data"),
	{
		id: "notion",
		name: "Notion",
		category: "docs",
		home: "ceo",
		install: {
			via: "mcp",
			argv: [
				"claude",
				"mcp",
				"add",
				"--transport",
				"http",
				"--scope",
				"local",
				"notion",
				"https://mcp.notion.com/mcp"
			]
		}
	},
	mcp("slack", "Slack", "chat", "ceo", [
		"--transport",
		"http",
		"slack",
		"https://mcp.slack.com/mcp"
	]),
	mcp("context7", "Context7", "docs", "advice", [
		"context7",
		"--",
		"npx",
		"-y",
		"@upstash/context7-mcp@4.9.8"
	]),
	mcp("serena", "Serena", "code", "teamA", [
		"serena",
		"--",
		"uvx",
		"--from",
		"git+https://github.com/oraios/serena@v2.1.0",
		"serena",
		"start-mcp-server"
	])
];
// src/domain/decision.ts
function createDecision(input) {
	const { cards } = input;
	if (input.open ? cards.length !== 0 : cards.length < 2 || cards.length > 4) throw new Error("카드는 2~4장이어야 합니다(열린 질문은 0장)");
	if (new Set(cards.map((c) => c.id)).size !== cards.length) throw new Error("카드 id가 중복되었습니다");
	if (input.risky && cards.some((c) => c.recommended)) throw new Error("위험한 결재에는 추천 표시를 붙일 수 없습니다");
	return {
		...input,
		cards: cards.map((c) => ({ ...c })),
		status: "open",
		movedToChat: false
	};
}
function answerDecision(d, cardId, via) {
	if (!d.cards.some((c) => c.id === cardId)) throw new Error(`없는 카드입니다: ${cardId}`);
	if (d.status === "answered") return {
		decision: { ...d },
		accepted: false
	};
	return {
		decision: {
			...d,
			status: "answered",
			answer: {
				cardId,
				via
			}
		},
		accepted: true
	};
}
function timeOut(d) {
	return d.status === "answered" ? { ...d } : {
		...d,
		movedToChat: true
	};
}
function answerText(d, text, via) {
	const t = text.trim();
	if (!t) throw new Error("답이 비어 있습니다");
	if (d.status === "answered") return {
		decision: { ...d },
		accepted: false
	};
	return {
		decision: {
			...d,
			status: "answered",
			answer: {
				text: t,
				via
			}
		},
		accepted: true
	};
}
// src/domain/rooms.ts
var DEFAULT_ROOMS = [
	{
		id: "ceo",
		name: "대표실",
		kind: "ceo",
		row: 0,
		w: 8,
		h: 6,
		fixed: true
	},
	{
		id: "advice",
		name: "상담실",
		kind: "advice",
		row: 0,
		w: 7,
		h: 6
	},
	{
		id: "review",
		name: "검수실",
		kind: "review",
		row: 0,
		w: 9,
		h: 6
	},
	{
		id: "inbox",
		name: "결재함",
		kind: "inbox",
		row: 0,
		w: 7,
		h: 6,
		fixed: true
	},
	{
		id: "teamA",
		name: "A팀",
		kind: "team",
		row: 1,
		w: 12,
		h: 7
	},
	{
		id: "teamB",
		name: "B팀",
		kind: "team",
		row: 1,
		w: 10,
		h: 7
	},
	{
		id: "server",
		name: "서버실",
		kind: "server",
		row: 1,
		w: 6,
		h: 7
	},
	{
		id: "data",
		name: "데이터실",
		kind: "data",
		row: 1,
		w: 6,
		h: 7
	}
];
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function resizeRoom(room, size) {
	return {
		...room,
		w: clamp(size.w ?? room.w, 4, 20),
		h: clamp(size.h ?? room.h, 4, 10)
	};
}
function addRoom(rooms, input) {
	const name = input.name.trim();
	if (!name || name.length > 12) throw new Error("방 이름은 1~12자로 지어 주세요");
	let base = name.toLowerCase().replace(/\s+/g, "-");
	if (base in Object.prototype) base = "room-" + base;
	let id = base;
	for (let n = 2; rooms.some((r) => r.id === id); n++) id = `${base}${n}`;
	return [...rooms, {
		id,
		name,
		kind: input.kind,
		row: input.row,
		w: 8,
		h: 6
	}];
}
function workRooms(rooms, except) {
	return rooms.filter((r) => r.kind !== "ceo" && r.kind !== "inbox" && !except?.has(r.id));
}
function removeRooms(rooms, ids, staffHomes, moves) {
	if (rooms.some((r) => ids.includes(r.id) && r.fixed)) throw new Error("고정된 방은 지울 수 없어요");
	const left = workRooms(rooms, new Set(ids));
	if (!left.length) throw new Error("직원이 옮겨 갈 방이 남지 않아요");
	for (const [staff, home] of Object.entries(staffHomes)) if (ids.includes(home) && !left.some((r) => r.id === moves[staff])) throw new Error(`${staff}가 갈 방을 정해 주세요`);
	return rooms.filter((r) => !ids.includes(r.id));
}
// src/domain/team.ts
var ROLE_KO = {
	coordinator: "코디네이터",
	operator: "오퍼레이터",
	worker: "워커",
	advisor: "어드바이저",
	reviewer: "리뷰어"
};
var emp = (id, role, name, model = "sonnet") => ({
	id,
	role,
	name,
	model,
	tool: "claude-code",
	status: "대기 중",
	home: null,
	at: null,
	activity: null,
	tools: []
});
function createTeam(size) {
	const large = size === "large";
	return {
		size,
		employees: [
			emp("coordinator", "coordinator", "코디네이터"),
			...large ? [emp("operator-a", "operator", "오퍼레이터 A"), emp("operator-b", "operator", "오퍼레이터 B")] : [],
			...Array.from({ length: large ? 3 : 2 }, (_, i) => emp(`worker-${i + 1}`, "worker", `워커 ${i + 1}`)),
			emp("advisor", "advisor", "어드바이저", "opus"),
			emp("reviewer-security", "reviewer", "보안 리뷰어"),
			emp("reviewer-design", "reviewer", "디자이너 리뷰어")
		]
	};
}
function assignRole(team, employeeId, change) {
	if (!team.employees.some((e) => e.id === employeeId)) throw new Error(`없는 직원: ${employeeId}`);
	return {
		...team,
		employees: team.employees.map((e) => e.id === employeeId ? {
			...e,
			...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== void 0))
		} : e)
	};
}
var HOME = {
	coordinator: "ceo",
	advisor: "advice",
	"operator-a": "teamA",
	"operator-b": "teamB"
};
function createStaff(size) {
	return createTeam(size).employees.filter((e) => e.role !== "worker").map((e) => {
		const home = HOME[e.id] ?? (e.role === "reviewer" ? "review" : null);
		return {
			...e,
			tool: "Claude Code",
			model: e.model === "opus" ? "Opus" : "Sonnet",
			home,
			at: home
		};
	});
}
function suggestRoom(role, rooms, except) {
	const ok = workRooms(rooms, except);
	const has = (id) => ok.some((r) => r.id === id);
	return (role === "reviewer" ? ["review"] : role === "advisor" ? ["advice"] : role === "operator" ? ["teamB", "teamA"] : []).find(has) ?? ok.find((r) => r.kind === "team")?.id ?? ok[0]?.id;
}
var canMove = (e) => e.role !== "coordinator" && e.role !== "worker";
var removable = (staff) => staff.filter((e) => canMove(e) && !e.leaving);
// src/domain/agentFile.ts
var FULL = "Read, Grep, Glob, Edit, Write, Bash";
var READ_ONLY = "Read, Grep, Glob, Bash";
var BASE_TOOLS = {
	coordinator: FULL,
	worker: FULL,
	operator: FULL,
	reviewer: READ_ONLY,
	advisor: READ_ONLY
};
var agentPath = (e) => `.claude/agents/${e.id}.md`;
function agentMarkdown(e, limitTools) {
	const tools = [BASE_TOOLS[e.role], ...e.tools.map((id) => `mcp__${id}`)].join(", ");
	return [
		"---",
		`name: ${e.id}`,
		`description: ${e.name} (${ROLE_KO[e.role]}, 하네스 오피스가 만듦)`,
		`model: ${e.model.toLowerCase()}`,
		...limitTools ? [`tools: ${tools}`] : [],
		"---",
		`당신은 ${ROLE_KO[e.role]} ${e.name}입니다.`,
		""
	].join("\n");
}
// src/domain/signals.ts
var MSG_ID = /^msg-[0-9a-f-]{36}$/;
var EVENTS = [
	"UserPromptSubmit",
	"PreToolUse",
	"SubagentStart",
	"SubagentStop",
	"Stop",
	"StopFailure",
	"SessionEnd"
];
var INPUT_KEYS = [
	"file_path",
	"path",
	"command",
	"pattern",
	"url",
	"description"
];
var isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var pct$1 = (v) => v === null || typeof v === "number" && v >= 0 && v <= 100;
function parseSignal(x) {
	if (!isObj(x)) return null;
	if (x.kind === "usage") {
		const { fiveHour, weekly, context } = x;
		return pct$1(fiveHour) && pct$1(weekly) && pct$1(context) ? {
			kind: "usage",
			fiveHour,
			weekly,
			context
		} : null;
	}
	if (x.kind === "context") return typeof x.context === "number" && x.context >= 0 && x.context <= 100 ? {
		kind: "context",
		context: x.context
	} : null;
	if (x.kind === "delivered" && x.ids === void 0) return typeof x.count === "number" && Number.isInteger(x.count) && x.count >= 1 && x.count <= 1e3 ? {
		kind: "delivered",
		count: x.count
	} : null;
	if (x.kind === "delivered") return Array.isArray(x.ids) && x.ids.every((i) => typeof i === "string" && MSG_ID.test(i)) ? {
		kind: "delivered",
		ids: x.ids
	} : null;
	if (x.kind !== "hook" || !EVENTS.includes(x.event)) return null;
	if (typeof x.session !== "string" || !x.session || x.session.length > 100) return null;
	const s = {
		kind: "hook",
		event: x.event,
		session: x.session
	};
	for (const k of [
		"agentId",
		"agentType",
		"tool"
	]) if (typeof x[k] === "string") s[k] = x[k];
	if (x.input !== void 0) {
		if (!isObj(x.input)) return null;
		const input = {};
		for (const [k, v] of Object.entries(x.input)) {
			if (typeof v !== "string") return null;
			if (INPUT_KEYS.includes(k)) input[k] = v.slice(0, 200);
		}
		s.input = input;
	}
	return s;
}
function summarize(_tool, input) {
	if (!input) return "";
	const first = (k) => input[k];
	let r = "";
	if (first("file_path") || first("path")) r = (first("file_path") || first("path")).split("/").filter(Boolean).pop() ?? "";
	else if (first("command")) r = first("command").trim().split(/\s+/).find((t) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) ?? "";
	else if (first("url")) try {
		r = new URL(first("url")).hostname;
	} catch {
		r = "";
	}
	else r = first("pattern") ?? first("description") ?? "";
	return r.slice(0, 60);
}
function activityOf(tool) {
	if ([
		"Read",
		"Grep",
		"Glob",
		"WebFetch",
		"WebSearch"
	].includes(tool)) return "read";
	if ([
		"Edit",
		"Write",
		"NotebookEdit",
		"Bash"
	].includes(tool)) return "code";
	if (tool === "mcp__plugin_harness-office_decision__ask_decision") return "ask";
	return "think";
}
function applyHook(staff, busy, s, now) {
	const lines = [];
	const set = (id, p) => staff.map((e) => e.id === id ? {
		...e,
		...p
	} : e);
	const label = s.tool ? `${s.tool} ${summarize(s.tool, s.input)}`.trim() : "";
	if (!(s.agentId !== void 0 || s.event === "SubagentStart" || s.event === "SubagentStop")) {
		if (s.event === "UserPromptSubmit") return {
			staff: set("coordinator", {
				status: "일하는 중",
				activity: "think"
			}),
			busy: busy.includes(s.session) ? busy : [...busy, s.session],
			lines
		};
		if (s.event === "PreToolUse" && s.tool) {
			lines.push({
				key: "c:coordinator",
				line: `${now} ${label}`
			});
			return {
				staff: set("coordinator", {
					status: label,
					activity: activityOf(s.tool)
				}),
				busy,
				lines
			};
		}
		if (s.event === "Stop" || s.event === "StopFailure" || s.event === "SessionEnd") {
			const rest = busy.filter((b) => b !== s.session);
			return {
				staff: rest.length ? staff : set("coordinator", {
					status: "대기 중",
					activity: null
				}),
				busy: rest,
				lines
			};
		}
		return {
			staff,
			busy,
			lines
		};
	}
	const emp = s.agentType && s.agentType !== "coordinator" ? staff.find((e) => e.id === s.agentType) : void 0;
	if (!emp) {
		const what = s.event === "SubagentStart" ? "시작" : s.event === "SubagentStop" ? "끝" : s.event === "PreToolUse" ? label : "";
		if (what && s.agentType) lines.push({
			key: "c:coordinator",
			line: `${now} ${s.agentType} 서브에이전트: ${what}`
		});
		return {
			staff,
			busy,
			lines
		};
	}
	if (s.event === "SubagentStart") return {
		staff: set(emp.id, {
			status: "일하는 중",
			activity: "think"
		}),
		busy,
		lines
	};
	if (s.event === "SubagentStop") return {
		staff: set(emp.id, {
			status: "대기 중",
			activity: null
		}),
		busy,
		lines
	};
	if (s.event === "PreToolUse" && s.tool) {
		lines.push({
			key: `c:${emp.id}`,
			line: `${now} ${label}`
		});
		return {
			staff: set(emp.id, {
				status: label,
				activity: activityOf(s.tool)
			}),
			busy,
			lines
		};
	}
	return {
		staff,
		busy,
		lines
	};
}
// src/domain/meters.ts
var appendLog = (log, e, cap = 500) => [...log, e].slice(-cap);
// src/domain/previews.ts
function previewAddEmployee(input, rooms) {
	const roomName = rooms.find((r) => r.id === input.room)?.name ?? input.room;
	return [
		agentPath({ id: input.id }),
		`---\nname: ${input.id}\nmodel: ${input.model}\n---`,
		`harness-team.json: ${input.name} → ${roomName}`
	];
}
var previewAddRuntime = (rt) => [`harness-team.json: runtimes += ${rt.name}`, `실행: ${rt.argv.join(" ")}`];
function previewRemoveRooms(ids, moves, rooms, staff) {
	const names = (rs) => rs.map((id) => rooms.find((r) => r.id === id)?.name ?? id).join(", ");
	const moved = staff.filter((e) => e.home && ids.includes(e.home));
	return [`지울 방: ${names(ids)}`, ...moved.map((e) => `${e.name} → ${names([moves[e.id]])}`)];
}
// src/domain/shell.ts
var SHELL_CHARS = /[;&|`$<>\\\n\r]/;
var SHELL_MSG = "셸 기호(; & | ` $ < > \\)와 줄바꿈은 쓸 수 없어요";
// src/domain/runtimes.ts
var DEFAULT_MODEL$1 = "프로그램 기본값";
var DEFAULT_RUNTIMES = [
	{
		name: "Claude Code",
		argv: ["claude", "-p"],
		models: [
			"Sonnet",
			"Opus",
			"Haiku"
		],
		signal: "json",
		limitTools: true
	},
	{
		name: "Codex",
		argv: ["codex", "exec"],
		models: [DEFAULT_MODEL$1],
		signal: "json",
		limitTools: false
	},
	{
		name: "Gemini",
		argv: ["gemini"],
		models: [DEFAULT_MODEL$1],
		signal: "json",
		limitTools: false
	}
];
var withDefaultRuntimes = (saved) => [...saved, ...DEFAULT_RUNTIMES.filter((d) => !saved.some((r) => r.name === d.name))];
/** 기본 프로그램 이름 흉내(대소문자·앞뒤 공백 무시) */
var isDefaultLookalike = (name) => DEFAULT_RUNTIMES.some((d) => d.name.toLowerCase() === name.trim().toLowerCase());
function validateRuntime(input, existing) {
	const name = input.name.trim(), cmd = input.cmd.trim();
	if (!name || !cmd) return { error: "이름과 명령을 입력해 주세요" };
	if (existing.some((r) => r.name === name)) return { error: "이미 있는 이름이에요" };
	if (isDefaultLookalike(name)) return { error: "기본 프로그램과 겹치는 이름이에요" };
	if (SHELL_CHARS.test(cmd)) return { error: SHELL_MSG };
	const models = input.models.split(",").map((m) => m.trim()).filter(Boolean);
	return {
		name,
		argv: cmd.split(/\s+/),
		models: models.length ? models : [DEFAULT_MODEL$1],
		signal: input.signal,
		limitTools: false
	};
}
/** 기본 프로그램 그대로이거나, 이 컴퓨터에서 name·argv가 모두 같게 승인한 것만 true */
var isTrusted = (rt, trusted) => [...DEFAULT_RUNTIMES, ...trusted].some((t) => t.name === rt.name && t.argv.length === rt.argv.length && t.argv.every((a, i) => a === rt.argv[i]));
var strs$1 = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");
/** 팀 파일의 실행 프로그램: 모양이 깨진 항목·검사 실패·기본 이름 흉내(대소문자·공백 무시)는 버린다 */
function teamRuntimes(raw) {
	if (!Array.isArray(raw)) return [];
	const out = [];
	for (const r of raw) {
		if (!r || typeof r !== "object") continue;
		const { name, argv, models, signal } = r;
		if (typeof name !== "string" || !strs$1(argv) || !strs$1(models) || signal !== "json" && signal !== "text") continue;
		const v = validateRuntime({
			name,
			cmd: argv.join(" "),
			signal,
			models: models.join(",")
		}, out);
		if ("error" in v) continue;
		out.push(v);
	}
	return out;
}
// src/domain/setup.ts
var SETUP = [
	{
		id: "source",
		question: "하네스를 어디서 불러올까요?",
		cards: [
			{
				id: "template",
				label: "템플릿으로 시작",
				detail: "AI 팀이 일하는 규칙 모음(하네스)을 기본값으로 바로 시작",
				recommended: true
			},
			{
				id: "notion",
				label: "내 노션 연결",
				detail: "노션의 내 하네스 페이지"
			},
			{
				id: "file",
				label: "HARNESS.md 지정",
				detail: "프로젝트 안 파일"
			}
		]
	},
	{
		id: "type",
		question: "어떤 프로젝트인가요?",
		cards: [{
			id: "web-app",
			label: "웹·앱",
			detail: "UI + Mock API 프로토타입, Playwright 스모크",
			recommended: true
		}, {
			id: "new-type",
			label: "새 유형 만들기",
			detail: "웹·앱 블록과 같은 항목으로 새로"
		}]
	},
	{
		id: "level",
		question: "어느 수준으로 만들까요?",
		cards: [{
			id: "poc",
			label: "PoC",
			detail: "작게 빨리 만들어 확인해요 (처음이면 추천)",
			recommended: true
		}, {
			id: "enterprise",
			label: "엔터프라이즈",
			detail: "오래 키울 큰 프로젝트용, 구조를 꼼꼼히 나눠요(클린 아키텍처·DDD)"
		}]
	},
	{
		id: "team-size",
		question: "팀 규모를 골라 주세요",
		cards: [{
			id: "small",
			label: "작은 구성",
			detail: "상주 4명 + 일이 생기면 오는 워커 2명",
			recommended: true
		}, {
			id: "large",
			label: "큰 구성",
			detail: "상주 6명(워커 여럿을 나눠 맡는 오퍼레이터 2명 포함) + 워커 3명"
		}]
	},
	{
		id: "repo",
		question: "저장소와 머지 방식은요?",
		cards: [{
			id: "private",
			label: "개인 비공개 · 브랜치 보호",
			detail: "검사를 통과한 변경만 main에 합쳐요(브랜치 보호)",
			recommended: true
		}, {
			id: "org",
			label: "조직 공개 · 머지 큐",
			detail: "여러 사람의 변경을 차례로 합쳐요(머지 큐)"
		}]
	},
	{
		id: "why",
		question: "무엇을 만들고 싶나요? 왜 만들고 싶은지도 알려 주세요",
		cards: [],
		open: true
	}
];
function setupDecision(step) {
	const s = SETUP[step];
	if (!s) throw new Error(`없는 설정 단계입니다: ${step}`);
	return createDecision({
		id: `setup-${s.id}`,
		question: s.question,
		cards: s.cards,
		open: s.open,
		risky: false,
		source: "app"
	});
}
function teamSizeFromText(text) {
	return /큰|크게|large/i.test(text) ? "large" : "small";
}
function legacySetupDecision(size) {
	return createDecision({
		id: "legacy-setup",
		question: `이전 하네스 설정(${size === "large" ? "큰" : "작은"} 구성)으로 시작 설정을 건너뛰었어요`,
		cards: [{
			id: "keep",
			label: "그대로 쓰기"
		}, {
			id: "redo",
			label: "시작 설정 다시 하기",
			detail: "질문 6개를 처음부터 답해요. 지금 직원은 다시 만들어져요"
		}],
		risky: false,
		source: "app",
		legacySetup: true
	});
}
// src/domain/tools.ts
function toolState(id, installed, disconnected) {
	if (!installed.includes(id)) return "uninstalled";
	return disconnected.includes(id) ? "disconnected" : "connected";
}
var stripVersion = (p) => p.replace(/(?<=.)@.*$/, "");
function denyRule(tool) {
	if (tool.install.via === "mcp") return `mcp__${tool.id}`;
	return `Bash(${tool.custom ? tool.name : tool.install.argv.at(-1)} *)`;
}
function denyRules(tool) {
	if (tool.install.via === "mcp") return [`mcp__${tool.id}`];
	if (!tool.custom) return [denyRule(tool)];
	if (!tool.bins?.length) throw new Error("실행 명령 이름을 몰라 연결을 끊을 수 없어요. 도구 창에서 이름을 적어 주세요");
	return tool.bins.map((b) => `Bash(${b} *)`);
}
function uninstallArgv(tool) {
	const { via, argv } = tool.install;
	if (via === "mcp") return [
		"claude",
		"mcp",
		"remove",
		"--scope",
		"local",
		tool.id
	];
	const raw = tool.pkg ?? argv.at(-1) ?? "";
	const pkg = argv[0] === "npm" || argv[0] === "pnpm" ? stripVersion(raw) : raw;
	switch (argv[0]) {
		case "brew": return [
			"brew",
			"uninstall",
			pkg
		];
		case "npm": return [
			"npm",
			"uninstall",
			"-g",
			pkg
		];
		case "pnpm": return [
			"pnpm",
			"remove",
			"-g",
			pkg
		];
		case "pipx": return [
			"pipx",
			"uninstall",
			pkg
		];
		default: return null;
	}
}
var no = (reason) => ({
	ok: false,
	reason
});
var SUBCOMMANDS = {
	brew: ["install"],
	npm: ["i", "install"],
	pnpm: ["add", "install"],
	pipx: ["install"]
};
var CLI_FLAGS = {
	brew: ["--cask"],
	npm: ["-g", "--global"],
	pnpm: ["-g", "--global"],
	pipx: []
};
var BREW_RE = /^@?\w[\w.-]*(\/\w[\w.-]*)*(@[\w.^~-]+)?$/;
var PKG_RE = /^(@\w[\w.-]*\/)?\w[\w.-]*(@[\w.^~-]+)?$/;
function parseInstall(cmd) {
	if (SHELL_CHARS.test(cmd)) return no(SHELL_MSG);
	const argv = cmd.trim().split(/\s+/);
	const [head, sub] = argv;
	if (![
		"brew",
		"npm",
		"pnpm",
		"pipx",
		"claude",
		"npx",
		"uvx"
	].includes(head)) return no("brew, npm, pnpm, pipx, claude mcp add 명령만 쓸 수 있어요");
	if (head === "npx" || head === "uvx") return no("npx/uvx만으로는 설치가 아니에요. `claude mcp add <이름> -- npx ...` 모양으로 적어 주세요");
	if (head === "claude") {
		if (sub !== "mcp" || argv[2] !== "add") return no("claude mcp add 명령만 쓸 수 있어요");
		let name;
		for (let i = 3; i < argv.length && argv[i] !== "--"; i++) {
			if (!argv[i].startsWith("-")) {
				name ??= argv[i];
				continue;
			}
			const [flag, val] = [argv[i], argv[i + 1]];
			if (!(["-t", "--transport"].includes(flag) && [
				"http",
				"sse",
				"stdio"
			].includes(val) || ["-s", "--scope"].includes(flag) && val === "local")) return no("MCP 옵션은 --transport(http|sse|stdio)와 --scope local만 쓸 수 있어요");
			i++;
		}
		if (!name) return no("MCP 서버 이름이 없어요");
		if (!/^[\w-]+$/.test(name)) return no("MCP 서버 이름은 영문·숫자·_·-만 쓸 수 있어요");
		return {
			ok: true,
			argv,
			type: "mcp",
			name,
			pkg: name
		};
	}
	if (!SUBCOMMANDS[head].includes(sub)) return no(`${head} ${SUBCOMMANDS[head][0]} 모양으로 적어 주세요`);
	const rest = argv.slice(2);
	if (head !== "brew" && head !== "pipx" && !rest.some((a) => a === "-g" || a === "--global")) return no("전역 설치(-g)만 쓸 수 있어요");
	const bad = rest.find((a) => a.startsWith("-") && !CLI_FLAGS[head].includes(a));
	if (bad) return no(`허용되지 않는 옵션이에요: ${bad}`);
	const pkgs = rest.filter((a) => !a.startsWith("-"));
	if (pkgs.length !== 1) return no("한 번에 패키지 하나만 설치할 수 있어요");
	if (!(head === "brew" ? BREW_RE : PKG_RE).test(pkgs[0])) return no("패키지 이름 모양이 올바르지 않아요 (URL·경로는 쓸 수 없어요)");
	const pkg = head === "npm" || head === "pnpm" ? stripVersion(pkgs[0]) : pkgs[0];
	const name = pkg.split("/").at(-1);
	if (!/^[\w@./-]+$/.test(name) || !/^[\w@./-]+$/.test(pkg)) return no("도구 이름에 쓸 수 없는 글자가 있어요");
	return {
		ok: true,
		argv,
		type: "cli",
		name,
		pkg
	};
}
/** `claude mcp get <id>` 출력의 Status 줄을 읽는다. 알 수 없으면 unknown(인증 필요로 잘못 보이지 않게) */
function mcpStatusOf(stdout) {
	const line = /^\s*Status:(.*)$/m.exec(stdout)?.[1] ?? "";
	return /Needs authentication/i.test(line) ? "needsAuth" : /\bConnected\b/i.test(line) ? "connected" : "unknown";
}
// src/domain/geminiConfig.ts
var CMD_KEYS = /* @__PURE__ */ new Set([
	"command",
	"discoveryCommand",
	"callCommand"
]);
var base = (p) => p.split("/").pop() ?? p;
var head = (text, n = 50) => {
	const ls = text.split("\n");
	return [...ls.slice(0, n).map((l) => `  ${l}`), ...ls.length > n ? [`  …외 ${ls.length - n}줄 더 있어요`] : []];
};
/** JSONC → JSON: 문자열 밖의 주석과 닫기 직전 쉼표를 없앤다 */
function stripJsonc(t) {
	let o = "";
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (c === "\"") {
			let j = i + 1;
			while (j < t.length && t[j] !== "\"") j += t[j] === "\\" ? 2 : 1;
			o += t.slice(i, j + 1);
			i = j;
		} else if (c === "/" && t[i + 1] === "/") {
			while (i < t.length && t[i] !== "\n") i++;
			o += "\n";
		} else if (c === "/" && t[i + 1] === "*") {
			const e = t.indexOf("*/", i + 2);
			i = e < 0 ? t.length : e + 1;
			o += " ";
		} else o += c;
	}
	return o.replace(/,(\s*[}\]])/g, "$1");
}
/** 승인 창에 보여 줄 줄. .env 값은 어디에도 싣지 않는다. */
function geminiPreview(files) {
	const out = [];
	for (const { path, text } of files) {
		if (base(path).toLowerCase() === ".env") {
			const keys = text.split("\n").map((l) => /^\s*(?:export\s+)?([\w.-]+)\s*(?:=|:\s)/.exec(l)?.[1]).filter((k) => !!k);
			out.push(`${path}: ${keys.length ? `키 ${keys.join(", ")}` : "키 없음"}`);
			continue;
		}
		if (!path.toLowerCase().endsWith(".json")) {
			out.push(`${path}: 다른 파일`, .../\.md$/i.test(path) ? [] : head(text));
			continue;
		}
		let j;
		try {
			j = JSON.parse(text);
		} catch {
			try {
				j = JSON.parse(stripJsonc(text));
			} catch {}
		}
		if (!j || typeof j !== "object" || Array.isArray(j)) {
			out.push(`${path}: 읽을 수 없는 설정 파일이에요`, ...text.split("\n").slice(0, 20).map((l) => `  ${l}`));
			continue;
		}
		const cmds = [], urls = [];
		const walk = (v, p) => {
			if (!v || typeof v !== "object") return;
			for (const [k, x] of Object.entries(v)) {
				const q = [...p, k], dot = q.join(".");
				if (typeof x === "string" && CMD_KEYS.has(k)) {
					const args = k === "command" && Array.isArray(v.args) ? v.args.map(String) : [];
					cmds.push(`${path} ${dot}: ${[x, ...args].join(" ")}`);
				} else if (typeof x === "string" && p[0] === "mcpServers" && p.length === 2 && (k === "url" || k === "httpUrl")) urls.push(`${path} ${dot}: ${x}`);
				else walk(x, q);
			}
		};
		walk(j, []);
		out.push(...cmds, ...urls, `${path} 설정 키: ${Object.keys(j).join(", ")}`);
	}
	return out;
}
// src/domain/settingsLocal.ts
var isBinName = (s) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(s);
var BAD = "settings.local.json을 읽을 수 없어 고치지 않았어요";
function editDeny(text, add, remove) {
	let root = {};
	if (text !== null) {
		let v;
		try {
			v = JSON.parse(text);
		} catch {
			throw new Error(BAD);
		}
		if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(BAD);
		root = v;
	}
	const perms = root.permissions;
	if (perms !== void 0 && (!perms || typeof perms !== "object" || Array.isArray(perms))) throw new Error(BAD);
	const p = perms ?? {};
	if (p.deny !== void 0 && !Array.isArray(p.deny)) throw new Error(BAD);
	const deny = (p.deny ?? []).filter((r) => !remove.includes(r));
	for (const r of add) if (!deny.includes(r)) deny.push(r);
	return JSON.stringify({
		...root,
		permissions: {
			...p,
			deny
		}
	}, null, 2) + "\n";
}
// src/domain/statusLine.ts
var STATUSLINE_SCRIPT = ".claude/harness-office/statusline.mjs";
var STATUSLINE_SAVED = ".claude/harness-office/statusline.json";
var isOurs = (v) => !!v && typeof v === "object" && typeof v.command === "string" && v.command.includes("harness-office/statusline.mjs");
var statusLineCommand = (projectDir) => `node ${JSON.stringify(projectDir + "/.claude/harness-office/statusline.mjs")}`;
function editStatusLine(text, on, command, saved) {
	let root = {};
	if (text !== null) {
		let v;
		try {
			v = JSON.parse(text);
		} catch {
			throw new Error(BAD);
		}
		if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(BAD);
		root = v;
	}
	const cur = root.statusLine;
	const out = (o) => JSON.stringify(o, null, 2) + "\n";
	if (on ? isOurs(cur) : !isOurs(cur)) return {
		text: text ?? "",
		saved,
		changed: false
	};
	if (on) return {
		text: out({
			...root,
			statusLine: {
				type: "command",
				command
			}
		}),
		saved: cur ?? null,
		changed: true
	};
	const { statusLine: _drop, ...rest } = root;
	return {
		text: out(saved && typeof saved === "object" ? {
			...rest,
			statusLine: saved
		} : rest),
		saved: null,
		changed: true
	};
}
var STATUSLINE_PREVIEW = (on) => on ? [
	".claude/settings.local.json의 statusLine을 하네스 오피스 스크립트로 바꿔요",
	".claude/harness-office/statusline.mjs를 만들어요",
	"쓰던 statusLine이 있으면 그 출력이 그대로 보여요"
] : [".claude/settings.local.json의 statusLine을 원래대로 되돌려요"];
// src/domain/work.ts
var DEFAULT_MODEL = "프로그램 기본값";
var last = (p) => p.split(/[\\/]/).pop() ?? p;
function workKind(rt) {
	const bin = last(rt.argv[0] ?? "");
	return bin === "codex" ? "codex" : bin === "gemini" ? "gemini" : "other";
}
function workArgv(rt, model, prompt, root) {
	if (prompt.startsWith("-")) prompt = ` ${prompt}`;
	const m = model === DEFAULT_MODEL ? [] : ["-m", model];
	const kind = workKind(rt);
	if (kind === "codex") return [
		...rt.argv,
		"--json",
		"--skip-git-repo-check",
		"-s",
		"workspace-write",
		"-C",
		root,
		...m,
		prompt
	];
	if (kind === "gemini") return [
		...rt.argv,
		"-o",
		"stream-json",
		"--approval-mode",
		"auto_edit",
		"--skip-trust",
		...m,
		"-p",
		prompt
	];
	return [...rt.argv, prompt];
}
var workPrompt = (agentBody, task) => agentBody ? `${agentBody.trim()}\n\n할 일:\n${task}` : task;
var obj$1 = (raw) => {
	try {
		const v = JSON.parse(raw);
		return v && typeof v === "object" && !Array.isArray(v) ? v : null;
	} catch {
		return null;
	}
};
var geminiActivity = (tool) => /write|edit|replace|shell/.test(tool) ? "code" : /read|search|glob|list|grep/.test(tool) ? "read" : "think";
function readWorkLine(kind, raw, now) {
	if (kind === "other") {
		const t = raw.trim();
		return t ? {
			line: `${now} ${t.slice(0, 60)}`,
			answer: `${t}\n`
		} : null;
	}
	const j = obj$1(raw);
	if (!j) return null;
	if (kind === "codex") {
		const item = j.item;
		if (j.type === "item.started" && item?.type === "command_execution" && typeof item.command === "string") return {
			line: `${now} 명령 실행: ${item.command.slice(0, 60)}`,
			status: "명령 실행 중",
			activity: "code"
		};
		if (j.type === "item.completed" && item?.type === "agent_message" && typeof item.text === "string") return {
			status: "생각 중",
			activity: "think",
			answer: item.text
		};
		return null;
	}
	if (j.type === "tool_use" && typeof j.tool_name === "string") {
		const p = j.parameters?.file_path ?? j.parameters?.path;
		const s = typeof p === "string" && p ? `${j.tool_name} ${last(p)}` : j.tool_name;
		return {
			line: `${now} ${s}`,
			status: s,
			activity: geminiActivity(j.tool_name)
		};
	}
	if (j.type === "message" && j.role === "assistant" && typeof j.content === "string") return { answer: j.content };
	if (j.type === "result" && j.status === "error") return { error: String(j.error?.message ?? "알 수 없는 오류") };
	return null;
}
function workResult(name, r) {
	return ("stopped" in r ? `${name}의 일을 멈췄어요` : r.ok ? `${name}의 결과: ${r.answer}` : `${name}의 일이 실패했어요: ${r.reason}`).replace(/[\r\n\t]+/g, " ").slice(0, 4e3);
}
var RUNNERS = /* @__PURE__ */ new Set([
	"sh",
	"bash",
	"zsh",
	"fish",
	"node",
	"python",
	"python3",
	"ruby",
	"perl",
	"deno",
	"bun"
]);
/** 명령이 프로젝트 안의 파일이나 맡긴 내용을 코드로 실행할 수 있는 모양이면 true */
var runsProjectContent = (argv) => argv.slice(1).some((a) => a.startsWith("./") || a.startsWith("../")) || !!argv[0]?.includes("/") && !argv[0].startsWith("/") || RUNNERS.has(last(argv[0] ?? "")) && argv.slice(1).some((a) => a === "-c" || a === "-e" || a === "--eval" || a === "-m" || a.includes("/") || /\.(js|mjs|cjs|ts|sh|py|rb|pl)$/.test(a)) || [
	"npx",
	"pnpx",
	"make"
].includes(last(argv[0] ?? "")) || [
	"npm",
	"pnpm",
	"yarn"
].includes(last(argv[0] ?? "")) && [
	"run",
	"exec",
	"test",
	"start",
	"x",
	"dlx"
].includes(argv[1] ?? "");
// src/app/OfficeCore.ts
var STAGES = [
	"ADR",
	"플랜",
	"프로토타입",
	"MVP",
	"페르소나",
	"개선 루프"
];
var connectedMcp = (s) => s.tools.filter((t) => t.install.via === "mcp" && toolState(t.id, s.installed, s.disconnected) === "connected").map((t) => t.id);
var limits = (e, s) => !!s.runtimes.find((r) => r.name === e.tool)?.limitTools;
var withTools = (staff, s) => staff.map((e) => ({
	...e,
	tools: limits(e, s) ? connectedMcp(s) : []
}));
function initialState(opts = {}) {
	const done = !!opts.setupDone, size = opts.teamSize ?? "small";
	const installed = [
		"github",
		"notion",
		"vercel"
	];
	const s = {
		teamSize: done ? size : null,
		rooms: structuredClone(DEFAULT_ROOMS),
		staff: [],
		tools: structuredClone(ALLOWLIST),
		installed,
		disconnected: [],
		needsAuth: [],
		placements: installed.map((id) => ({
			id: `place-${id}`,
			toolId: id,
			room: ALLOWLIST.find((t) => t.id === id).home
		})),
		runtimes: structuredClone(DEFAULT_RUNTIMES),
		trustedRuntimes: [],
		trustedGemini: null,
		decisions: done ? [] : [setupDecision(0)],
		setupStep: done ? null : 0,
		stage: STAGES[0],
		stages: STAGES,
		progress: done ? 0 : null,
		usage: opts.usageUnknown ? {
			fiveHour: null,
			weekly: null,
			context: null
		} : {
			fiveHour: 38,
			weekly: 19,
			context: 22
		},
		displayLevel: 2,
		availableLevels: [
			1,
			2,
			3
		],
		log: []
	};
	const staff = createStaff(size);
	s.staff = withTools(done ? staff : staff.filter((e) => e.role === "coordinator"), s);
	return s;
}
var OfficeCore = class {
	effects;
	setupAnswers;
	state;
	listeners = /* @__PURE__ */ new Set();
	approvals = /* @__PURE__ */ new Map();
	queue = Promise.resolve();
	bufs = /* @__PURE__ */ new Map();
	watchers = /* @__PURE__ */ new Map();
	waiters = /* @__PURE__ */ new Map();
	saving = null;
	dirty = false;
	jobs = /* @__PURE__ */ new Map();
	busy = [];
	seq = 0;
	constructor(state, effects, setupAnswers = {}) {
		this.effects = effects;
		this.setupAnswers = setupAnswers;
		this.state = state;
		for (const { id } of [...state.staff, ...state.placements]) this.seq = Math.max(this.seq, Number(/-(\d+)$/.exec(id)?.[1] ?? 0));
	}
	/** 상태를 바꾸고 알리고 저장을 예약한다 */
	set(patch, save = true) {
		this.state = {
			...this.state,
			...patch
		};
		this.listeners.forEach((fn) => fn(structuredClone(this.state)));
		if (save) {
			this.dirty = true;
			this.saving ??= this.drain();
		}
	}
	async drain() {
		try {
			while (this.dirty) {
				this.dirty = false;
				try {
					await this.effects.save(structuredClone(this.state), structuredClone(this.setupAnswers));
				} catch (e) {
					this.note("도구", `저장하지 못했어요: ${e.message}`, false);
				}
			}
		} finally {
			this.saving = null;
		}
	}
	/** 예약된 저장이 끝날 때까지 기다린다 */
	async flush() {
		while (this.saving) await this.saving;
	}
	note(kind, text, save = true) {
		this.set({ log: appendLog(this.state.log, {
			at: (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5),
			kind,
			text
		}) }, save);
	}
	connectedMcp(s = this.state) {
		return connectedMcp(s);
	}
	limits(e, s = this.state) {
		return limits(e, s);
	}
	withTools(staff, s = this.state) {
		return withTools(staff, s);
	}
	edit(fn, ids) {
		this.set({ staff: this.state.staff.map((e) => !ids || ids.includes(e.id) ? fn(e) : e) });
	}
	emp(id) {
		const e = this.state.staff.find((x) => x.id === id);
		if (!e) throw new Error(`없는 직원: ${id}`);
		return e;
	}
	tool(id) {
		const t = this.state.tools.find((x) => x.id === id);
		if (!t) throw new Error(`없는 도구: ${id}`);
		return t;
	}
	room(id) {
		const r = this.state.rooms.find((x) => x.id === id);
		if (!r) throw new Error(`없는 방: ${id}`);
		return r;
	}
	place(id) {
		const p = this.state.placements.find((x) => x.id === id);
		if (!p) throw new Error(`없는 배치: ${id}`);
		return p;
	}
	fail(msg) {
		throw new Error(msg);
	}
	pending(kind, title, preview, apply, warn, confirm) {
		const approvalId = `approval-${crypto.randomUUID()}`;
		this.approvals.set(approvalId, {
			kind,
			title,
			apply
		});
		return {
			approvalId,
			title,
			preview,
			warn,
			...confirm && { confirm }
		};
	}
	/** 바깥 일(pre) → 직원 파일 맞추기 → 상태 바꾸기. 바깥 일이 실패하면 상태는 그대로다 */
	async commit(build, pre) {
		await pre?.();
		const next = {
			...this.state,
			...build()
		}, before = this.state;
		for (const e of next.staff) {
			if (e.role === "coordinator") continue;
			const old = before.staff.find((x) => x.id === e.id);
			if (limits(e, next)) {
				if (!old || old.model !== e.model || old.tool !== e.tool || old.tools.join() !== e.tools.join()) await this.effects.writeAgent(e, true);
			} else if (old && limits(old, before)) await this.effects.removeAgent(e);
		}
		this.set(build());
	}
	/** 줄 버퍼(콘솔·도구 기록) */
	append(key, line) {
		const lines = [...this.bufs.get(key) ?? [], line].slice(-200);
		this.bufs.set(key, lines);
		this.watchers.get(key)?.forEach((fn) => fn([...lines]));
	}
	watch(key, fn) {
		const set = this.watchers.get(key) ?? this.watchers.set(key, /* @__PURE__ */ new Set()).get(key);
		set.add(fn);
		fn([...this.bufs.get(key) ?? []]);
		return () => {
			set.delete(fn);
		};
	}
	async install(tool, room) {
		if (this.state.installed.includes(tool.id) || tool.custom && this.state.tools.some((t) => t.id === tool.id)) throw new Error("이미 설치되어 있어요");
		if (!this.state.rooms.some((r) => r.id === room)) throw new Error(`없는 방: ${room}`);
		let t = tool, auth = false;
		await this.commit(() => {
			const s = this.state, installed = [...s.installed, t.id], next = {
				...s,
				installed
			};
			const tools = s.tools.some((x) => x.id === t.id) ? s.tools : [...s.tools, t];
			return {
				tools,
				installed,
				needsAuth: auth ? [...s.needsAuth, t.id] : s.needsAuth,
				placements: [...s.placements, {
					id: `place-${++this.seq}`,
					toolId: t.id,
					room
				}],
				staff: s.staff.map((e) => ({
					...e,
					tools: limits(e, s) ? connectedMcp({
						...next,
						tools
					}) : []
				}))
			};
		}, async () => {
			await this.effects.run(tool.install.argv);
			if (tool.install.via === "mcp") auth = await this.effects.mcpStatus?.(tool.id) === "needsAuth";
			if (tool.custom && tool.install.via === "cli") t = {
				...tool,
				bins: await this.effects.detectBins(tool)
			};
		});
	}
	async getState() {
		return structuredClone(this.state);
	}
	subscribe(fn) {
		this.listeners.add(fn);
		return () => {
			this.listeners.delete(fn);
		};
	}
	async reply(id, run) {
		const d = this.state.decisions.find((x) => x.id === id);
		if (!d) return { accepted: false };
		const { decision, accepted } = run(d);
		if (!accepted) return { accepted };
		const ans = decision.answer;
		const note = () => this.note("결재", `${d.question} → ${ans.text ?? d.cards.find((c) => c.id === ans.cardId).label}`, d.source !== "claude");
		const rest = () => this.state.decisions.filter((x) => x.id !== id);
		if (d.source === "claude") {
			const a = decision.answer;
			const w = this.waiters.get(id);
			this.set({ decisions: rest() }, false);
			if (w) w({ answer: a.text !== void 0 ? `사용자가 직접 적은 답: ${a.text}` : `사용자가 고른 카드: ${d.cards.find((c) => c.id === a.cardId).label} (id: ${a.cardId})` });
			else await this.deliverMessage(`결재 "${d.question}"의 답: ${a.text ?? d.cards.find((c) => c.id === a.cardId).label}`);
			note();
			return { accepted };
		}
		if (d.legacySetup) {
			if (decision.answer.cardId === "redo") {
				const { teamSize, staff, setupStep, decisions, progress } = initialState({});
				for (const e of this.state.staff) if (e.role !== "coordinator") await this.stopWork(e.id);
				await this.commit(() => ({
					teamSize,
					staff: this.withTools(staff),
					setupStep,
					decisions: [...rest(), ...decisions],
					progress
				}), async () => {
					for (const e of this.state.staff.filter((x) => x.role !== "coordinator" && this.limits(x))) await this.effects.removeAgent(e);
				});
				this.setupAnswers = {};
			} else this.set({ decisions: rest() });
			note();
			return { accepted };
		}
		const i = SETUP.findIndex((s) => `setup-${s.id}` === id);
		if (i < 0) {
			this.set({ decisions: rest() });
			note();
			return { accepted };
		}
		const a = decision.answer;
		this.setupAnswers[SETUP[i].id] = {
			cardId: a.cardId,
			text: a.text
		};
		const teamSize = id === "setup-team-size" ? a.cardId ? a.cardId : teamSizeFromText(a.text ?? "") : this.state.teamSize;
		if (i + 1 < SETUP.length) this.set({
			teamSize,
			decisions: [...rest(), setupDecision(i + 1)],
			setupStep: i + 1
		});
		else await this.commit(() => ({
			teamSize,
			decisions: rest(),
			setupStep: null,
			progress: 0,
			staff: this.withTools(createStaff(teamSize ?? "small"))
		}));
		note();
		if (i + 1 >= SETUP.length) this.note("직원", `시작 설정을 마쳤어요. 직원 ${this.state.staff.length}명이 출근했어요. 워커는 일이 생기면 들어와요.`);
		return { accepted };
	}
	askDecision(input) {
		const id = `decision-${crypto.randomUUID()}`;
		const d = createDecision({
			...input,
			id,
			source: "claude"
		});
		this.set({ decisions: [...this.state.decisions, d] }, false);
		return id;
	}
	waitDecision(id, ms, abort) {
		const d = this.state.decisions.find((x) => x.id === id);
		if (!d || d.source !== "claude" || d.movedToChat || this.waiters.has(id)) return Promise.resolve({ chat: true });
		return new Promise((resolve) => {
			const done = (r) => {
				clearTimeout(timer);
				abort?.removeEventListener("abort", toChat);
				this.waiters.delete(id);
				resolve(r);
			};
			const toChat = () => {
				done({ chat: true });
				this.set({ decisions: this.state.decisions.map((x) => x.id === id ? timeOut(x) : x) }, false);
			};
			const timer = setTimeout(toChat, ms);
			this.waiters.set(id, done);
			if (abort?.aborted) toChat();
			else abort?.addEventListener("abort", toChat);
		});
	}
	async answer(id, cardId) {
		return this.reply(id, (d) => answerDecision(d, cardId, "app"));
	}
	async answerText(id, text) {
		return this.reply(id, (d) => answerText(d, text, "app"));
	}
	async sendToCoordinator(text) {
		await this.deliverMessage(text);
	}
	async deliverMessage(text, logText = `나: ${text}`) {
		const id = `msg-${crypto.randomUUID()}`;
		this.set({ log: appendLog(this.state.log, {
			at: (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5),
			kind: "대화",
			text: logText,
			id,
			waiting: true
		}) });
		try {
			await this.effects.deliver(text, id);
		} catch (e) {
			this.set({ log: this.state.log.filter((x) => x.id !== id) });
			throw e;
		}
	}
	/** 다른 AI 직원에게 일을 맡긴다. 서버 전용(MCP·/api/work). 결과는 받은 편지함으로 간다 */
	assignWork(employeeId, task) {
		if (!this.effects.startWork) return "앱이 꺼져 있어요. 직접 하거나 서브에이전트로 맡겨 주세요.";
		const rtOf = (e) => this.state.runtimes.find((r) => r.name === e.tool);
		const e = this.state.staff.find((x) => x.id === employeeId);
		const runtime = e && rtOf(e);
		if (!e || !runtime) return `없는 직원이에요. 맡길 수 있는 직원: ${this.state.staff.filter((x) => rtOf(x) && !rtOf(x).limitTools).map((x) => x.id).join(", ") || "없음"}`;
		if (runtime.limitTools) return `${e.name}: Claude 직원이에요. 서브에이전트로 맡겨 주세요.`;
		if (!isTrusted(runtime, this.state.trustedRuntimes)) {
			if (!this.state.decisions.some((d) => d.status === "open" && d.runtimeTrust === runtime.name)) {
				const d = createDecision({
					id: `runtime-trust-${crypto.randomUUID()}`,
					source: "app",
					risky: true,
					runtimeTrust: runtime.name,
					question: `팀 파일의 프로그램 ${runtime.name}을(를) 이 컴퓨터에서 쓰려면 승인이 필요해요`,
					cards: [{
						id: "open",
						label: "승인 창 열기"
					}, {
						id: "later",
						label: "나중에"
					}]
				});
				this.set({ decisions: [...this.state.decisions, d] }, false);
			}
			return `${e.name}: 이 컴퓨터에서 아직 승인하지 않은 프로그램(${runtime.name})이에요. 사무실 화면의 결재함에서 승인해 주세요.`;
		}
		if (workKind(runtime) === "gemini") {
			const scan = this.effects.inspectGemini?.() ?? { kind: "none" };
			if (scan.kind === "blocked") return `${e.name}: ${scan.reason}`;
			if (scan.kind === "found" && scan.fingerprint !== this.state.trustedGemini) {
				if (!this.state.decisions.some((d) => d.status === "open" && d.geminiTrust)) {
					const d = createDecision({
						id: `gemini-trust-${crypto.randomUUID()}`,
						source: "app",
						risky: true,
						geminiTrust: true,
						question: "이 저장소의 Gemini 설정을 이 컴퓨터에서 쓰려면 승인이 필요해요",
						cards: [{
							id: "open",
							label: "승인 창 열기"
						}, {
							id: "later",
							label: "나중에"
						}]
					});
					this.set({ decisions: [...this.state.decisions, d] }, false);
				}
				return `${e.name}: 이 저장소의 Gemini 설정을 아직 승인하지 않았어요. 사무실 화면의 결재함에서 승인해 주세요.`;
			}
		}
		if (e.working || this.jobs.has(e.id)) return `${e.name}: 지금 일하는 중이에요.`;
		const hhmm = () => (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5);
		const kind = workKind(runtime), key = `c:${e.id}`;
		const patch = (p) => this.set({ staff: this.state.staff.map((x) => x.id === e.id ? {
			...x,
			...p
		} : x) }, false);
		const job = {
			stop() {},
			stopped: false,
			answer: "",
			error: "",
			name: e.name
		};
		this.jobs.set(e.id, job);
		patch({
			status: "일하는 중",
			activity: "think",
			working: true
		});
		this.append(key, `${hhmm()} 일 시작`);
		const on = {
			line: (raw) => {
				try {
					const ev = readWorkLine(kind, raw, hhmm());
					if (!ev) return;
					if (ev.line) this.append(key, ev.line);
					if (ev.status || ev.activity) patch({
						...ev.status && { status: ev.status },
						...ev.activity && { activity: ev.activity }
					});
					if (ev.answer !== void 0) job.answer = (kind === "codex" ? ev.answer : job.answer + ev.answer).slice(-4e3);
					if (ev.error) job.error = ev.error;
				} catch {}
			},
			exit: (r) => {
				if (this.jobs.get(e.id) !== job) return;
				this.jobs.delete(e.id);
				const ok = !job.stopped && r.code === 0;
				const reason = kind === "gemini" && r.code === 173 ? "사용 한도에 걸렸어요" : job.error || r.error || `종료 코드 ${r.code}`;
				const text = workResult(e.name, job.stopped ? { stopped: true } : ok ? {
					ok: true,
					answer: job.answer.trim()
				} : {
					ok: false,
					reason
				});
				this.append(key, `${hhmm()} ${job.stopped ? "일 멈춤" : ok ? "일 끝" : "일 실패"}`);
				patch({
					status: "대기 중",
					activity: null,
					working: false
				});
				this.deliverMessage(text, text).catch((err) => this.note("도구", `${e.name}의 결과를 전하지 못했어요: ${err.message}`, false));
			}
		};
		try {
			job.stop = this.effects.startWork({
				employee: e,
				runtime,
				task
			}, on).stop;
		} catch (err) {
			this.jobs.delete(e.id);
			patch({
				status: "대기 중",
				activity: null,
				working: false
			});
			return `${e.name}: 시작하지 못했어요: ${err.message}`;
		}
		return `${e.name}에게 맡겼어요. 결과는 받은 편지함으로 전해져요.`;
	}
	async stopWork(employeeId) {
		const job = this.jobs.get(employeeId);
		if (!job || job.stopped) return;
		job.stopped = true;
		job.stop();
	}
	/** 앱이 꺼질 때: 돌던 일을 모두 멈추고 코디네이터에게 알린다. 서버 전용 */
	async stopAllWork() {
		const all = [...this.jobs.entries()];
		for (const [id, job] of all) {
			this.jobs.delete(id);
			job.stopped = true;
			job.stop();
			this.set({ staff: this.state.staff.map((x) => x.id === id ? {
				...x,
				status: "대기 중",
				activity: null,
				working: false
			} : x) }, false);
		}
		await Promise.all(all.map(([, job]) => {
			const t = workResult(job.name, { stopped: true }) + " (앱이 꺼졌어요)";
			return this.deliverMessage(t, t).catch((err) => this.note("도구", `${job.name}의 멈춤을 전하지 못했어요: ${err.message}`, false));
		}));
	}
	/** 훅·사용량·전달됨 신호. 저장하지 않는다 */
	signal(s) {
		if (s.kind === "usage") {
			const prev = this.state.usage, usage = {
				fiveHour: s.fiveHour,
				weekly: s.weekly,
				context: s.context
			}, at = (/* @__PURE__ */ new Date()).toISOString();
			this.set({
				usage,
				usageAt: at,
				...s.context !== null && { contextAt: at }
			}, false);
			if (prev.fiveHour !== s.fiveHour || prev.weekly !== s.weekly || prev.context !== s.context) this.effects.saveUsage?.(usage, at).catch((e) => this.note("도구", `사용량을 저장하지 못했어요: ${e.message}`, false));
		} else if (s.kind === "context") {
			const prev = this.state.usage, usage = {
				...prev,
				context: s.context
			};
			this.set({
				usage,
				contextAt: (/* @__PURE__ */ new Date()).toISOString()
			}, false);
			if (prev.context !== s.context) this.effects.saveUsage?.(usage, this.state.usageAt ?? null).catch((e) => this.note("도구", `사용량을 저장하지 못했어요: ${e.message}`, false));
		} else if (s.kind === "delivered") {
			let left = "count" in s ? s.count : 0;
			const hit = (e) => "ids" in s ? !!e.id && s.ids.includes(e.id) : e.waiting === true && left-- > 0;
			this.set({ log: this.state.log.map((e) => hit(e) ? {
				...e,
				waiting: false
			} : e) }, false);
		} else {
			const r = applyHook(this.state.staff, this.busy, s, (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5));
			this.busy = r.busy;
			this.set({ staff: r.staff }, false);
			r.lines.forEach((l) => this.append(l.key, l.line));
		}
	}
	watchConsole(id, fn) {
		return this.watch(`c:${id}`, fn);
	}
	watchToolLog(id, fn) {
		return this.watch(`t:${id}`, fn);
	}
	async approve(approvalId) {
		const a = this.approvals.get(approvalId);
		if (!a) throw new Error(`모르는 승인: ${approvalId}`);
		this.approvals.delete(approvalId);
		const run = this.queue.then(async () => {
			await a.apply();
			this.note(a.kind, a.title);
		});
		this.queue = run.catch(() => {});
		await run;
	}
	async setDisplayLevel(level) {
		if (!this.state.availableLevels.includes(level)) throw new Error(`쓸 수 없는 단계: ${level}`);
		this.set({ displayLevel: level });
	}
	async assignRole(id, change) {
		this.emp(id);
		const rt = change.tool ? this.state.runtimes.find((r) => r.name === change.tool) : void 0;
		if (change.tool && !rt) throw new Error(`없는 AI 프로그램: ${change.tool}`);
		const team = assignRole({
			size: this.state.teamSize ?? "small",
			employees: this.state.staff
		}, id, change);
		await this.commit(() => ({ staff: !rt ? team.employees : team.employees.map((e) => e.id !== id ? e : {
			...e,
			model: rt.models.includes(e.model) ? e.model : rt.models[0],
			tools: rt.limitTools ? this.connectedMcp() : []
		}) }));
	}
	async setEmployeeTool(id, toolId, allowed) {
		const e = this.emp(id);
		if (!this.limits(e)) throw new Error(`${e.tool}은(는) 도구를 골라 줄 수 없어요`);
		if (!this.connectedMcp().includes(toolId)) throw new Error(`연결된 도구가 아니에요: ${toolId}`);
		await this.commit(() => ({ staff: this.state.staff.map((x) => x.id !== id ? x : {
			...x,
			tools: [...x.tools.filter((t) => t !== toolId), ...allowed ? [toolId] : []]
		}) }));
	}
	async moveEmployee(id, roomId) {
		if (!canMove(this.emp(id))) throw new Error("이 직원은 옮길 수 없어요");
		if (!workRooms(this.state.rooms).some((r) => r.id === roomId)) throw new Error("갈 수 없는 방이에요");
		this.edit((e) => ({
			...e,
			home: roomId,
			at: roomId,
			seat: void 0
		}), [id]);
	}
	async setSeat(id, at) {
		this.emp(id);
		this.edit((e) => ({
			...e,
			seat: at
		}), [id]);
	}
	async addRoom(input) {
		const rooms = addRoom(this.state.rooms, input);
		this.set({ rooms });
		return rooms.at(-1).id;
	}
	async resizeRoom(id, size) {
		const r = this.room(id);
		this.set({ rooms: this.state.rooms.map((x) => x === r ? resizeRoom(r, size) : x) });
	}
	async placeTool(toolId, roomId) {
		this.room(roomId);
		const s = this.state;
		if (toolState(this.tool(toolId).id, s.installed, s.disconnected) !== "connected") throw new Error("연결된 도구만 놓을 수 있어요");
		if (s.placements.some((p) => p.toolId === toolId && p.room === roomId)) throw new Error("이 방에 이미 있어요");
		this.set({ placements: [...s.placements, {
			id: `place-${++this.seq}`,
			toolId,
			room: roomId
		}] });
	}
	async movePlacement(id, at) {
		const p = this.place(id);
		this.set({ placements: this.state.placements.map((x) => x === p ? {
			...x,
			at
		} : x) });
	}
	async unplace(id) {
		this.place(id);
		this.set({ placements: this.state.placements.filter((p) => p.id !== id) });
	}
	async setToolBins(toolId, bins) {
		const tool = this.tool(toolId);
		if (!tool.custom || tool.install.via !== "cli") throw new Error("직접 추가한 CLI만 이름을 적을 수 있어요");
		if (!bins.length) throw new Error("명령 이름을 하나 이상 적어 주세요");
		if (this.state.disconnected.includes(toolId)) throw new Error("연결을 끊은 도구는 이름을 바꿀 수 없어요. 먼저 다시 연결해 주세요");
		for (const b of bins) if (!isBinName(b)) throw new Error(`쓸 수 없는 명령 이름이에요: ${b}`);
		this.set({ tools: this.state.tools.map((t) => t.id === toolId ? {
			...t,
			bins: [...bins]
		} : t) });
	}
	async requestInstall(toolId, roomId) {
		const tool = this.tool(toolId);
		if (this.state.installed.includes(toolId)) throw new Error("이미 설치되어 있어요");
		const room = roomId ?? tool.home;
		this.room(room);
		const check = checkInstall(tool, this.effects.installVersion?.(tool));
		if (!check.ok) throw new Error(check.reason);
		const { argv } = tool.install, cmd = argv.join(" ");
		if (!tool.custom && ALLOWLIST.some((t) => t.id === tool.id)) return this.pending("도구", `${tool.name} 설치`, this.installPreview(argv, tool.install.via), () => this.install(tool, room));
		const p = parseInstall(cmd);
		const why = !p.ok ? p.reason : p.argv.length !== argv.length || p.argv.some((a, i) => a !== argv[i]) ? "명령 모양이 바뀌었어요" : "";
		if (why) throw new Error(`팀 파일에 적힌 명령이 검사를 통과하지 못했어요: ${why}`);
		const c7 = context7Check(argv);
		if (!c7.ok) throw new Error(c7.reason);
		return this.pending("도구", `${tool.name} 설치`, this.installPreview(argv, tool.install.via), () => this.install(tool, room), "허용 목록에 없는 도구예요(팀 파일에 적힌 명령). 명령을 꼭 확인하세요", true);
	}
	async requestCustomInstall(command) {
		const p = parseInstall(command);
		if (!p.ok) throw new Error(p.reason);
		if (this.state.tools.some((t) => t.id === p.name || t.install.via === "cli" && t.install.argv.at(-1) === p.name)) throw new Error(`${p.name}은(는) 이미 있는 도구예요`);
		const c7 = context7Check(p.argv);
		if (!c7.ok) throw new Error(c7.reason);
		const tool = {
			id: p.name,
			name: p.name,
			category: "other",
			install: {
				via: p.type,
				argv: p.argv
			},
			custom: true,
			pkg: p.pkg,
			home: "ceo"
		};
		return this.pending("도구", `${p.name} 직접 설치`, this.installPreview(p.argv, p.type), () => this.install(tool, tool.home), "허용 목록에 없는 도구예요. 명령을 꼭 확인하세요");
	}
	/** 첫 줄은 명령 그대로, 뒤에 위험·바뀌는 것, MCP면 받는 직원 */
	installPreview(argv, via) {
		const names = via === "mcp" ? this.state.staff.filter((e) => limits(e, this.state)).map((e) => e.name) : [];
		return [
			argv.join(" "),
			...installRisks(argv, via),
			...names.length ? [`이 도구를 쓸 수 있게 되는 직원: ${names.join(", ")} (직원 창에서 뺄 수 있어요)`] : []
		];
	}
	denyPreview(tool, op) {
		return [".claude/settings.local.json", ...denyRules(tool).map((r) => `permissions.deny ${op} "${r}"`)];
	}
	async requestStatusLine(on) {
		if (!this.effects.setStatusLine) throw new Error("이 환경에서는 상태줄을 걸 수 없어요");
		return this.pending("도구", on ? "상태줄 걸기" : "상태줄 끄기", STATUSLINE_PREVIEW(on), () => this.effects.setStatusLine(on));
	}
	async requestDisconnect(toolId) {
		const tool = this.tool(toolId), s = this.state;
		if (toolState(toolId, s.installed, s.disconnected) !== "connected") throw new Error("연결된 도구가 아니에요");
		const preview = this.denyPreview(tool, "+=");
		assertWritable(".claude/settings.local.json");
		const warn = ["프로그램은 지우지 않아요. 직원들이 이 도구를 못 쓰게 차단 규칙만 더해요", await this.effects.localIgnored() ? "" : "settings.local.json이 .gitignore에 없어요. 커밋하면 다른 사람에게도 적용돼요"].filter(Boolean).join(". ");
		return this.pending("도구", `${tool.name} 연결 끊기`, preview, async () => {
			if (toolState(toolId, this.state.installed, this.state.disconnected) !== "connected") throw new Error("연결된 도구가 아니에요");
			await this.commit(() => ({
				disconnected: [...this.state.disconnected, toolId],
				staff: this.state.staff.map((e) => ({
					...e,
					tools: e.tools.filter((t) => t !== toolId)
				}))
			}), () => this.effects.setDeny(denyRules(this.tool(toolId)), []));
		}, warn);
	}
	async requestReconnect(toolId) {
		const tool = this.tool(toolId);
		if (!this.state.disconnected.includes(toolId)) throw new Error("끊어진 도구가 아니에요");
		const preview = this.denyPreview(tool, "-=");
		assertWritable(".claude/settings.local.json");
		return this.pending("도구", `${tool.name} 다시 연결`, preview, async () => {
			if (!this.state.disconnected.includes(toolId)) throw new Error("끊어진 도구가 아니에요");
			await this.commit(() => {
				const next = {
					...this.state,
					disconnected: this.state.disconnected.filter((t) => t !== toolId)
				};
				return {
					disconnected: next.disconnected,
					staff: next.staff.map((e) => ({
						...e,
						tools: limits(e, next) ? connectedMcp(next) : []
					}))
				};
			}, () => this.effects.setDeny([], denyRules(this.tool(toolId))));
		});
	}
	async recheckTool(toolId) {
		if (this.tool(toolId).install.via !== "mcp" || !this.state.installed.includes(toolId)) throw new Error("설치된 MCP 도구만 다시 확인할 수 있어요");
		const st = await this.effects.mcpStatus?.(toolId);
		if (!st || st === "unknown") return;
		const rest = this.state.needsAuth.filter((t) => t !== toolId);
		this.set({ needsAuth: st === "needsAuth" ? [...rest, toolId] : rest }, false);
	}
	async requestDelete(toolId) {
		const tool = this.tool(toolId);
		if (!this.state.installed.includes(toolId)) throw new Error("설치된 도구가 아니에요");
		const argv = uninstallArgv(tool);
		if (!argv) throw new Error("지우는 방법을 알 수 없는 도구예요");
		return this.pending("도구", `${tool.name} 삭제`, [argv.join(" ")], async () => {
			if (!this.state.installed.includes(toolId)) throw new Error("설치된 도구가 아니에요");
			const rules = this.state.disconnected.includes(toolId) ? denyRules(tool) : [];
			await this.commit(() => {
				const s = this.state;
				return {
					installed: s.installed.filter((t) => t !== toolId),
					disconnected: s.disconnected.filter((t) => t !== toolId),
					needsAuth: s.needsAuth.filter((t) => t !== toolId),
					placements: s.placements.filter((p) => p.toolId !== toolId),
					tools: tool.custom ? s.tools.filter((t) => t.id !== toolId) : s.tools,
					staff: s.staff.map((e) => ({
						...e,
						tools: e.tools.filter((t) => t !== toolId)
					}))
				};
			}, async () => {
				await this.effects.run(argv);
				if (rules.length) await this.effects.setDeny([], rules);
			});
		}, tool.install.via === "mcp" ? "Claude Code에서 MCP 등록을 지워요" : "프로그램을 컴퓨터에서 지워요");
	}
	async requestAddEmployee(input) {
		const name = input.name.trim();
		if (![
			"coordinator",
			"operator",
			"worker",
			"advisor",
			"reviewer"
		].includes(input.role)) throw new Error("알 수 없는 역할이에요");
		if (!name) throw new Error("이름을 입력해 주세요");
		if (/[/\\\n\r;&|`$<>]|\.\./.test(name)) throw new Error("이름에 쓸 수 없는 글자가 있어요 (/ \\ .. ; & | ` $ < > 줄바꿈)");
		if (this.state.staff.some((e) => e.name.toLowerCase() === name.toLowerCase())) throw new Error("이미 있는 이름이에요");
		const rt = this.state.runtimes.find((r) => r.name === input.tool);
		if (!rt) throw new Error(`없는 AI 프로그램: ${input.tool}`);
		if (!rt.models.includes(input.model)) throw new Error("쓸 수 없는 모델이에요");
		if (!workRooms(this.state.rooms).some((r) => r.id === input.room)) throw new Error("배정할 수 없는 방이에요");
		const id = `${input.role}-${++this.seq}`;
		assertWritable(agentPath({ id }));
		return this.pending("직원", `${name} 채용`, previewAddEmployee({
			...input,
			name,
			id
		}, this.state.rooms), async () => {
			if (this.state.staff.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Error("이미 있는 이름이에요");
			if (!workRooms(this.state.rooms).some((r) => r.id === input.room)) throw new Error("배정할 수 없는 방이에요");
			const e = {
				id,
				role: input.role,
				name,
				model: input.model,
				tool: input.tool,
				status: "대기 중",
				home: input.room,
				at: input.room,
				activity: null,
				tools: rt.limitTools ? this.connectedMcp() : []
			};
			await this.commit(() => ({ staff: [...this.state.staff, e] }));
		});
	}
	async requestRemoveEmployees(ids) {
		const ok = removable(this.state.staff);
		const gone = ids.map((id) => ok.find((e) => e.id === id) ?? this.fail(`내보낼 수 없는 직원: ${id}`));
		return this.pending("직원", `${gone.map((e) => e.name).join(", ")} 내보내기`, gone.flatMap((e) => [`${agentPath(e)} 삭제`, `harness-team.json: ${e.name} 항목 삭제`]), async () => {
			const cur = removable(this.state.staff);
			if (ids.some((id) => !cur.some((e) => e.id === id))) throw new Error("이미 없는 직원이 있어요");
			for (const id of ids) await this.stopWork(id);
			await this.commit(() => ({ staff: this.state.staff.filter((e) => !ids.includes(e.id)) }), async () => {
				for (const e of cur.filter((x) => ids.includes(x.id) && this.limits(x))) await this.effects.removeAgent(e);
			});
		});
	}
	async requestAddRuntime(input) {
		const rt = validateRuntime(input, this.state.runtimes);
		if ("error" in rt) throw new Error(rt.error);
		return this.pending("도구", `${rt.name} 프로그램 추가`, previewAddRuntime(rt), async () => {
			if (this.state.runtimes.some((r) => r.name === rt.name)) throw new Error("이미 있는 이름이에요");
			const t = {
				name: rt.name,
				argv: rt.argv
			};
			await this.commit(() => ({
				runtimes: [...this.state.runtimes, rt],
				trustedRuntimes: [...this.state.trustedRuntimes, t]
			}), async () => {
				await this.effects.trustRuntime?.(t);
			});
		});
	}
	async requestTrustRuntime(name) {
		const rt = this.state.runtimes.find((r) => r.name === name);
		if (!rt) throw new Error("없는 프로그램이에요");
		if (isTrusted(rt, this.state.trustedRuntimes)) throw new Error("이미 승인한 프로그램이에요");
		const t = {
			name,
			argv: [...rt.argv]
		};
		return this.pending("도구", `${name} 프로그램 승인`, [t.argv.join(" "), ...workKind(rt) !== "other" ? [`실제로 실행되는 모양: ${workArgv(rt, "프로그램 기본값", "<할 일 내용>", "<프로젝트 폴더>").join(" ")}`] : []], async () => {
			const cur = this.state.runtimes.find((r) => r.name === name);
			if (!cur || cur.argv.length !== t.argv.length || cur.argv.some((a, i) => a !== t.argv[i])) throw new Error("프로그램 명령이 바뀌었어요. 승인 창을 다시 열어 주세요");
			if (isTrusted(cur, this.state.trustedRuntimes)) return;
			await this.commit(() => ({
				trustedRuntimes: [...this.state.trustedRuntimes, t],
				decisions: this.state.decisions.filter((d) => !(d.status === "open" && d.runtimeTrust === name))
			}), async () => {
				await this.effects.trustRuntime?.(t);
			});
		}, "팀 파일에 적힌 프로그램이에요. 승인하면 직원에게 일을 맡길 때 이 명령이 실행돼요. 명령을 꼭 확인하세요" + (runsProjectContent(workArgv(rt, "프로그램 기본값", "<할 일 내용>", "<프로젝트 폴더>")) ? " 이 명령은 프로젝트 안의 파일이나 맡기는 내용을 코드로 실행할 수 있어요. 파일이 바뀌어도 다시 묻지 않아요" : ""), true);
	}
	async requestTrustGemini() {
		const scan = this.effects.inspectGemini?.() ?? { kind: "none" };
		if (scan.kind === "none") throw new Error("승인할 Gemini 설정이 없어요");
		if (scan.kind === "blocked") throw new Error(scan.reason);
		if (scan.fingerprint === this.state.trustedGemini) throw new Error("이미 승인한 설정이에요");
		const fp = scan.fingerprint;
		return this.pending("도구", "Gemini 설정 승인", geminiPreview(scan.files), async () => {
			const cur = this.effects.inspectGemini?.();
			if (cur?.kind !== "found" || cur.fingerprint !== fp) throw new Error("설정이 바뀌었어요. 승인 창을 다시 열어 주세요");
			await this.commit(() => ({
				trustedGemini: fp,
				decisions: this.state.decisions.filter((d) => !(d.status === "open" && d.geminiTrust))
			}), async () => {
				await this.effects.trustGemini?.(fp);
			});
		}, "이 저장소에 들어 있는 Gemini 설정이에요. 승인하면 Gemini 직원이 일할 때 이 명령들이 실행될 수 있어요. 내용을 꼭 확인하세요", true);
	}
	async requestRemoveRooms(ids, moves) {
		const { rooms, staff } = this.state;
		removeRooms(rooms, ids, Object.fromEntries(staff.filter((e) => e.home && ids.includes(e.home)).map((e) => [e.id, e.home])), moves);
		const names = (rs) => rs.map((id) => rooms.find((r) => r.id === id)?.name ?? id).join(", ");
		return this.pending("직원", `${names(ids)} 지우기`, previewRemoveRooms(ids, moves, rooms, staff), async () => {
			const cur = this.state, gone = new Set(ids);
			const now = Object.fromEntries(cur.staff.filter((e) => e.home && gone.has(e.home)).map((e) => [e.id, e.home]));
			const dest = (e) => moves[e.id] && !gone.has(moves[e.id]) ? moves[e.id] : suggestRoom(e.role, cur.rooms, gone);
			const to = Object.fromEntries(cur.staff.filter((e) => e.id in now).map((e) => [e.id, dest(e)]));
			const left = removeRooms(cur.rooms, ids, now, to);
			const fallback = workRooms(left)[0].id;
			await this.commit(() => ({
				rooms: left,
				placements: this.state.placements.filter((p) => !ids.includes(p.room)),
				tools: this.state.tools.map((t) => ids.includes(t.home) ? {
					...t,
					home: fallback
				} : t),
				staff: this.state.staff.map((e) => e.home && ids.includes(e.home) ? {
					...e,
					home: to[e.id],
					at: to[e.id],
					seat: void 0
				} : e)
			}));
		});
	}
};
// src/server/files.ts
var seq = 0;
var ProjectFiles = class {
	root;
	constructor(root) {
		this.root = root;
	}
	abs(rel) {
		return join(this.root, rel);
	}
	async read(rel) {
		try {
			return await readFile(this.abs(rel), "utf8");
		} catch (e) {
			if (e.code === "ENOENT") return null;
			throw e;
		}
	}
	async write(rel, text, mode) {
		assertWritable(rel);
		const path = this.abs(rel), tmp = `${path}.${process.pid}.${++seq}.tmp`;
		await mkdir(dirname(path), { recursive: true });
		try {
			await writeFile(tmp, text, { mode });
			await rename(tmp, path);
		} catch (e) {
			await rm(tmp, { force: true });
			throw e;
		}
	}
	async append(rel, text) {
		assertWritable(rel);
		await mkdir(dirname(this.abs(rel)), { recursive: true });
		await appendFile(this.abs(rel), text);
	}
	async remove(rel) {
		assertWritable(rel);
		await rm(this.abs(rel), { force: true });
	}
};
// src/server/http.ts
/** OfficeApi의 Promise 메서드 전부. subscribe·watch*는 SSE로 낸다. */
var CALLABLE = /* @__PURE__ */ new Set([
	"getState",
	"answer",
	"answerText",
	"sendToCoordinator",
	"assignRole",
	"setEmployeeTool",
	"moveEmployee",
	"setSeat",
	"addRoom",
	"resizeRoom",
	"placeTool",
	"movePlacement",
	"unplace",
	"requestInstall",
	"requestCustomInstall",
	"requestStatusLine",
	"requestDisconnect",
	"requestReconnect",
	"requestDelete",
	"recheckTool",
	"setToolBins",
	"requestAddEmployee",
	"requestRemoveEmployees",
	"requestAddRuntime",
	"requestTrustRuntime",
	"requestTrustGemini",
	"requestRemoveRooms",
	"approve",
	"setDisplayLevel",
	"stopWork"
]);
var MAX_BODY = 1048576;
var CODE_TTL = 6e4;
var KEEPALIVE = 15e3;
var MIME = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".ico": "image/x-icon",
	".woff2": "font/woff2",
	".map": "application/json"
};
var same = (a, b) => {
	const x = Buffer.from(a), y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
};
var str = (v, max) => typeof v === "string" && v.length >= 1 && v.length <= max;
var askShape = (b) => !!b && str(b.question, 500) && typeof b.risky === "boolean" && (b.open === void 0 || typeof b.open === "boolean") && Array.isArray(b.cards) && b.cards.every((c) => !!c && typeof c.id === "string" && typeof c.label === "string" && (c.detail === void 0 || typeof c.detail === "string") && (c.recommended === void 0 || typeof c.recommended === "boolean"));
async function startServer(opts) {
	const { api, token, core } = opts;
	const root = opts.webRoot && resolve(opts.webRoot);
	const codes = /* @__PURE__ */ new Map();
	let port = 0;
	const issueCode = () => {
		const now = Date.now();
		for (const [c, exp] of codes) if (exp <= now) codes.delete(c);
		const code = randomBytes(16).toString("hex");
		codes.set(code, now + CODE_TTL);
		return code;
	};
	const redeem = (code) => {
		const exp = codes.get(code);
		codes.delete(code);
		return exp !== void 0 && exp > Date.now();
	};
	const send = (res, status, body, type = "text/plain; charset=utf-8", extra = {}) => {
		res.writeHead(status, {
			"Content-Type": type,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'self'",
			...extra
		});
		res.end(body);
	};
	const json = (res, status, v) => send(res, status, JSON.stringify(v), "application/json");
	const forbid = (res, msg = "접근할 수 없어요.") => send(res, 403, msg);
	const bearerOk = (req) => {
		const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
		return !!m && same(m[1], token);
	};
	const cookieOk = (req) => {
		for (const part of (req.headers.cookie ?? "").split(";")) {
			const i = part.indexOf("=");
			if (i > 0 && part.slice(0, i).trim() === "office_token") return same(part.slice(i + 1).trim(), token);
		}
		return false;
	};
	const hostOriginOk = (req) => {
		const host = req.headers.host, origin = req.headers.origin;
		if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false;
		return origin === void 0 || origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
	};
	const readBody = (req, res) => new Promise((done) => {
		const chunks = [];
		let size = 0, over = false;
		req.on("data", (c) => {
			if (over) return;
			size += c.length;
			if (size > MAX_BODY) {
				over = true;
				send(res, 413, "본문이 너무 커요.", "text/plain; charset=utf-8", { Connection: "close" });
				done(null);
			} else chunks.push(c);
		});
		req.on("end", () => {
			if (!over) done(Buffer.concat(chunks).toString("utf8"));
		});
		req.on("error", () => done(null));
	});
	const sse = (req, res, subscribe) => {
		res.writeHead(200, {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff",
			"Content-Security-Policy": "default-src 'self'",
			Connection: "keep-alive"
		});
		res.write(": ok\n\n");
		const off = subscribe((event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
		const timer = setInterval(() => res.write(": keepalive\n\n"), KEEPALIVE);
		res.on("close", () => {
			clearInterval(timer);
			off();
		});
	};
	const serveStatic = async (pathname, res) => {
		if (!root) return send(res, 404, "화면 파일이 없어요. pnpm build를 먼저 실행하세요.");
		let rel;
		try {
			rel = decodeURIComponent(pathname);
		} catch {
			return send(res, 400, "잘못된 주소예요.");
		}
		if (rel.includes("\0")) return send(res, 400, "잘못된 주소예요.");
		let file = resolve(join(root, rel));
		if (file !== root && !file.startsWith(root + sep)) file = join(root, "index.html");
		let data;
		try {
			data = await readFile(file);
		} catch {
			file = join(root, "index.html");
			try {
				data = await readFile(file);
			} catch {
				return send(res, 404, "화면 파일이 없어요.");
			}
		}
		send(res, 200, data, MIME[extname(file)] ?? "application/octet-stream");
	};
	const handle = async (req, res) => {
		if (!hostOriginOk(req)) return forbid(res);
		const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
		const { pathname } = url, method = req.method ?? "GET";
		if (method === "GET" && pathname === "/" && url.searchParams.has("code")) {
			if (!redeem(url.searchParams.get("code"))) {
				if (cookieOk(req)) return send(res, 302, "", "text/plain; charset=utf-8", { Location: "/" });
				return forbid(res, "코드가 맞지 않거나 만료됐어요. 터미널에서 /harness-office:open을 다시 실행해 새 주소로 열어 주세요.");
			}
			return send(res, 302, "", "text/plain; charset=utf-8", {
				Location: "/",
				"Set-Cookie": `office_token=${token}; HttpOnly; SameSite=Strict; Path=/`
			});
		}
		if (pathname === "/api/code") {
			if (method !== "POST") return send(res, 405, "");
			if (!bearerOk(req)) return forbid(res);
			return json(res, 200, { code: issueCode() });
		}
		const wait = /^\/api\/decision\/([^/]+)\/wait$/.exec(pathname);
		if (pathname === "/api/signal" || pathname === "/api/decision" || pathname === "/api/work" || wait) {
			if (!bearerOk(req)) return forbid(res);
			if (!core) return send(res, 404, "없는 주소예요.");
			if (wait) {
				if (method !== "GET") return send(res, 405, "");
				let id;
				try {
					id = decodeURIComponent(wait[1]);
				} catch {
					return send(res, 400, "잘못된 주소예요.");
				}
				const ac = new AbortController();
				res.on("close", () => ac.abort());
				const r = await core.waitDecision(id, opts.decisionWaitMs ?? 18e4, ac.signal);
				return res.destroyed ? void 0 : json(res, 200, r);
			}
			if (method !== "POST") return send(res, 405, "");
			const body = await readBody(req, res);
			if (body === null) return;
			let v;
			try {
				v = JSON.parse(body);
			} catch {
				return send(res, 400, "JSON이 아니에요.");
			}
			if (pathname === "/api/signal") {
				const s = parseSignal(v);
				if (!s) return send(res, 400, "신호 모양이 틀려요.");
				core.signal(s);
				return send(res, 204, "");
			}
			if (pathname === "/api/work") {
				if (!v || typeof v.employee !== "string" || !/^[a-z0-9-]{1,40}$/.test(v.employee) || typeof v.task !== "string" || !v.task.trim() || v.task.length > 8e3) return send(res, 400, "직원과 할 일 모양이 틀려요.");
				return json(res, 200, { text: core.assignWork(v.employee, v.task) });
			}
			if (!askShape(v)) return send(res, 400, "결재 모양이 틀려요.");
			try {
				return json(res, 200, { id: core.askDecision({
					question: v.question,
					cards: v.cards,
					risky: v.risky,
					open: v.open
				}) });
			} catch (e) {
				return send(res, 400, e instanceof Error ? e.message : String(e));
			}
		}
		if (!bearerOk(req) && !cookieOk(req)) return forbid(res, "터미널에 나온 주소로 다시 열어 주세요.");
		if (!pathname.startsWith("/api/")) {
			if (method !== "GET" && method !== "HEAD") return send(res, 405, "");
			return serveStatic(pathname, res);
		}
		if (pathname === "/api/health" && method === "GET") return json(res, 200, { ok: true });
		if (pathname === "/api/events" && method === "GET") return sse(req, res, (write) => api.subscribe((s) => write("state", s)));
		if (pathname === "/api/watch" && method === "GET") {
			const id = url.searchParams.get("id"), kind = url.searchParams.get("kind");
			if (!id || kind !== "console" && kind !== "tool") return send(res, 400, "kind와 id가 필요해요.");
			return sse(req, res, (write) => (kind === "console" ? api.watchConsole : api.watchToolLog).call(api, id, (lines) => write("lines", lines)));
		}
		if (pathname === "/api/call" && method === "POST") {
			const body = await readBody(req, res);
			if (body === null) return;
			let call;
			try {
				call = JSON.parse(body);
			} catch {
				return send(res, 400, "JSON이 아니에요.");
			}
			if (!call || typeof call.method !== "string" || !CALLABLE.has(call.method)) return send(res, 400, "모르는 method예요.");
			if (call.args !== void 0 && !Array.isArray(call.args)) return send(res, 400, "args는 배열이어야 해요.");
			try {
				const value = await api[call.method](...call.args ?? []);
				return json(res, 200, {
					ok: true,
					value: value ?? null
				});
			} catch (e) {
				return json(res, 200, {
					ok: false,
					error: e instanceof Error ? e.message : String(e)
				});
			}
		}
		send(res, 404, "없는 주소예요.");
	};
	const server = createServer((req, res) => {
		handle(req, res).catch(() => {
			if (!res.headersSent) send(res, 500, "서버 오류");
			else res.end();
		});
	});
	await new Promise((ok, fail) => {
		server.once("error", fail);
		server.listen(opts.port ?? 0, "127.0.0.1", ok);
	});
	port = server.address().port;
	return {
		port,
		issueCode,
		close: () => new Promise((done) => {
			server.close(() => done());
			server.closeAllConnections();
		})
	};
}
// src/server/listen.ts
/** 저장해 둔 포트를 다시 쓰고, 이미 쓰고 있으면 빈 포트로 넘어간다(열린 탭이 같은 주소로 다시 붙게) */
async function startPreferring(opts, port) {
	try {
		return await startServer({
			...opts,
			port
		});
	} catch (e) {
		if (port === void 0 || e.code !== "EADDRINUSE") throw e;
		return startServer({
			...opts,
			port: 0
		});
	}
}
// src/domain/teamFile.ts
var TEAM_FILE = ".claude/harness-team.json";
var LOCAL_FILE = ".claude/harness-office/local.json";
function toFiles(state, setupAnswers) {
	const staff = state.staff.map(({ activity: _a, status: _s, at: _at, leaving: _l, working: _w, ...e }) => ({
		...e,
		at: e.home
	}));
	return {
		team: {
			version: 1,
			teamSize: state.teamSize,
			setupStep: state.setupStep,
			setupAnswers,
			rooms: state.rooms,
			staff,
			placements: state.placements,
			runtimes: state.runtimes,
			customTools: state.tools.filter((t) => t.custom),
			displayLevel: state.displayLevel
		},
		local: {
			version: 1,
			installed: state.installed,
			disconnected: state.disconnected
		}
	};
}
var bad = (file, key) => {
	throw new Error(`${file}의 모양이 맞지 않아요: ${key}`);
};
function read(file, text, shape) {
	let v;
	try {
		v = JSON.parse(text);
	} catch {
		return bad(file, "JSON");
	}
	if (!v || typeof v !== "object" || Array.isArray(v)) return bad(file, "JSON");
	const o = v;
	if (o.version !== 1) bad(file, "version");
	for (const [k, ok] of Object.entries(shape)) if (!ok(o[k])) bad(file, k);
	return o;
}
var arr = (v) => Array.isArray(v);
var strs = (v) => arr(v) && v.every((x) => typeof x === "string");
var obj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function parseTeamFile(text) {
	return read(TEAM_FILE, text, {
		teamSize: (v) => v === null || v === "small" || v === "large",
		setupStep: (v) => v === null || typeof v === "number",
		setupAnswers: obj,
		rooms: arr,
		staff: arr,
		placements: arr,
		runtimes: arr,
		customTools: (v) => arr(v) && v.every((t) => obj(t) && typeof t.id === "string" && obj(t.install) && strs(t.install.argv)),
		displayLevel: (v) => v === 1 || v === 2 || v === 3
	});
}
/** 하네스 v1.2가 만든 옛 팀 파일 `{ "teamSize": … }`이면 그 규모를, 아니면 null을 준다. */
function legacyTeamSize(text) {
	try {
		const o = JSON.parse(text);
		return o && typeof o === "object" && !("version" in o) && (o.teamSize === "small" || o.teamSize === "large") ? o.teamSize : null;
	} catch {
		return null;
	}
}
function parseLocalFile(text) {
	return read(LOCAL_FILE, text, {
		installed: strs,
		disconnected: strs
	});
}
// src/domain/usage.ts
var USAGE_FILE = ".claude/harness-office/usage.json";
var pct = (v) => v === null || typeof v === "number" && v >= 0 && v <= 100;
/** 깨졌거나 모양이 틀리면 null */
function parseUsageFile(text) {
	try {
		const j = JSON.parse(text);
		if (j?.version !== 1 || !pct(j.fiveHour) || !pct(j.weekly) || !pct(j.context)) return null;
		if (j.at !== null && typeof j.at !== "string") return null;
		return {
			usage: {
				fiveHour: j.fiveHour,
				weekly: j.weekly,
				context: j.context
			},
			at: j.at
		};
	} catch {
		return null;
	}
}
// src/server/trustFile.ts
var defaultPath = () => join(homedir(), ".harness-office", "trust.json");
var trustPath = () => {
	const e = process.env.HARNESS_OFFICE_TRUST;
	return e && isAbsolute(e) ? e : defaultPath();
};
var key = (root) => realpath(root).catch(() => resolve(root));
var isTrust = (t) => !!t && typeof t === "object" && typeof t.name === "string" && Array.isArray(t.argv) && t.argv.every((a) => typeof a === "string");
/** corrupt: 파일은 있는데 읽을 수 없는 내용 */
async function readAll(path) {
	let text;
	try {
		text = await readFile(path, "utf8");
	} catch {
		return {
			all: {},
			corrupt: false
		};
	}
	try {
		const v = JSON.parse(text);
		if (v && typeof v === "object" && !Array.isArray(v)) return {
			all: v,
			corrupt: false
		};
	} catch {}
	return {
		all: {},
		corrupt: true
	};
}
var entries = (all, k) => {
	const p = all.projects && typeof all.projects === "object" ? all.projects[k] : void 0;
	return Array.isArray(p?.runtimes) ? p.runtimes.filter(isTrust) : [];
};
async function readTrusted(root) {
	return entries((await readAll(trustPath())).all, await key(root));
}
var project = (all, k) => all.projects && typeof all.projects === "object" ? all.projects[k] : void 0;
async function readGeminiTrust(root) {
	const f = project((await readAll(trustPath())).all, await key(root))?.gemini?.fingerprint;
	return typeof f === "string" ? f : null;
}
/** 프로젝트 항목 하나를 고쳐 쓴다. edit이 null을 돌려주면 쓰지 않는다. 항목의 다른 키는 지킨다 */
async function updateProject(root, edit) {
	const path = trustPath(), [{ all, corrupt }, k] = [await readAll(path), await key(root)];
	const next = edit(project(all, k) ?? {}, all);
	if (!next) return;
	const projects = {
		...all.projects && typeof all.projects === "object" ? all.projects : {},
		[k]: next
	};
	const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
	try {
		await mkdir(dirname(path), { recursive: true });
		if (corrupt) await rename(path, `${path}.broken-${Date.now()}`);
		await writeFile(tmp, JSON.stringify({
			...all,
			version: 1,
			projects
		}, null, 2) + "\n");
		await rename(tmp, path);
	} catch {
		await rm(tmp, { force: true }).catch(() => {});
		throw new Error(`이 컴퓨터에 승인 기록을 쓰지 못했어요(${path}). 폴더 권한을 확인해 주세요`);
	}
}
var addTrusted = (root, rt) => updateProject(root, (cur) => {
	const list = Array.isArray(cur.runtimes) ? cur.runtimes.filter(isTrust) : [];
	if (list.some((t) => t.name === rt.name && t.argv.join("\0") === rt.argv.join("\0"))) return null;
	return {
		...cur,
		runtimes: [...list, {
			name: rt.name,
			argv: rt.argv
		}]
	};
});
var setGeminiTrust = (root, fingerprint) => updateProject(root, (cur) => ({
	...cur,
	gemini: { fingerprint }
}));
// src/server/loadState.ts
var MCP_TIMEOUT = 1e4;
var mcpGet = (id, root, runner) => runner.run([
	"claude",
	"mcp",
	"get",
	id
], {
	cwd: root,
	timeoutMs: MCP_TIMEOUT
}).catch(() => ({
	code: -1,
	stdout: "",
	stderr: ""
}));
/** 설치 여부와, MCP는 이때 읽은 출력(상태 확인에 다시 쓴다) */
var installedOn = async (tools, root, runner) => {
	return (await Promise.all(tools.map(async (t) => {
		if (t.install.via === "mcp") {
			const r = await mcpGet(t.id, root, runner);
			return {
				id: t.id,
				ok: r.code === 0,
				out: r.stdout
			};
		}
		return {
			id: t.id,
			ok: (await runner.run(["which", t.bins?.[0] ?? t.install.argv.at(-1)], { cwd: root })).code === 0,
			out: void 0
		};
	}))).filter((f) => f.ok);
};
var usageOf = (text) => {
	const p = parseUsageFile(text ?? "");
	return p ? {
		usage: p.usage,
		usageAt: p.at
	} : { usage: {
		fiveHour: null,
		weekly: null,
		context: null
	} };
};
var CATEGORIES = [
	"docs",
	"chat",
	"code",
	"deploy",
	"db",
	"other"
];
/** 팀 파일의 직접 추가 도구는 직접 추가할 때와 같은 검사를 거쳐 다시 만든다. 통과 못 하면 버린다 */
function normalizeCustomTools(raw, rooms) {
	const out = [], inert = /* @__PURE__ */ new Set();
	const dflt = (t) => ({
		category: CATEGORIES.includes(t.category) ? t.category : "other",
		home: rooms.some((r) => r.id === t.home) ? t.home : "ceo"
	});
	for (const t of raw) {
		const argv = t.install.argv, p = parseInstall(argv.join(" "));
		if (!p.ok || p.argv.length !== argv.length || p.argv.some((a, i) => a !== argv[i])) {
			if (!/^[\w-]+$/.test(t.id) || ALLOWLIST.some((a) => a.id === t.id) || out.some((o) => o.id === t.id)) continue;
			out.push({
				id: t.id,
				name: typeof t.name === "string" ? t.name : t.id,
				install: {
					via: "cli",
					argv
				},
				custom: true,
				...dflt(t)
			});
			inert.add(t.id);
			continue;
		}
		if (ALLOWLIST.some((a) => a.id === p.name) || out.some((o) => o.id === p.name)) continue;
		const bins = Array.isArray(t.bins) && t.bins.every((b) => typeof b === "string" && isBinName(b)) ? t.bins : void 0;
		out.push({
			id: p.name,
			name: p.name,
			install: {
				via: p.type,
				argv: p.argv
			},
			pkg: p.pkg,
			custom: true,
			...dflt(t),
			...bins?.length ? { bins } : {}
		});
	}
	return {
		tools: out,
		inert
	};
}
async function loadState(root, runner) {
	const files = new ProjectFiles(root);
	const [teamText, localText] = [await files.read(TEAM_FILE), await files.read(LOCAL_FILE)];
	const legacy = teamText === null ? null : legacyTeamSize(teamText);
	const team = teamText === null || legacy ? null : parseTeamFile(teamText);
	const local = localText === null ? null : parseLocalFile(localText);
	const base = initialState(team ? { setupDone: true } : legacy ? {
		setupDone: true,
		teamSize: legacy
	} : {});
	const custom = normalizeCustomTools(team?.customTools ?? [], team?.rooms ?? []);
	const tools = [...ALLOWLIST.map((t) => structuredClone(t)), ...custom.tools];
	const real = (id) => !custom.inert.has(id);
	const detected = local?.installed ? null : await installedOn(tools.filter((t) => real(t.id)), root, runner);
	const installed = (local?.installed ?? detected.map((f) => f.id)).filter(real);
	const mcp = tools.filter((t) => t.install.via === "mcp" && installed.includes(t.id));
	const needsAuth = detected ? mcp.filter((t) => {
		const out = detected.find((f) => f.id === t.id)?.out;
		return out && mcpStatusOf(out) === "needsAuth";
	}).map((t) => t.id) : [];
	const state = {
		...base,
		trustedRuntimes: await readTrusted(root),
		trustedGemini: await readGeminiTrust(root),
		tools,
		installed,
		needsAuth,
		disconnected: (local?.disconnected ?? []).filter(real),
		...usageOf(await files.read(USAGE_FILE)),
		placements: team ? team.placements.filter((p) => real(p.toolId)) : base.placements.filter((p) => installed.includes(p.toolId))
	};
	if (team) Object.assign(state, {
		teamSize: team.teamSize,
		rooms: team.rooms,
		runtimes: withDefaultRuntimes(teamRuntimes(team.runtimes)),
		displayLevel: team.displayLevel,
		setupStep: team.setupStep,
		decisions: team.setupStep === null ? [] : [setupDecision(team.setupStep)],
		progress: team.setupStep === null ? 0 : null,
		staff: team.staff.map((e) => ({
			...e,
			status: "대기 중",
			activity: null,
			at: e.home,
			working: false
		}))
	});
	if (legacy) state.decisions = [legacySetupDecision(legacy)];
	return {
		state,
		setupAnswers: team?.setupAnswers ?? {},
		authCheck: detected ? [] : mcp.map((t) => t.id)
	};
}
// plugins/harness-office/statusline.mjs?raw
var statusline_default = "// Claude Code statusLine: 사용량을 앱 서버로 보내고, 원래 상태줄(또는 기본 문구)을 출력한다. 항상 비어 있지 않은 출력, 종료 코드 0.\nimport { spawn } from 'node:child_process';\nimport { readFileSync } from 'node:fs';\nimport { homedir } from 'node:os';\nimport { dirname, join } from 'node:path';\nimport { fileURLToPath } from 'node:url';\n\nconst DEFAULT = '하네스 오피스';\nconst here = dirname(fileURLToPath(import.meta.url));\nconst project = join(here, '..', '..');\nconst readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };\nconst isOurs = (v) => typeof v?.command === 'string' && v.command.includes('harness-office/statusline.mjs');\nconst pct = (v) => (typeof v === 'number' && v >= 0 && v <= 100 ? v : null);\n\nfunction originalCommand() {\n  const cands = [\n    readJson(join(here, 'statusline.json')),\n    readJson(join(project, '.claude', 'settings.json'))?.statusLine,\n    readJson(join(homedir(), '.claude', 'settings.json'))?.statusLine,\n  ];\n  const hit = cands.find((c) => c && typeof c.command === 'string' && c.command && !isOurs(c));\n  return hit?.command;\n}\n\nasync function send(input) {\n  const server = readJson(join(here, 'server.json'));\n  if (!server) return;\n  const body = { kind: 'usage', fiveHour: pct(input?.rate_limits?.five_hour?.used_percentage), weekly: pct(input?.rate_limits?.seven_day?.used_percentage), context: pct(input?.context_window?.used_percentage) };\n  await fetch(`http://127.0.0.1:${server.port}/api/signal`, {\n    method: 'POST',\n    headers: { 'content-type': 'application/json', authorization: `Bearer ${server.token}` },\n    body: JSON.stringify(body),\n    signal: AbortSignal.timeout(1000),\n  });\n}\n\n// 사용자가 직접 설정한 명령이라 셸로 실행한다(Claude Code와 같다).\nfunction runOriginal(cmd, stdin) {\n  return new Promise((resolve) => {\n    let out = '';\n    const done = (v) => { clearTimeout(timer); resolve(v); };\n    const child = spawn(cmd, { shell: true, stdio: ['pipe', 'pipe', 'ignore'], detached: true });\n    const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* 이미 끝남 */ } done(null); }, 2000);\n    child.on('error', () => done(null));\n    child.stdin.on('error', () => {});\n    child.stdout.on('data', (d) => { out += d; });\n    child.on('close', (code) => done(code === 0 ? out : null));\n    child.stdin.end(stdin);\n  });\n}\n\nasync function main() {\n  const chunks = [];\n  for await (const c of process.stdin) chunks.push(c);\n  const raw = Buffer.concat(chunks).toString('utf8');\n  let input = null;\n  try { input = JSON.parse(raw); } catch { /* 깨진 입력도 원래 명령에는 그대로 넘긴다 */ }\n  const cmd = originalCommand();\n  const [, orig] = await Promise.allSettled([send(input), cmd ? runOriginal(cmd, raw) : null]);\n  const text = typeof orig.value === 'string' ? orig.value.replace(/\\n+$/, '') : '';\n  await new Promise((r) => process.stdout.write((text || DEFAULT) + '\\n', r));\n}\n\nmain().catch(() => process.stdout.write(DEFAULT + '\\n')).finally(() => process.exit(0));\n";
// src/server/work.ts
var groups = /* @__PURE__ */ new Set();
process.once("exit", () => {
	for (const pid of groups) try {
		process.kill(-pid, "SIGKILL");
	} catch {}
});
var killGroup = (pid, sig) => {
	try {
		process.kill(-pid, sig);
	} catch {}
};
var body = (md) => md === null ? null : md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
function startWorkProcess(root, job, on) {
	let child = null;
	let stopped = false, done = false;
	const finish = (r) => {
		if (!done) {
			done = true;
			on.exit(r);
		}
	};
	const launch = async () => {
		const md = await new ProjectFiles(root).read(agentPath(job.employee)).catch(() => null);
		const argv = workArgv(job.runtime, job.employee.model, workPrompt(body(md), job.task), root);
		if (stopped) return finish({ code: -1 });
		const c = child = spawn(argv[0], argv.slice(1), {
			cwd: root,
			shell: false,
			detached: true,
			stdio: [
				"ignore",
				"pipe",
				"pipe"
			]
		});
		if (c.pid) groups.add(c.pid);
		let buf = "", err = "";
		c.stdout.setEncoding("utf8").on("data", (d) => {
			buf += d;
			const parts = buf.split("\n");
			buf = parts.pop();
			for (const p of parts) on.line(p.replace(/\r$/, ""));
			if (buf.length > 65536) {
				on.line(buf);
				buf = "";
			}
		});
		c.stderr.setEncoding("utf8").on("data", (d) => {
			err = (err + d).slice(-2e3);
		});
		c.on("error", (e) => finish({
			code: -1,
			error: e.message
		}));
		c.on("close", (code) => {
			if (c.pid) groups.delete(c.pid);
			if (buf) on.line(buf);
			finish(code === 0 ? { code } : {
				code: code ?? -1,
				...err.trim() ? { error: err.trim().split("\n").filter((l) => l.trim()).at(-1).trim().slice(0, 200) } : {}
			});
		});
	};
	launch().catch((e) => finish({
		code: -1,
		error: String(e?.message ?? e).slice(0, 200)
	}));
	return { stop() {
		stopped = true;
		const pid = child?.pid;
		if (!pid || done) return;
		killGroup(pid, "SIGTERM");
		setTimeout(() => killGroup(pid, "SIGKILL"), 2e3).unref();
	} };
}
// src/server/geminiScan.ts
var MAX_FILES = 200;
var MAX_BYTES = 1048576;
var MAX_DEPTH = 5;
var MAX_TOTAL = 5242880;
var TOO_BIG = "이 저장소의 Gemini 설정이 너무 커서 확인할 수 없어요(파일 200개, 파일당 1MB까지).";
var Stop = class extends Error {};
/** 저장소의 .env와 .gemini/ 아래를 동기로 읽어 지문과 내용을 돌려준다 */
function scanGemini(root) {
	const files = [];
	let total = 0;
	const add = (rel) => {
		if (files.length >= MAX_FILES) throw new Stop(TOO_BIG);
		try {
			const abs = join(root, rel);
			if (statSync(abs).size > MAX_BYTES) throw new Stop(TOO_BIG);
			const bytes = readFileSync(abs);
			if ((total += bytes.length) > MAX_TOTAL) throw new Stop(TOO_BIG);
			files.push({
				path: rel,
				bytes
			});
		} catch (e) {
			throw e instanceof Stop ? e : new Stop(`이 저장소의 Gemini 설정 파일을 읽지 못했어요(${rel}).`);
		}
	};
	const kind = (rel) => {
		try {
			const s = statSync(join(root, rel));
			return s.isDirectory() ? "dir" : s.isFile() ? "file" : null;
		} catch {
			return null;
		}
	};
	const walk = (rel, depth) => {
		if (depth > MAX_DEPTH) throw new Stop(TOO_BIG);
		let names;
		try {
			names = readdirSync(join(root, rel));
		} catch {
			throw new Stop(`이 저장소의 Gemini 설정 파일을 읽지 못했어요(${rel}).`);
		}
		for (const n of names) {
			const p = `${rel}/${n}`, k = kind(p);
			if (k === "dir") walk(p, depth + 1);
			else if (k === "file") add(p);
		}
	};
	try {
		if (kind(".env") === "file") add(".env");
		if (kind(".gemini") === "dir") walk(".gemini", 1);
	} catch (e) {
		if (e instanceof Stop) return {
			kind: "blocked",
			reason: e.message
		};
		throw e;
	}
	if (!files.length) return { kind: "none" };
	files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
	const h = createHash("sha256");
	for (const f of files) h.update(`${f.path}\0${f.bytes.length}\0`).update(f.bytes);
	return {
		kind: "found",
		fingerprint: h.digest("hex"),
		files: files.map((f) => ({
			path: f.path,
			text: f.bytes.toString("utf8")
		}))
	};
}
// src/server/nodeEffects.ts
var SETTINGS_LOCAL = ".claude/settings.local.json";
var INBOX = ".claude/harness-office/inbox.txt";
var json = (v) => JSON.stringify(v, null, 2) + "\n";
async function binsOf(tool, ok) {
	const pkg = tool.pkg ?? tool.install.argv.at(-1) ?? "";
	switch (tool.install.argv[0]) {
		case "npm":
		case "pnpm": {
			const out = await ok([
				"npm",
				"view",
				pkg,
				"bin",
				"--json"
			]);
			const v = out ? JSON.parse(out) : null;
			if (typeof v === "string") return [pkg.replace(/^@[^/]+\//, "").replace(/(?<=.)@.*$/, "")];
			return v && typeof v === "object" ? Object.keys(v) : [];
		}
		case "brew": return (await ok([
			"brew",
			"list",
			"--formula",
			pkg
		]) ?? "").split("\n").filter((l) => l.includes("/bin/")).map((l) => basename(l.trim()));
		case "pipx": {
			const out = await ok([
				"pipx",
				"list",
				"--json"
			]);
			const apps = out ? JSON.parse(out).venvs?.[pkg]?.metadata?.main_package?.apps : null;
			return Array.isArray(apps) ? apps : [];
		}
		default: return [];
	}
}
function nodeEffects(root, runner) {
	const files = new ProjectFiles(root);
	const exec = (argv) => runner.run(argv, { cwd: root });
	return {
		async run(argv) {
			const { code, stderr } = await exec(argv);
			if (code !== 0) throw new Error(`명령이 실패했어요 (${argv.join(" ")}, 종료 코드 ${code}): ${stderr.slice(-200)}`);
		},
		async detectBins(tool) {
			try {
				const bins = await binsOf(tool, async (argv) => {
					const r = await exec(argv);
					return r.code === 0 ? r.stdout : null;
				});
				return [...new Set(bins.filter((b) => typeof b === "string" && isBinName(b)))];
			} catch {
				return [];
			}
		},
		async setDeny(add, remove) {
			await files.write(SETTINGS_LOCAL, editDeny(await files.read(SETTINGS_LOCAL), add, remove));
		},
		async setStatusLine(on) {
			const saved = await files.read(STATUSLINE_SAVED).then((t) => t ? JSON.parse(t) : null, () => null).catch(() => null);
			const r = editStatusLine(await files.read(SETTINGS_LOCAL), on, statusLineCommand(root), saved);
			if (on) await files.write(STATUSLINE_SCRIPT, statusline_default);
			if (!r.changed) return;
			await files.write(SETTINGS_LOCAL, r.text);
			await files.write(STATUSLINE_SAVED, json(r.saved));
		},
		writeAgent: (e, limitTools) => files.write(agentPath(e), agentMarkdown(e, limitTools)),
		removeAgent: (e) => files.remove(agentPath(e)),
		async save(state, setupAnswers) {
			const { team, local } = toFiles(state, setupAnswers);
			await files.write(TEAM_FILE, json(team));
			await files.write(LOCAL_FILE, json(local));
		},
		saveUsage: (u, at) => files.write(USAGE_FILE, json({
			version: 1,
			...u,
			at
		})),
		trustRuntime: (rt) => addTrusted(root, rt),
		inspectGemini: () => scanGemini(root),
		trustGemini: (fp) => setGeminiTrust(root, fp),
		installVersion: (t) => pinnedVersion(t.install.argv),
		async mcpStatus(id) {
			const r = await runner.run([
				"claude",
				"mcp",
				"get",
				id
			], {
				cwd: root,
				timeoutMs: 1e4
			});
			return r.code === 0 ? mcpStatusOf(r.stdout) : "unknown";
		},
		startWork: (job, on) => startWorkProcess(root, job, on),
		deliver: (text) => files.append(INBOX, text.replace(/\r?\n/g, " ") + "\n"),
		async localIgnored() {
			return (await exec([
				"git",
				"check-ignore",
				"-q",
				SETTINGS_LOCAL
			])).code !== 1;
		}
	};
}
// src/server/runner.ts
var spawnRunner = { run: (argv, { cwd, timeoutMs = 3e5 }) => new Promise((resolve) => {
	let stdout = "", stderr = "", done = false;
	const finish = (code) => {
		if (!done) {
			done = true;
			clearTimeout(timer);
			resolve({
				code,
				stdout,
				stderr
			});
		}
	};
	const child = spawn(argv[0], argv.slice(1), {
		cwd,
		shell: false
	});
	const timer = setTimeout(() => {
		child.kill();
		finish(-1);
	}, timeoutMs);
	child.stdout.on("data", (d) => {
		stdout += d;
	});
	child.stderr.on("data", (d) => {
		stderr += d;
	});
	child.on("error", (e) => {
		stderr += e.message;
		finish(-1);
	});
	child.on("close", (code) => finish(code ?? -1));
}) };
// src/server/main.ts
var SERVER_JSON = ".claude/harness-office/server.json";
var alive = (pid) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};
async function readInfo(files) {
	try {
		return JSON.parse(await files.read(SERVER_JSON) ?? "{}");
	} catch {
		return {};
	}
}
/** 이미 떠 있는 서버면 새 일회용 코드를 받아 온다. 아니면 null. */
async function existing(info) {
	if (!info.pid || !info.port || !info.token || !alive(info.pid)) return null;
	const base = `http://127.0.0.1:${info.port}`, headers = { Authorization: `Bearer ${info.token}` };
	try {
		if (!(await fetch(`${base}/api/health`, {
			headers,
			signal: AbortSignal.timeout(2e3)
		})).ok) return null;
		const { code } = await (await fetch(`${base}/api/code`, {
			method: "POST",
			headers,
			signal: AbortSignal.timeout(2e3)
		})).json();
		return `${base}/?code=${code}`;
	} catch {
		return null;
	}
}
async function main() {
	const i = process.argv.indexOf("--project");
	const root = resolve(i > 0 ? process.argv[i + 1] ?? "." : process.env.INIT_CWD ?? ".");
	const files = new ProjectFiles(root);
	const info = await readInfo(files);
	const url = await existing(info);
	if (url) {
		console.log(`이미 실행 중이에요: ${url}`);
		return;
	}
	const token = /^[0-9a-f]{64}$/.test(info.token ?? "") ? info.token : randomBytes(32).toString("hex");
	const { state, setupAnswers, authCheck } = await loadState(root, spawnRunner);
	const api = new OfficeCore(state, nodeEffects(root, spawnRunner), setupAnswers);
	const web = resolve(dirname(fileURLToPath(import.meta.url)), "../web");
	const server = await startPreferring({
		api,
		core: api,
		webRoot: existsSync(web) ? web : null,
		token
	}, info.port);
	for (const id of authCheck) api.recheckTool(id).catch(() => {});
	await files.write(".claude/harness-office/.gitignore", "*\n");
	await files.write(SERVER_JSON, JSON.stringify({
		port: server.port,
		token,
		pid: process.pid
	}), 384);
	console.log(`http://127.0.0.1:${server.port}/?code=${server.issueCode()}`);
	let stopping = false;
	const stop = async () => {
		if (stopping) return;
		stopping = true;
		try {
			await api.stopAllWork().catch(() => {});
			await api.flush();
			await server.close();
		} finally {
			await files.write(SERVER_JSON, JSON.stringify({
				port: server.port,
				token
			}), 384).catch(() => {});
			process.exit(0);
		}
	};
	process.on("SIGINT", stop);
	process.on("SIGTERM", stop);
}
main().catch((e) => {
	console.error(e instanceof Error ? e.message : e);
	process.exit(1);
});
export {};
