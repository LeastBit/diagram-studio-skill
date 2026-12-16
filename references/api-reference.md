# SE Diagram Studio 接口参考

## 能力、提示词与免积分检查

服务地址取自 `DIAGRAM_STUDIO_BASE`，也可传 `--base`。线上帮助页为 `/api-docs`。这些查询和检查无需 API Key。

| 请求 | 用途 |
| --- | --- |
| `GET /api/health` | 查询服务健康状态 |
| `GET /api/v1/capabilities` | 获取 `version`、`formats`、`batchFormats`、`endpoints` 和 `kinds` |
| `POST /api/v1/validate` | 检查一张 DSL 的语法、模型和适用的成图规则，返回 JSON |

v1.5.2 支持的目录包含 25 种图型。图型以服务当前返回的 `kinds[].kind` 为准。每个条目提供名称、标准、`syntax`、`rules`、`example` 和 `prompt`。用 `node scripts/ds.mjs prompt usecase` 获取可复制的整段提示词，随后补充真实材料。使用 PowerShell 时可以直接复制到剪贴板。

```powershell
node scripts/ds.mjs prompt usecase | Set-Clipboard
```

预检也会把输入发送到所选服务。不得将身份资料或敏感研究数据发送给 API。优先使用已去标识、可对外提供的汇总数据。限制在本机处理的资料用工作室的浏览器本地渲染、下载，跳过在线预检和主动保存。

预检请求使用单图输入。单次最多 100,000 个字符。普通图预检上限为 600 行，五类研究数据图上限为 5,000 行有效数据。服务端按来源 IP 每分钟最多检查 60 次，网关还可能有独立限流。

```bash
curl -X POST "$DIAGRAM_STUDIO_BASE/api/v1/validate" \
  -H "Content-Type: application/json" \
  -d '{"kind":"flowchart","source":"start S: 开始\nend E: 结束\nS -> E"}'
```

- 检查 HTTP 状态和 JSON 两层。HTTP 200 也可能包含 `valid:false`。常规结果有 `status`（`clear`、`review`、`blocked`）、`errors`、`warnings` 和 `issues[]`。成功解析后另有节点数 `nodes`、连线数 `edges`。
- 按 `issues[].line`、`nodeId`、`edgeId`、`code`、`message` 定位错误。语法错误可能仅有行号和说明。参数错误返回 400，超行数返回 413，过频返回 429。行号从 1 开始，批量项索引从 0 开始。
- `check` 只用免积分接口。预检返回 404、405 或 501 时，该命令会说明旧版本不支持并以非零状态退出。`render`、`paper`、`batch` 和 `ucv` 碰到这些状态，会明确提示并继续使用原渲染接口，正常计费。出现其他网络错误或限流时停止提交，修复或稍后重试。缺少 `prompt` 的服务会使用返回的语法和示例拼出提示词。
- `blocked` 时修订原始 DSL 后重试。`review` 时复核具体位置。`clear` 时仍需检查导出图的字形、关系和阅读顺序。对超出当前服务行数上限的输入，先按实际研究口径核对能否汇总，禁止直接截断。

## 单图渲染

以下请求以 JSON 发送，生产环境传 `Authorization: Bearer <API Key>`。密钥由用户在 `/dashboard/keys` 创建，推荐通过 `DIAGRAM_STUDIO_API_KEY` 传递。密钥仅在创建时完整显示一次。

外部助手在用户的操作环境中读取已配置的密钥。不要把 API Key 写进聊天、示例、文件名、页面地址或日志。规则与语法从 `/api/v1/capabilities` 的当前图型条目读取，DSL 的编写和复验由外部助手完成。

| POST 路径 | 成功响应 |
| --- | --- |
| `/api/v1/render/svg` | SVG 文本，`image/svg+xml` |
| `/api/v1/render` | 同上，旧版兼容入口 |
| `/api/v1/render/png` | PNG 二进制，`image/png` |
| `/api/v1/render/vsdx` | 可编辑 Visio 二进制，`application/vnd.ms-visio.drawing` |

请求必须含 `kind` 与 `source`。可选 `page`、`dpi`（PNG 300 或 600）、`svgText`（SVG 默认为 `editable`，可选 `outline`）。SVG、PNG 和 VSDX 共用成图布局。

| page 字段 | 取值与作用 |
| --- | --- |
| `format`、`orientation` | `A4`，`portrait` 或 `landscape`。功能图省略方向时按纵向测算，其他图型按内容选择 |
| `usecaseBoundary` | 用例图专用，布尔值 `true` 开启系统边界，`false` 隐藏。省略时按 DSL 的 `boundary:` 指令，缺省隐藏 |
| `functionalLayout` | 功能结构图专用，`auto` 先测树图自然宽度并与 A4 内宽比较，`tree` 为竖条树图，`compact` 为紧凑横排 |
| `margin`、`fit` | 0–40 毫米；`page`、`width` 或 `content` |
| `fontFamily`、`fontSize` | 默认 `SimSun, serif` 和 16 px，范围 8–36 px |
| `caption`、`showPage` | 工程元数据和页面显示，论文紧凑导出由下游另排图注 |
| `theme` | 默认 `mono`，另有 `color` |

```bash
curl -X POST "$DIAGRAM_STUDIO_BASE/api/v1/render/vsdx" \
  -H "Authorization: Bearer $DIAGRAM_STUDIO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"kind":"flowchart","source":"start S: 开始\nprocess A: 登记\nend E: 结束\nS -> A -> E"}' \
  -o flow.vsdx
```

查看 `X-Diagram-Errors`、`X-Diagram-Warnings` 和 `X-Diagram-Review`。旧服务可能只返回错误数。成图前的标准检查与实际视觉验收均需完成。

## 用例图的系统边界

`POST /api/v1/validate`、单图渲染和批量的各 `items[]` 使用相同的输入。默认省略 `page.usecaseBoundary`。单独一行 `boundary: on` 或 `boundary: off` 控制 DSL 边界。显式布尔字段优先于指令，包括 `false` 覆盖 `boundary: on` 的情况。两者都没有时不画框。单独的 `title:` 只记录图名。仅当开启边界且提供了真实 `title:` 时才显示框内标题。以下请求明确要求外框、没有标题，图面不会自动补“系统”。

```json
{
  "kind": "usecase",
  "source": "actor 借用人 as Borrower\nusecase 提交预约申请 as Apply\nBorrower -> Apply",
  "page": {"usecaseBoundary": true}
}
```

`POST /api/v1/usecase/views` 在请求顶层传 `source`、可选 `page`、`format` 等，不需要 `kind`。各角色视图和总览使用同一边界设置。边界开关独立于 `page.showPage` 和图注。

```bash
node scripts/ds.mjs check --kind usecase --file roles.dsl --usecase-boundary on
node scripts/ds.mjs render --kind usecase --file roles.dsl --usecase-boundary on --out roles.svg
node scripts/ds.mjs ucv --file roles.dsl --usecase-boundary off --with-overview
node scripts/ds.mjs batch --manifest list.json --usecase-boundary off
```

CLI 的 `on`、`off` 分别转换为 JSON 布尔值 `true`、`false`。没有覆盖需求时省略选项，让服务解析 DSL。批量选项只设置用例图的默认值，清单中单项的 `page.usecaseBoundary` 优先。预检和正式出图使用同一设置。旧版服务不支持边界开关时，请核对能力目录和实际成图，无需反复提交计费渲染。

## 论文图型和页面选项

研究方法和实验设计类的四种图最多 80 行有效步骤，每栏最多 120 个字符。可在第一行写 `title: 名称`，标题最多 150 个字符。这四类图的 `kind` 分别为 `algorithm`、`roadmap`、`experiment`、`screening`，与普通单图使用相同的预检和导出路径。具体 DSL 见[语法手册](dsl-syntax.md)。请求中请保留原始换行、并行分支、融合操作、处理条件和文献数量。检查数值前后能否衔接，不能仅凭 HTTP 成功就判为事实正确。

另有五类研究数据图，`kind` 为 `km`、`forest`、`agreement`、`roc`、`correlation`。它们沿用单图请求的 `source` 字符串，具体可接受的数据列、类型和限制请查[研究数据图手册](research-data.md)。没有可用的观测或汇总数据时，先列明缺口。数值和实验对象不可臆造，拿不到完整输入时不要改用模拟值提交。在线预检、API 请求与主动保存都需要传输数据。检查返回的 `PLOT_METHOD` 方法说明和 `PLOT_REVIEW` 数据提示，出现 `PLOT_DATA` 时回查具体输入。批量响应模型、保存的图稿和 JSON 工程可能包含 `metadata.plotSource` 原始研究输入。不要把含敏感信息的工程或日志直接转发给他人。

CLI 单图 `render` 和 `check` 可传 `--functional-layout auto|tree|compact`、`--orientation portrait|landscape`、`--font-size 16`。对应的 API 字段分别为 `page.functionalLayout`、`page.orientation` 和 `page.fontSize`。例如

```json
{
  "kind": "functional",
  "source": "实验设备共享平台\n  借还验收\n    凭证校验\n    附件清点",
  "page": {"orientation": "portrait", "margin": 20, "fontSize": 16, "functionalLayout": "auto"}
}
```

批量命令的页面参数作为默认值，清单中单项的 `page` 字段优先。功能布局只应用于 `functional` 项。已保存版本的提取沿用保存时的排版。调整页面设置后应先保存，再按 ID 提取。

## 编辑链接与已保存版本

- 单图成功响应保留原文件内容，另可返回 `X-Diagram-Id` 和 `X-Diagram-Edit-Path`。批量响应取每个成功项自己的 `results[i].diagramId` 和 `results[i].editPath`。论文流程视图取顶层 `diagramId` 与 `editPath`。
- 生成后仅在密钥鉴权、本次响应与配置的服务同源、ID 合法、相对路径严格等于 `/editor/<id>` 时，以服务的协议、主机及端口加上该路径构成“打开编辑”链接。一个 ID 只含 1–128 个英文字母、数字、下划线或连字符，保留路径 `new` 不作为图稿 ID。拒绝绝对地址、双斜线、查询串、片段、额外路径段和不匹配的 ID。无可用链接仍交付本地文件。
- 编辑链接由密钥所属账号登录后使用。用户点击保存后，用对应账号的密钥请求 `GET /api/v1/diagrams/<id>/export?format=svg&dpi=300`。此请求提取已保存版本，不重复计费。禁止因导出失败而自动改调付费渲染。

| `format` | 导出内容 | Content-Type |
| --- | --- | --- |
| `svg` | 可编辑文字 SVG | `image/svg+xml` |
| `vsdx` | Visio 绘图 | `application/vnd.ms-visio.drawing` |
| `png` | 位图，`dpi` 可选 300 或 600 | `image/png` |
| `json` | 图稿工程 | `application/json` |

将 `DIAGRAM_ID` 设置为实际的图稿 ID 后执行。

```bash
node scripts/ds.mjs export --id "$DIAGRAM_ID" --out updated.svg
node scripts/ds.mjs export --id "$DIAGRAM_ID" --format png --dpi 600 --out updated.png
```

## 批量渲染

`POST /api/v1/render/batch` 接收 `{format,items}`，每批 1–10 项。`format` 为 `svg`、`png`、`vsdx` 或 `json`，每个 item 沿用单图输入。若各 PNG 需要 600 DPI，逐项设置 `dpi:600`。返回 `count`、`succeeded` 和 `results[]`。成功项包含 `index`、`kind`、`ok`、`model`、`page`、`issues`、`quality`、`mime`。SVG 取 `svg`，PNG 与 VSDX 解码 `base64`。失败项查看 `message`。

CLI 在提交前逐个预检，任一项有错误时不提交该批。服务执行中若部分失败，保留其余成功结果并报告失败索引。直接调用 `format:"json"` 的批量接口仍按张计费。只做预检时选 `/validate`。

## 专用视图

- `POST /api/v1/flowchart/views` 需要密钥，输入 `source`、可选 `page`、`format`（`svg` 或 `vsdx`）和 `svgText`。返回单张连续流程 `figures[0]` 和 `issues`。CLI 的 `paper --format png` 使用单图 PNG 入口。
- `POST /api/v1/usecase/views` 输入角色 DSL（最多 20,000 字符）。默认各角色仅声明显式业务目标，斜直线无箭头。用户明确提供关系时保留 `include` 和 `extend`。角色视图从直接关联用例出发，保留显式依赖，并补入以这些目标为基础且未由其他角色直接承担的扩展用例。每位有直接关联的参与者对应一个 `views[]` 项，`ucv --with-overview` 另存 `overview`。核对 `shared`、`orphans`、`layoutHint` 及未关联角色。
- `POST /api/v1/er/views` 输入建表 SQL、实体清单或[分图块语法](sql-to-erd.md)。无属性总图支持最多 64 个实体。SQL 只用显式外键建联系，唯一外键对应至多一条子记录。仅由名称匹配的字段保留为属性，待核实项见 `conflicts`。响应含 `entities`、`relationships`、`partials`、`global`、`globalPages`、`globalFullPages` 和 `layoutHint`。多页时逐页核对关系与基数。通用 `chen-er` 参与语法和 `er/views` 块语法不可混用。

E-R 和用例视图入口无需密钥。两者传 `{source,format,dpi}`，可选 `svgText`。用例视图另可传 `page.usecaseBoundary` 控制角色图与总览。各视图对象均有 `svg`，PNG 另有 `pngBase64`，VSDX 另有 `vsdxBase64` 和 `mime`。论文流程视图的 VSDX 也使用 `vsdxBase64`。

### 无属性总图复核

- `POST /api/v1/er/views` 的 `overviewReview` 描述服务收到的总图。单图候选须同时满足 `single === true`、`pages === 1`、`panels === 0`、`references === 0` 且 `isolated` 是空数组。将 `entities` 和 `relationships` 的数量及实际清单与输入依据逐项核对。
- 明确要求完整总图时，用 `node scripts/ds.mjs er --file model.dsl --outdir figures/overview --single-overview`。该选项只在 CLI 本地检查响应，不给服务额外传参数。通过后只写 `globalPages[0]` 一份无属性总图。复核信息缺失、分区、重复引用、孤立项、端点异常或物理词误作联系名时以非零状态退出，写入前停止。已有文件不自动清除，用新目录避免把旧文件当本轮结果。
- 未启用该开关时仍按兼容模式输出全套视图。不要把 `global` 别名看成多页结果的合并图。含属性页和分图不计入无属性总览页数。对 `chen-er` 的预检、单图及批量输出，检查 `ER_PARTITIONED`、`ER_REFERENCE`、`ER_ISOLATED_ENTITY` 与 `PHYSICAL_TERM_IN_CONCEPT`。服务允许渲染时，复核提示仍需处理。

## 计费、留存与排错

单图、论文流程与批量生成按张计费，普通用户每张 1 积分，管理员不扣积分。命中缓存的重复渲染仍计费。渲染与批量生成结果会保存到密钥所属账号的图表库，普通用户保留期以工作台的 `expiresAt` 为准。交付时及时保存本地文件。预检和视图请求也会向所选服务发送输入，处理敏感材料前核对服务地址和数据范围。

| 状态 | 排查方式 |
| --- | --- |
| 400 或 `valid:false` | 用 `check` 查看语法、字段或关系错误，块语法查专用接口 |
| 401 / 402 / 403 | 核实密钥、积分或账号权限 |
| 404 / 405 / 501 | 用 `doctor` 和 `kinds` 查看部署版本和路由 |
| 413 / 429 | 检查输入大小、并发和限流，避免反复提交计费请求 |
| 500 / 网络中断 | 检查服务状态和已生成记录，确认是否已计费后重试 |
