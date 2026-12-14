// 咪咪的看板 MCP 服务（Cloudflare Worker）
// 读写仓库里的 board.json。需要两个 secret：BOARD_TOKEN（只给这个仓库 Contents 读写权限的 fine-grained token）和 MCP_SECRET（随便一串长字符）。
// 由 .github/workflows/mcp.yml 部署，secret 从仓库的 Actions secrets 带过去。
// 连接地址：https://<你的 worker 域名>/mcp/<MCP_SECRET>

const BANDS = { overdue: "已过期", doing: "进行中", ahead: "提前做" };
const BAND_ENUM = Object.keys(BANDS);

const TOOLS = [
  { name: "get_board", description: "读取整个看板：栏（cols）和条目（items）。每个条目有 id、c（栏 id）、b（区：overdue 已过期 / doing 进行中 / ahead 提前做）、t（内容）、d（是否划掉）。", inputSchema: { type: "object", properties: {} } },
  { name: "add_item", description: "在某一栏的某个区加一条。column 可以是栏 id 或栏名。", inputSchema: { type: "object", properties: { column: { type: "string" }, band: { type: "string", enum: BAND_ENUM }, text: { type: "string" } }, required: ["column", "band", "text"] } },
  { name: "update_item", description: "改一条：换区、改字、划掉或取消划掉。只传要改的字段。", inputSchema: { type: "object", properties: { id: { type: "string" }, band: { type: "string", enum: BAND_ENUM }, text: { type: "string" }, done: { type: "boolean" } }, required: ["id"] } },
  { name: "delete_item", description: "删掉一条。", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "add_column", description: "加一栏。", inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { name: "rename_column", description: "给一栏改名。column 可以是栏 id 或栏名。", inputSchema: { type: "object", properties: { column: { type: "string" }, name: { type: "string" } }, required: ["column", "name"] } },
  { name: "delete_column", description: "删掉一栏和它下面所有条目。", inputSchema: { type: "object", properties: { column: { type: "string" } }, required: ["column"] } },
];

const uid = () => Math.random().toString(36).slice(2, 9);
const b64e = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64d = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));

async function gh(env, method, body) {
  const r = await fetch(`https://api.github.com/repos/${env.REPO}/contents/board.json`, {
    method,
    headers: { Authorization: `Bearer ${env.BOARD_TOKEN || env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "mimi-kanban-mcp" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r.json();
}
async function load(env) { const j = await gh(env, "GET"); return { S: JSON.parse(b64d(j.content)), sha: j.sha }; }
async function saveBoard(env, S, sha, msg) { S.at = Date.now(); await gh(env, "PUT", { message: msg, content: b64e(JSON.stringify(S, null, 1)), sha }); }
const findCol = (S, c) => S.cols.find((x) => x.id === c) || S.cols.find((x) => x.name.toLowerCase() === String(c).toLowerCase());

async function call(env, name, a = {}) {
  const { S, sha } = await load(env);
  if (name === "get_board") {
    const view = S.cols.map((c) => ({ id: c.id, name: c.name, bands: Object.fromEntries(BAND_ENUM.map((b) => [b, S.items.filter((i) => i.c === c.id && i.b === b).map((i) => ({ id: i.id, text: i.t, done: i.d }))])) }));
    return JSON.stringify({ bands: BANDS, columns: view }, null, 1);
  }
  let out;
  if (name === "add_item") {
    const c = findCol(S, a.column); if (!c) throw new Error("没有这一栏");
    if (!BANDS[a.band]) throw new Error("区只能是 overdue / doing / ahead");
    const it = { id: uid(), c: c.id, b: a.band, t: String(a.text), d: false }; S.items.push(it); out = `已加：${c.name} · ${BANDS[a.band]} · ${it.t}（id ${it.id}）`;
  } else if (name === "update_item") {
    const it = S.items.find((i) => i.id === a.id); if (!it) throw new Error("没有这一条");
    if (a.band !== undefined) { if (!BANDS[a.band]) throw new Error("区只能是 overdue / doing / ahead"); it.b = a.band; }
    if (a.text !== undefined) it.t = String(a.text);
    if (a.done !== undefined) it.d = !!a.done;
    out = `已改：${it.t}（${BANDS[it.b]}${it.d ? "，已划掉" : ""}）`;
  } else if (name === "delete_item") {
    const it = S.items.find((i) => i.id === a.id); if (!it) throw new Error("没有这一条");
    S.items = S.items.filter((i) => i !== it); out = `已删：${it.t}`;
  } else if (name === "add_column") {
    const c = { id: uid(), name: String(a.name) }; S.cols.push(c); out = `已加栏：${c.name}（id ${c.id}）`;
  } else if (name === "rename_column") {
    const c = findCol(S, a.column); if (!c) throw new Error("没有这一栏"); const old = c.name; c.name = String(a.name); out = `已改名：${old} → ${c.name}`;
  } else if (name === "delete_column") {
    const c = findCol(S, a.column); if (!c) throw new Error("没有这一栏");
    S.cols = S.cols.filter((x) => x !== c); S.items = S.items.filter((i) => i.c !== c.id); out = `已删栏：${c.name}`;
  } else throw new Error("未知工具");
  await saveBoard(env, S, sha, `mcp: ${name}`);
  return out;
}

async function rpc(env, m) {
  const ok = (result) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize":
      return ok({ protocolVersion: m.params?.protocolVersion || "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "mimi-kanban", version: "1.0.0" } });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: TOOLS });
    case "tools/call":
      try { return ok({ content: [{ type: "text", text: await call(env, m.params.name, m.params.arguments) }] }); }
      catch (e) { return ok({ content: [{ type: "text", text: `出错：${e.message}` }], isError: true }); }
    default:
      if (m.id === undefined) return null;
      return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } };
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!env.MCP_SECRET || url.pathname !== `/mcp/${env.MCP_SECRET}`) return new Response("Not found", { status: 404 });
    if (req.method === "GET") return new Response("Method not allowed", { status: 405 });
    if (req.method !== "POST") return new Response(null, { status: 204 });
    const body = await req.json();
    const msgs = Array.isArray(body) ? body : [body];
    const res = (await Promise.all(msgs.map((m) => rpc(env, m)))).filter(Boolean);
    if (!res.length) return new Response(null, { status: 202 });
    return Response.json(Array.isArray(body) ? res : res[0]);
  },
};
