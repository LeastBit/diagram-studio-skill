#!/usr/bin/env node
/**
 * SE Diagram Studio 命令行客户端（零依赖，Node 18+）
 *
 *   node ds.mjs kinds                                  列出当前图型
 *   node ds.mjs syntax <kind>                          打印该图型的 DSL 语法与示例
 *   node ds.mjs render --kind flowchart --file a.dsl --out a.svg
 *   node ds.mjs export --id <diagramId> --out updated.vsdx  下载已保存的图稿
 *   node ds.mjs paper  --file flow.dsl [--out flow.svg] [--format svg|png|vsdx]       # 一张流程原图
 *   node ds.mjs check  --kind flowchart --file a.dsl   只做规范校验，不落地文件
 *   node ds.mjs batch  --manifest list.json --outdir out
 *   node ds.mjs er     --file schema.sql --outdir er
 *   node ds.mjs ucv    --file usecase.dsl --outdir out/usecase   按角色拆成多张用例图（每角色 1 张）
 *
 * 用 DIAGRAM_STUDIO_API_KEY 配置密钥。仅向所选服务发送请求。
 *
 * 自建服务可用 --base 或 DIAGRAM_STUDIO_BASE 指定地址。
 */
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns/promises";

// These kinds get data-specific guidance. Available kinds still come from the service.
const STUDY_KINDS = new Set(["km", "forest", "agreement", "roc", "correlation"]);

/**
 * 默认指向当前示例部署（sslip.io 的通配域名，A 记录随 IP 解析，无需注册）。
 * 换成自己的域名只需改这一行，或用 DIAGRAM_STUDIO_BASE / --base 覆盖——不要改各命令里的拼接。
 */
const DEFAULT_BASE = "https://47-251-74-254.sslip.io";
const KEY = process.env.DIAGRAM_STUDIO_API_KEY || "";
let base = String(process.env.DIAGRAM_STUDIO_BASE || DEFAULT_BASE).replace(/\/+$/, "");

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const name = token.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[name] = true;
      else { out[name] = next; i += 1; }
    } else out._.push(token);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
if (typeof args.base === "string") base = args.base.replace(/\/+$/, "");
const key = (typeof args.key === "string" ? args.key : KEY).trim();

function die(message) {
  throw new Error(message);
}

/** 网络类命令的入口守卫：地址没配就直接说清楚怎么配，而不是抛一个 fetch failed。 */
function requireBase() {
  if (base) return base;
  die([
    "未配置服务地址。",
    "  export DIAGRAM_STUDIO_BASE='https://你的服务地址'",
    "  或在命令后追加 --base https://你的服务地址",
    "自检：node ds.mjs doctor",
  ].join(String.fromCharCode(10)));
}

function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (key) headers.Authorization = `Bearer ${key}`;
  return headers;
}

/** 需要鉴权的命令先做一次提示：缺 Key 时服务端会 401，提前说明比让用户猜要好。 */
function preflight() {
  if (key) return;
  console.error("提示：未配置 DIAGRAM_STUDIO_API_KEY。正式出图需要在本机设置此环境变量，免费预检仍可使用。");
}

// A saved drawing ID must be a single path segment. Never print a server-
// supplied absolute URL, query string, fragment or mismatched drawing ID.
function validDiagramId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id) && id !== "new";
}

function reportEditLink(response, item, prefix = "") {
  if (!key) return;
  const id = item ? item.diagramId : response.headers.get("x-diagram-id");
  const editPath = item ? item.editPath : response.headers.get("x-diagram-edit-path");
  const service = new URL(base);
  if (validDiagramId(id) && editPath === "/editor/" + id &&
      ["http:", "https:"].includes(service.protocol) &&
      new URL(response.url).origin === service.origin) {
    console.log(`  ${prefix}[打开编辑](${service.origin}${editPath})`);
  } else {
    console.log(`  ${prefix}文件已生成，服务未返回可用的编辑链接。`);
  }
}

function readSource() {
  if (typeof args.file === "string") {
    if (!fs.existsSync(args.file)) die(`找不到文件：${args.file}`);
    return fs.readFileSync(args.file, "utf8");
  }
  if (typeof args.source === "string") return args.source;
  if (args.source === true) die("--source 后面要跟 DSL 文本，长文本建议改用 --file。");
  // 没有 --file 也没有 --source 时从 stdin 读，便于管道
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    die("缺少 DSL 输入：请用 --file <路径> 或从 stdin 传入。");
  }
}

function readStdin() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function pageFromArgs(kind = args.kind) {
  const page = {};
  if (args.orientation !== undefined) {
    if (!["portrait","landscape"].includes(args.orientation)) die("--orientation 支持 portrait 或 landscape。");
    page.orientation = args.orientation;
  }
  const layout = args["functional-layout"];
  if (layout !== undefined) {
    if (!["auto","tree","compact"].includes(layout)) die("--functional-layout 支持 auto、tree 或 compact。");
    if (kind === "functional") page.functionalLayout = layout;
    else if (cmd !== "batch") die("--functional-layout 只用于 functional 功能结构图。");
  }
  // Leave the field absent when omitted so the DSL can choose its boundary.
  const boundary = args["usecase-boundary"];
  if (boundary !== undefined) {
    if (!["on","off"].includes(boundary)) die("--usecase-boundary 支持 on 或 off。");
    if (kind === "usecase") page.usecaseBoundary = boundary === "on";
    else if (cmd !== "batch") die("--usecase-boundary 只用于 usecase 用例图。");
  }
  if (typeof args.margin === "string") page.margin = Number(args.margin);
  if (typeof args.font === "string") page.fontFamily = args.font;
  if (args["font-size"] !== undefined) {
    const size = Number(args["font-size"]);
    if (!Number.isFinite(size) || size < 8 || size > 36) die("--font-size 请输入 8 至 36 的像素字号。");
    page.fontSize = size;
  }
  if (typeof args.theme === "string") page.theme = args.theme;
  if (typeof args.fit === "string") page.fit = args.fit;
  if (typeof args.caption === "string") page.caption = args.caption;
  if (args["no-page-frame"] === true) page.showPage = false;
  return Object.keys(page).length ? page : undefined;
}

/**
 * 写 SVG 文件时补 UTF-8 BOM。
 * 部分 Office 类工具判定编码的顺序是「BOM → XML 声明 → 系统代码页」，
 * 简体中文 Windows 下少了 BOM 可能按 GBK 解码 UTF-8，中文全成乱码。
 * 浏览器与 resvg 都能正确跳过 BOM，加了不影响任何下游。
 */
function writeSvg(file, svg) {
  if (typeof svg !== "string" || !/<svg[\s>]/i.test(svg)) die("服务未返回 SVG 图稿。");
  if (!args.outline && cmd !== "batch" && !svg.includes('data-visio-editable="1"')) {
    if (args.editable) die("服务未返回可编辑文字 SVG，请检查服务版本。");
    console.error("服务未标明文字可编辑性，请核对导出的 SVG。");
  }
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, `\uFEFF${svg.replace(/^\uFEFF/, "")}`);
}

async function postJson(url, body) {
  if(args.outline && args.editable)die("--outline 与 --editable 不能同时使用。");
  const mode=args.outline ? "outline" : "editable";
  body=Array.isArray(body.items)
    ? {...body,items:body.items.map(item=>({...item,svgText:args.outline||args.editable?mode:item.svgText??mode}))}
    : {...body,svgText:mode};
  const anonymous = cmd === "er" || cmd === "ucv" || cmd === "usecase";
  const headers = anonymous ? { "Content-Type": "application/json" } : authHeaders();
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  return response;
}

async function describeError(response) {
  const text = await response.text().catch(() => "");
  let message = text;
  try { message = JSON.parse(text).message ?? text; } catch { /* 非 JSON，原样输出 */ }
  return `HTTP ${response.status} — ${message || response.statusText}`;
}

async function cmdKinds() {
  requireBase();
  const response = await fetch(`${base}/api/v1/capabilities`);
  if (!response.ok) die(await describeError(response));
  const data = await response.json();
  console.log(`SE Diagram Studio · ${base}`);
  console.log(`共 ${data.kinds.length} 种图型\n`);
  for (const item of data.kinds) {
    console.log(`  ${item.kind.padEnd(14)} ${item.name.padEnd(18)} ${item.standard}`);
  }
  console.log("\n查看约定：node ds.mjs syntax <kind> · 获取提示词：node ds.mjs prompt <kind>");
}

async function cmdSyntax() {
  requireBase();
  const kind = args._[1] ?? args.kind;
  if (typeof kind !== "string") die(`用法：node ds.mjs ${cmd} <kind>`);
  const response = await fetch(`${base}/api/v1/capabilities`);
  if (!response.ok) die(await describeError(response));
  const data = await response.json();
  const item = data.kinds.find(entry => entry.kind === kind);
  if (!item) die(`未知图型 ${kind}，可选：${data.kinds.map(k => k.kind).join(", ")}`);
  const rules = Array.isArray(item.rules) ? item.rules : [];
  const syntax = [item.syntax, ...rules, "语法示例", item.example].filter(Boolean).join("\n");
  const dataNote = kind === "chen-er" ? "正文总图默认完整单图。不要预先分组、删边、用主键或编号命名联系。核实关联实体、各参与端、孤立项与基数后再绘制。" : kind === "flowchart" ? "按用户要求和已核实的业务事实组织流程，正常路径置于主轴，其他分支只保留有依据的处理结果。勿为模板或篇幅凑节点、截断流程或虚构异常。" : STUDY_KINDS.has(kind)
    ? "缺数据时先列出具体缺口，不得复制示例或编造数值。仅向 API 发送已授权、已去标识且适合分享的研究输入。敏感数据请在浏览器本地制图和下载。"
    : "";
  if (cmd === "syntax") {
    console.log([`${item.kind} · ${item.name} · ${item.standard}`, dataNote, syntax].filter(Boolean).join("\n"));
    return;
  }
  const template = item.prompt || [
    `请根据以下语法生成${item.name}，仅输出 DSL，保留已核实的业务事实。`,
    syntax, "我的业务需求",
  ].join("\n");
  const prompt = [dataNote, template].filter(Boolean).join("\n");
  if (typeof args.out === "string") {
    fs.mkdirSync(path.dirname(path.resolve(args.out)), {recursive:true});
    fs.writeFileSync(args.out, prompt + "\n", "utf8");
    console.error("已保存提示词：" + args.out);
  } else console.log(prompt);
}

function exportFormat(allowJson = false) {
  const extension = typeof args.out === "string" ? path.extname(args.out).slice(1).toLowerCase() : "";
  const known = ["svg", "png", "vsdx"];
  if (allowJson) known.push("json");
  const format = args.format ?? (known.includes(extension) ? extension : "svg");
  if (!known.includes(format)) die("--format 支持 " + known.join("、") + "。");
  if (known.includes(extension) && extension !== format) die("--out 的扩展名与 --format 不一致。");
  return format;
}

/** Re-export the current saved version without re-running a billable render. */
async function cmdExport() {
  requireBase();
  if (!key) die("下载已保存的图稿需要在本机配置 DIAGRAM_STUDIO_API_KEY。");
  if (args["functional-layout"] !== undefined || args["font-size"] !== undefined || args.orientation !== undefined)
    die("export 提取已保存版本。布局、字号和方向请在编辑器调整并保存后再导出。");
  const id = args.id ?? args._[1];
  if (!validDiagramId(id)) die("请用 --id 指定图稿 ID，例如编辑链接 /editor/ 后的那一段。");
  const format = exportFormat(true);
  if (args.dpi !== undefined && !["300","600"].includes(args.dpi)) die("--dpi 支持 300 或 600。");
  if (args.outline) die("重新提取按已保存的图稿导出，请去掉 --outline。");
  const endpoint = `${base}/api/v1/diagrams/${id}/export?format=${format}&dpi=${args.dpi ?? 300}`;
  const response = await fetch(endpoint, { headers: authHeaders(), redirect: "error" });
  if (!response.ok) die(await describeError(response));
  const expectedTypes = { svg: "image/svg+xml", png: "image/png", vsdx: "application/vnd.ms-visio.drawing", json: "application/json" };
  const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mime !== expectedTypes[format]) die("导出结果的格式不符，请确认图稿 ID 和服务版本。");
  const out = typeof args.out === "string" ? args.out : path.join("out", id + "." + format);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (format === "svg") writeSvg(out, bytes.toString("utf8"));
  else {
    if (format === "json") JSON.parse(bytes.toString("utf8"));
    if (format === "png" && !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) die("服务未返回 PNG 图稿。");
    if (format === "vsdx" && !bytes.subarray(0, 4).equals(Buffer.from("504b0304", "hex"))) die("服务未返回 Visio 图稿。");
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, bytes);
  }
  console.log(`✓ 已下载保存版本 ${id} → ${out}`);
}

async function cmdRender() {
  requireBase();
  const kind = args.kind;
  if (typeof kind !== "string") die("缺少 --kind，可用 node ds.mjs kinds 查看。");
  const format = exportFormat();
  const source = readSource();
  if (!source.trim()) die("DSL 内容为空。");

  const body = { kind, source };
  const page = pageFromArgs();
  if (page) body.page = page;
  if (format === "png") body.dpi = Number(args.dpi === "600" ? 600 : 300);

  await precheck([body]);
  preflight();
  const endpoint = `${base}/api/v1/render/${format}`;
  const response = await postJson(endpoint, body);
  if (!response.ok) die(await describeError(response));

  const buffer = Buffer.from(await response.arrayBuffer());
  const out = typeof args.out === "string"
    ? args.out
    : path.join("out", `${kind}-${Date.now()}.${format}`);
  if (format === "svg") writeSvg(out, buffer.toString("utf8"));
  else {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, buffer);
  }

  const issues = response.headers.get("x-diagram-errors") ?? "0";
  console.log(`✓ ${kind} → ${out}  ${(buffer.length / 1024).toFixed(1)}KB`);
  reportEditLink(response);
  console.log(`  规范错误数：${issues}${issues === "0" ? "（请核对成图）" : "（建议跑 node ds.mjs check 看具体条目）"}`);
}

async function cmdPaperFlow() {
  requireBase();
  const source = readSource();
  const format = exportFormat();
  const parent = typeof args.outdir === "string" ? args.outdir : "out";
  const name = typeof args.file === "string" ? path.parse(args.file).name : "flowchart";
  const out = typeof args.out === "string" ? args.out : path.join(parent, name + "." + format);
  const body = { source, page: pageFromArgs("flowchart"), format };
  const dpi = args.dpi === "600" ? 600 : 300;
  await precheck([{kind:"flowchart",source,page:body.page,dpi}]);
  preflight();
  const response = format === "png"
    ? await postJson(`${base}/api/v1/render/png`, { ...body, kind: "flowchart", dpi })
    : await postJson(`${base}/api/v1/flowchart/views`, body);
  if (!response.ok) die(await describeError(response));
  let saved;
  if (format === "png") {
    if (Number(response.headers.get("x-diagram-errors") ?? 0)) die("流程存在规范错误，请检查输入后重新生成。");
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, Buffer.from(await response.arrayBuffer()));
  } else {
    saved = await response.json();
    const { figures, issues } = saved;
    if (figures?.length !== 1 || !figures[0].svg) die("服务未返回一张完整流程图，请核对版本。");
    for (const issue of issues ?? []) console.error(`${issue.code} · ${issue.message}`);
    if (issues?.some(i => i.severity === "error")) die("请修正流程后再交付。");
    if (format === "vsdx") {
      if (!figures[0].vsdxBase64) die("服务未返回 Visio 文件。");
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      fs.writeFileSync(out, Buffer.from(figures[0].vsdxBase64, "base64"));
    } else writeSvg(out, figures[0].svg);
  }
  console.log(`✓ ${out}`);
  reportEditLink(response, saved?.diagramId || saved?.editPath ? saved : undefined);
}

// A single file can contain multiple disconnected panels or repeated references.
// Stay compatible with old servers unless the caller explicitly requires one overview.
const overviewCodes = new Set(["ER_PARTITIONED", "ER_REFERENCE", "ER_ISOLATED_ENTITY", "PHYSICAL_TERM_IN_CONCEPT"]);
const physicalRelation = text => /主键|外键|编号|字段|(?:^|[_\s])(?:id|pk|fk)(?:$|[_\s])|[一-龥]ID$/i.test(String(text ?? "").trim()) ||
  /[a-z](?:Id|ID)$/.test(String(text ?? "").trim());

function relationReview(issues, names, prefix = "") {
  const flags = new Set(issues.filter(i => overviewCodes.has(i.code)).map(i => i.code));
  if (names.some(physicalRelation)) flags.add("PHYSICAL_TERM_IN_CONCEPT");
  if (!flags.size) return false;
  console.error(prefix + "概念 E-R 图待复核（" + [...flags].join("、") + "）。请核对分区、重复引用、孤立实体及联系用语。请勿据此认定为完整单图。");
  return true;
}

function reviewOverview(data) {
  const pages = Array.isArray(data.globalPages) ? data.globalPages : [];
  const review = data.overviewReview;
  const model = pages[0]?.model;
  const issues = pages.flatMap(p => p?.issues ?? []);
  const relations = data.relationships ?? [];
  const entities = data.entities ?? [];
  const physical = relationReview(issues, relations.map(r => r.label));
  const notes = new Set();
  if (pages.length !== 1) notes.add("无属性总图页数 " + pages.length);
  if (pages.some(p => p.model?.metadata?.chenPanels?.length || p.model?.metadata?.chenReferences?.length ||
      p.model?.edges?.some(e => e.sourceView || e.targetView) || /__chen_(?:panel|ref)_|关系视图\s*\d+\s*\//.test(p.svg ?? "")))
    notes.add("总图含分区或重复实体引用");
  if (physical || issues.some(i => i.severity === "error")) notes.add("服务诊断或联系名称需复核");
  if (!review) {
    notes.add("服务未提供 overviewReview，请核对服务版本");
  } else {
    const isolated = review.isolated;
    if (review.single !== true || review.pages !== 1 || review.panels !== 0 || review.references !== 0)
      notes.add("未满足单页、零分区、零重复引用");
    if (!Array.isArray(isolated) || isolated.length)
      notes.add("孤立实体 " + (Array.isArray(isolated) ? isolated.join("、") : "状态未知"));
    if ((Array.isArray(review.entities) ? review.entities.length : review.entities) !== entities.length ||
        (Array.isArray(review.relationships) ? review.relationships.length : review.relationships) !== relations.length)
      notes.add("实体或联系数量与视图清单不符");
  }
  if (pages.length === 1) {
    const nodes = model?.nodes ?? [];
    const edges = model?.edges ?? [];
    const nodeIds = new Set(nodes.map(n => n.id));
    const entityIds = new Set(entities.map(e => e.id));
    const relationIds = new Set(relations.map(r => r.id));
    const partOf = new Map();
    for (const edge of edges) {
      const [entity, relation, card] = entityIds.has(edge.source)
        ? [edge.source, edge.target, edge.sourceCardinality]
        : [edge.target, edge.source, edge.targetCardinality];
      if (!entityIds.has(entity) || !relationIds.has(relation) || !card) notes.add("参与端或基数缺失");
      for (const id of [entity, relation]) partOf.set(id, (partOf.get(id) ?? 0) + 1);
    }
    if (!entities.length || !pages[0].svg || pages[0].attributeCount !== 0 ||
        nodes.length !== entities.length + relations.length || nodeIds.size !== nodes.length ||
        nodes.some(n => n.hidden || !(n.type === "entity" || n.type === "weak-entity" ? entityIds : relationIds).has(n.id)) ||
        entities.some(e => !nodeIds.has(e.id) || (entities.length > 1 && !partOf.has(e.id))) ||
        relations.some(r => !nodeIds.has(r.id) || partOf.get(r.id) !== 2))
      notes.add("总图缺少可核对的实体或联系、存在孤立项或混入属性");
  }
  if (notes.size) {
    const message = [...notes].join("，") + "。不能将当前输出标为已核准的单张完整总图。";
    if (args["single-overview"]) die(message + "未写入本轮文件。");
    console.error("待复核：" + message);
  }
  return pages[0];
}

/** Validation never calls the billable batch endpoint, even when a server predates validation. */
async function validateInput(input, prefix = "", checkOnly = false) {
  const response = await fetch(`${base}/api/v1/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if ([404, 405, 501].includes(response.status)) {
    if (checkOnly) die("此服务尚未提供免积分检查。请升级服务或按该版本的语法手册人工核对。");
    console.error("此服务没有免积分检查接口。将按旧版接口提交原始输入，请核对导出结果。");
    return "unsupported";
  }
  const data = await response.json().catch(() => null);
  if (!data || typeof data.valid !== "boolean") {
    die(`${prefix}预检失败，HTTP ${response.status}。 ${data?.message || "请确认服务版本与地址。"}`);
  }
  const issues = Array.isArray(data.issues) ? data.issues : [];
  if (input.kind === "chen-er") {
    const names = [...String(input.source ?? "").matchAll(/^\s*(?:identifying\s+)?relationship\s+(.+?)\s+as\s+/gim)].map(m => m[1]);
    relationReview(issues, names, prefix);
  }
  if (checkOnly && STUDY_KINDS.has(input.kind)) {
    console.log(`研究数据图 ${input.kind} · 错误 ${data.errors ?? (data.valid ? 0 : 1)} · 建议 ${data.warnings ?? 0}`);
  } else if (checkOnly) {
    console.log(`节点 ${data.nodes ?? "—"} · 连线 ${data.edges ?? "—"} · 错误 ${data.errors ?? (data.valid ? 0 : 1)} · 建议 ${data.warnings ?? 0}`);
  }
  if (data.message) console.error(prefix + data.message);
  for (const issue of issues) {
    if (issue.severity === "info" && !checkOnly && issue.code !== "PLOT_METHOD" && !overviewCodes.has(issue.code)) continue;
    const line = issue.line ? `第 ${issue.line} 行` : "";
    const path = Array.isArray(issue.path) ? issue.path.join(".") : "";
    const where = [line, path, issue.nodeId, issue.edgeId].filter(Boolean).join(" · ");
    console.error(`${prefix}[${issue.severity ?? "error"}] ${issue.code ?? ""} ${where} ${issue.message ?? ""}`.trim());
  }
  return response.ok && data.valid ? "valid" : "blocked";
}

async function precheck(items) {
  let blocked = false;
  for (const [index, item] of items.entries()) {
    const prefix = cmd === "batch" ? `#${index} ${item?.kind ?? ""} ` : "";
    const status = await validateInput(item, prefix);
    if (status === "blocked") blocked = true;
    if (status === "unsupported") break;
  }
  if (blocked) die("预检未通过，尚未提交渲染。请按行号和问题描述修订输入，保留业务关系。");
}

async function cmdCheck() {
  requireBase();
  const kind = args.kind;
  if (typeof kind !== "string") die("缺少 --kind。");
  const status = await validateInput({kind, source:readSource(), page:pageFromArgs()}, "", true);
  if (status !== "valid") process.exitCode = 1;
}

async function cmdBatch() {
  requireBase();
  if (typeof args.manifest !== "string") die("缺少 --manifest <json>。");
  const manifest = JSON.parse(fs.readFileSync(args.manifest, "utf8"));
  const entries = Array.isArray(manifest) ? manifest : manifest.items;
  if (!Array.isArray(entries) || !entries.length) die("manifest 需要是数组或 { items: [...] }。");
  if (entries.length > 10) die("单次 batch 最多 10 张，请拆成多次。");
  if (args["functional-layout"] !== undefined && !entries.some(item => item?.kind === "functional"))
    die("--functional-layout 需要清单中至少有一张 functional 功能结构图。");
  if (args["usecase-boundary"] !== undefined && !entries.some(item => item?.kind === "usecase"))
    die("--usecase-boundary 需要清单中至少有一张 usecase 用例图。");
  const items = entries.map((item, index) => {
    if (!item || typeof item.kind !== "string") die(`#${index} 缺少图型 kind。`);
    if (item.page !== undefined && (!item.page || typeof item.page !== "object" || Array.isArray(item.page)))
      die(`#${index} 的 page 应为对象。`);
    if (item.page?.usecaseBoundary !== undefined &&
        (item.kind !== "usecase" || typeof item.page.usecaseBoundary !== "boolean"))
      die(`#${index} 的 page.usecaseBoundary 仅适用于用例图，值应为布尔值 true 或 false。`);
    const defaults = pageFromArgs(item.kind);
    return {
      ...item,
      page: defaults ? { ...defaults, ...item.page } : item.page,
      dpi: item.dpi ?? (args.dpi === "600" ? 600 : 300),
    };
  });

  const format = exportFormat();
  await precheck(items);
  preflight();
  const response = await postJson(`${base}/api/v1/render/batch`, { format, items, dpi: Number(args.dpi === "600" ? 600 : 300) });
  if (!response.ok) die(await describeError(response));
  const data = await response.json();

  const outdir = typeof args.outdir === "string" ? args.outdir : "out";
  fs.mkdirSync(outdir, { recursive: true });
  let saved = 0;
  for (const item of data.results) {
    if (!item.ok) { console.log(`  ✗ #${item.index} ${item.kind}: ${item.message}`); continue; }
    const name = path.join(outdir, `${String(item.index).padStart(2, "0")}-${item.kind}.${format}`);
    if (format === "svg") writeSvg(name, item.svg);
    else fs.writeFileSync(name, Buffer.from(item.base64, "base64"));
    const errors = (item.issues ?? []).filter((entry) => entry.severity === "error").length;
    console.log(`  ✓ #${item.index} ${item.kind} → ${name}（规范错误 ${errors}）`);
    reportEditLink(response, item, `#${item.index} `);
    saved += 1;
  }
  console.log(`共 ${data.count} 张，成功 ${data.succeeded} 张，已保存 ${saved} 个文件到 ${outdir}/`);
  if (saved !== items.length) process.exitCode = 1;
}

async function cmdEr() {
  requireBase();
  // /er/views 不校验 API Key（网页 studio 也用它），不做 Key 预检，避免一条误导性提示。
  const source = typeof args.file === "string" ? fs.readFileSync(args.file, "utf8") : readStdin();
  if (!source.trim()) die("缺少 --file（概念 E-R DSL 或 CREATE TABLE 语句）。");
  const format = exportFormat();
  const response = await postJson(`${base}/api/v1/er/views`, { source, format, dpi: Number(args.dpi === "600" ? 600 : 300) });
  if (!response.ok) die(await describeError(response));
  const data = await response.json();

  const overview = reviewOverview(data);
  const outdir = typeof args.outdir === "string" ? args.outdir : "out/er";
  fs.mkdirSync(outdir, { recursive: true });
  const write = (view, name) => {
    if (!view) return;
    const file = path.join(outdir, `${name}.${format}`);
    if (format === "svg") writeSvg(file, view.svg);
    else fs.writeFileSync(file, Buffer.from(format === "vsdx" ? view.vsdxBase64 : view.pngBase64, "base64"));
    console.log(`  ✓ ${name} → ${file}`);
  };
  console.log(`实体 ${data.entities.length} · 联系 ${data.relationships.length} · 集成提示 ${data.conflicts.length}`);
  const safe = (value) => String(value ?? "").replace(/[\\/:*?"<>|：]/g, "-").slice(0, 60);
  if (args["single-overview"]) {
    for (const item of data.conflicts) console.warn("  · " + (typeof item === "string" ? item : item.message ?? JSON.stringify(item)));
    write(overview, "总ER-不含属性");
    console.log("已检查单图结构。交付前请逐项对照原始表、外键、业务联系和成图。");
    return;
  }
  data.partials.forEach((view, index) => write(view, `${String(index + 1).padStart(2, "0")}-分ER-${safe(view.title || view.id)}`));
  write(data.global, "总ER-不含属性");
  if ((data.globalPages?.length ?? 0) > 1) {
    data.globalPages.forEach((view, index) => write(view, `总ER-不含属性-第${index + 1}页`));
  }
  if ((data.globalFullPages?.length ?? 0) > 0) {
    data.globalFullPages.forEach((view, index) => write(view, `总ER-含属性-第${index + 1}页`));
  }
  for (const item of data.conflicts) console.log(`  · ${typeof item === "string" ? item : item.message ?? JSON.stringify(item)}`);
}

async function cmdUsecase() {
  requireBase();
  // /usecase/views 同样不校验 API Key，不做 Key 预检。
  const source = readSource();
  if (!source.trim()) die("缺少用例图 DSL，请用 --file 或 --source 提供输入。");
  const format = exportFormat();
  const page = pageFromArgs("usecase");
  await precheck([{kind:"usecase",source,page}]);
  const response = await postJson(`${base}/api/v1/usecase/views`, { source, page, format, dpi: Number(args.dpi === "600" ? 600 : 300) });
  if (!response.ok) die(await describeError(response));
  const data = await response.json();

  const outdir = typeof args.outdir === "string" ? args.outdir : "out/usecase";
  fs.mkdirSync(outdir, { recursive: true });
  const safe = (value) => String(value ?? "").replace(/[\\/:*?"<>|：]/g, "-").slice(0, 40);
  const write = (view, name) => {
    if (!view) return;
    const file = path.join(outdir, `${name}.${format}`);
    if (format === "svg") writeSvg(file, view.svg);
    else fs.writeFileSync(file, Buffer.from(format === "vsdx" ? view.vsdxBase64 : view.pngBase64, "base64"));
    console.log(`  ✓ ${name} → ${file}（用例 ${view.usecases.length}）`);
  };

  console.log(`${data.title ? data.title + " · " : ""}参与者 ${data.actorCount} · 角色图 ${data.views.length} 张${args["with-overview"] === true ? " + 总览 1 张" : ""} = 共 ${data.views.length + (args["with-overview"] === true ? 1 : 0)} 张`);
  data.views.forEach((view, index) => write(view, `${String(index + 1).padStart(2, "0")}-${safe(view.actorLabel)}用例视图`));
  if (args["with-overview"] === true) write(data.overview, "总览-全角色用例图");
  const idle = Math.max(0, data.actorCount - data.views.length);
  if (idle) console.log(`  · ${idle} 个参与者没有任何「角色 -> 用例」关联，未单独出图`);
  for (const item of data.shared ?? []) console.log(`  · 共用用例「${item.label}」出现在 ${item.actors.join("、")} 的图里`);
  for (const item of data.orphans ?? []) console.log(`  · 未关联用例「${item.label}」：没有角色使用它，也没有被 include/extend 引用`);
  if (data.layoutHint) console.log(`  ${data.layoutHint}`);
  if (!(data.viewCount > 0)) process.exitCode = 1;
}

/** 自检：地址、密钥、DNS、健康检查、能力自述。换域名或连不上时先跑这个。 */
async function cmdDoctor() {
  console.log("SE Diagram Studio 自检\n");
  console.log(`  服务地址  ${base || "（未配置）"}`);
  console.log(`  API Key   ${key ? "已配置" : "未配置；免积分检查仍可用"}`);
  if (!base) {
    console.log("\n✗ 先设置服务地址：export DIAGRAM_STUDIO_BASE='https://你的服务地址'");
    process.exitCode = 1;
    return;
  }

  let host = "";
  try {
    host = new URL(base).hostname;
    const { address, family } = await dns.lookup(host);
    console.log(`  DNS       ${host} → ${address}（IPv${family}）`);
  } catch (error) {
    console.log(`  DNS       ${host || base} 解析失败：${error.code || error.message}`);
    console.log("            域名可能已过期或被撤销解析；换地址用 --base 或 DIAGRAM_STUDIO_BASE");
  }

  for (const [name, url, summarize] of [
    ["健康检查", "/api/health", (body) => `${body?.status ?? ""} · 数据库 ${body?.database ?? "?"}`],
    ["能力自述", "/api/v1/capabilities", (body) => `图型 ${body?.kinds?.length ?? "?"} 种`],
  ]) {
    const started = Date.now();
    try {
      const response = await fetch(`${base}${url}`, { signal: AbortSignal.timeout(10000) });
      const body = await response.json().catch(() => null);
      console.log(`  ${name}      ${response.status} ${Date.now() - started}ms ${summarize(body)}`);
    } catch (error) {
      console.log(`  ${name}      连接失败：${error.cause?.code || error.name}`);
    }
  }
}

const usage = `SE Diagram Studio CLI

  node ds.mjs doctor
  node ds.mjs kinds
  node ds.mjs syntax <kind>
  node ds.mjs prompt <kind> [--out prompt.txt]
  研究数据图可选 km、forest、agreement、roc、correlation，先用 kinds 核对服务版本。
  check 和渲染都会提交输入。请仅使用获准分享的去标识数据，敏感资料在浏览器本地制图和下载。
  node ds.mjs render --kind <kind> --file <dsl> [--out a.svg] [--outline] [--format svg|png|vsdx] [--dpi 600]
                     [--theme mono|color] [--orientation portrait|landscape] [--margin 15] [--font-size 16]
                     [--functional-layout auto|tree|compact]  # 仅功能结构图，check 与 batch 同样支持
                     [--usecase-boundary on|off]           # 仅用例图，check 与 batch 同样支持
  node ds.mjs export --id <diagramId> [--out 文件名] [--format svg|vsdx|png|json] [--dpi 300|600]
  node ds.mjs paper  --file flow.dsl [--out flow.svg]       # 一张流程原图
  node ds.mjs check  --kind <kind> --file <dsl>  # 免积分预检
  node ds.mjs batch  --manifest list.json [--outdir out] [--format svg|png|vsdx]
  node ds.mjs er     --file schema.sql [--outdir out/er] [--format svg|png|vsdx] [--single-overview]
                     # 仅要一张完整无属性总图时启用。结构或联系名称需复核时停止写入。
  node ds.mjs ucv    (--file usecase.dsl | --source <dsl>) [--outdir out/usecase] [--format svg|png|vsdx] [--with-overview]
                     [--usecase-boundary on|off]
                     # 每位参与者 1 张。--with-overview 另存总览。
                     # 未传边界选项时按 DSL 的 boundary: on 或 off，默认无框。
                     # 只有开启边界且 DSL 提供 title: 才显示框内标题。

  环境变量：DIAGRAM_STUDIO_BASE（当前 ${base || "未配置"}）· DIAGRAM_STUDIO_API_KEY`;

try {
  if (args["single-overview"] !== undefined && (cmd !== "er" || args["single-overview"] !== true))
    die("--single-overview 是 er 命令的无值开关。");
  if (args["usecase-boundary"] !== undefined && !["check","render","batch","ucv","usecase"].includes(cmd))
    die("--usecase-boundary 仅用于用例图的 check、render、batch 和 ucv。已保存的图稿请先调整并保存后再导出。");
  if (cmd === "doctor") await cmdDoctor();
  else if (cmd === "kinds") await cmdKinds();
  else if (cmd === "syntax" || cmd === "prompt") await cmdSyntax();
  else if (cmd === "paper") await cmdPaperFlow();
  else if (cmd === "render") await cmdRender();
  else if (cmd === "export") await cmdExport();
  else if (cmd === "check") await cmdCheck();
  else if (cmd === "batch") await cmdBatch();
  else if (cmd === "er") await cmdEr();
  else if (cmd === "ucv" || cmd === "usecase") await cmdUsecase();
  else console.log(usage);
} catch (error) {
  console.error("✗ " + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
