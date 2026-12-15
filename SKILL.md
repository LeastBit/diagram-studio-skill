---
name: diagram-studio
description: 使用 SE Diagram Studio 从需求、源码或建表 SQL 生成论文插图和可编辑 Visio 绘图。适用于流程图、角色用例图、模块功能结构图、时序图、概念 E-R、数据库 ERD 及服务目录中的其他图型。读取图型规则并预检，通过本机 API Key 出图并交付编辑链接，按图稿 ID 重新导出用户保存的版本。
metadata:
  agent_created: true
---

# SE Diagram Studio

本技能由外部 AI 在当前会话中执行。网页提供绘图工作室和编辑器，业务分析、选图、编写 DSL、解释校验结果与复查成图均由当前会话助手完成。输入 DSL 时只提交已核实的业务对象、条件和关系。

按用户要回答的问题选择图型。每次新会话先读服务当前支持的图型、规则与示例，使用用户提供的业务材料填写。画图不需要用户逐步重复确认已授权的操作。

## 先确认密钥与任务类型

- 优先使用用户在本机配置的 `DIAGRAM_STUDIO_API_KEY`。只检查是否已配置，例如运行 `node scripts/ds.mjs doctor`。切勿打印密钥、把密钥写入文件或编辑链接、要求用户在聊天中粘贴密钥或转发给他人。
- 正式出图缺少密钥时，提示用户在绘图工作室的“API Key”页面创建密钥，通过本机环境变量或安全凭据设置提供。可先完成规则读取、编写 DSL 与免积分预检。只在用户授权的服务上使用对应的密钥。
- 用户已经在编辑器微调并保存，或明确要求取回某个图稿时，直接按文末说明运行 `export --id`。保留已保存的布局，避免再次调用计费生成接口。

## 新图先读取图型约定

客户端需要 Node.js 18 或更高版本。在技能目录执行以下命令。自建服务用 `DIAGRAM_STUDIO_BASE` 或 `--base` 指定，默认服务为 `https://47-251-74-254.sslip.io`。

```bash
node scripts/ds.mjs kinds
node scripts/ds.mjs syntax usecase
node scripts/ds.mjs prompt functional
node scripts/ds.mjs prompt chen-er --out chen-prompt.txt
```

- `kinds` 从当前服务列出可选图型。已经知道目标时直接执行 `syntax <kind>`，读取对应的 `syntax`、`rules` 和 `example`。服务新增图型沿用这套流程，按返回的标识调用。
- `prompt <kind>` 输出适合复制到 AI 对话的提示词。把业务需求附在末尾。当前会话已给材料时，直接据此编写 DSL。示例只演示语法。旧版服务缺少 `prompt` 时，命令基于它的语法、规则与示例整理提示。
- 图型查询、`check`、`er` 和 `ucv` 无需配置密钥。

## 同一主题下区分图意

**用例图优先按角色列业务目标。** 每位真实角色一张图，用 `actor`、`usecase` 和 `->` 表达角色能完成的事情。关联用无箭头实线从角色手部斜向目标椭圆，处在同一高度的目标允许水平直连。默认省略 `include` 和 `extend`。用户明确指定或既有材料明确给出这两种关系时保留，分别核对包含方向和扩展方向。不要主动把登录、权限校验、数据库写入等内部步骤挂到每个用例。

**功能结构图按模块分解具体职责。** 第一层是系统，第二层是模块，第三层是该模块内部能单独核实的功能。以“管理员审核预约申请”为例，用例图保留“审核预约申请”，功能图在“审核与调度”下展开“审核队列、驳回原因维护、调度分配、通知重试”。只写材料支持的职责。两图一同交付时，逐项检查是否把角色改成模块后照抄了同一组叶子。

| 用户关注的问题 | 优先图型和检查点 |
| --- | --- |
| 一项业务如何成功、拒绝、重试与结束 | `flowchart`。论文用 `paper` 保留一张完整图，明确条件与回退目标 |
| 谁负责哪一步、在何处移交 | `swimlane`。每个动作归属一条泳道，互斥汇合用 merge，并发同步用 join |
| 各服务按什么顺序交互 | `sequence`。请求、返回与分支均需有对应对象，长消息在生命线间排版 |
| 业务对象的联系与基数 | `chen-er` 或 `er`。从业务约束或显式外键取证 |
| 表字段、主外键和可选性 | `erd`。依据真实 DDL 核实约束 |

其他类型查当前服务目录和[语法参考](references/dsl-syntax.md)。类图关注成员与关系，数据流图关注数据和加工，架构图关注分层，部署图关注设备和运行环境。

### 同题可直接执行的示例

角色用例图以实验员为参与者，列出其实际业务目标。写入 `roles.dsl` 后运行 `node scripts/ds.mjs ucv --file roles.dsl --outdir figures/roles`。

```text
title: 实验设备共享平台
actor 实验员 as Lab
usecase 审核预约申请 as Review
usecase 确认设备交接 as Handoff
usecase 登记归还验收 as Return
Lab -> Review
Lab -> Handoff
Lab -> Return
```

同一平台的功能结构图按职责组织。以下内容保存为 `modules.dsl`，用 `render --kind functional` 输出。对应“审核预约申请”的模块需要明确队列维护和驳回处理，内部功能不逐个重复放到角色图中。

```text
实验设备共享平台
  审核与调度
    审核队列
    驳回原因维护
    调度分配
  借还验收
    凭证校验
    附件清点
    状态恢复
```

**反例与修法**

- 角色图反例 `Review ..> Login: include`。仅因系统有登录功能就加这条边，会无依据地断定每次审核都包含登录。原需求只说明实验员能审核时，写 `Lab -> Review` 即可。若用户提供的 DSL 已明确存在包含关系，完整保留并核对。可选处理写作 `Repair ..> Return: extend`，箭头由扩展指向基础。
- 功能图反例是在“实验员”下逐行照抄三个角色目标。改为系统、模块、职责三级清单。反例 `实验设备共享平台 -> 审核与调度` 会混入流程语法，改用缩进。
- 流程图反例 `D -> Retry: 否` 后没有 Retry 的去向。核实重试目标后追加 `Retry -> A`，保留失败路径。若这是业务终止，应显式声明结束节点。返回路径也要存在可达出口。
- E-R 反例 `attribute 姓名 as Name` 缺少宿主。独立单图语法补为 `attribute 姓名 as Name of User`，其中 User 必须先声明。单列唯一外键不可固定写成一对多，字段名相似也不能当作外键证据。

### 其余图型的最小验收规则

- `class` 核对属性和方法归属、继承方向及循环，确认实现指向接口。多重性必须能从资料追溯。
- `dfd` 每条流写数据名，外部实体与存储之间经过加工，逐层核对输入输出。
- `architecture` 每个组件归到真实层，`component` 区分提供和依赖的接口，`deployment` 标明制品实际所在环境与协议。
- `activity` 用守卫区分互斥出口，并行分叉应按业务决定何处同步。跨角色移交优先选泳道图。
- `state` 追踪同一个对象，状态写“待审核”“已确认”等稳定事实，事件放在转移上。初始箭头不带触发条件，终态没有出口。核实驳回、取消或重新提交是否是实际允许的转移。
- `bpmn` 区分独立参与方与同一组织内的泳道。池内用顺序流 `A -> B`，跨池只能使用有名称的消息 `A ~> B: 预约请求`。互斥出口写明条件，并行任务与同步位置需一一核实。
- `network` 按设备、所属区域和真实链路组织，端点、方向、网络分区和标注都需有证据。缺少的协议、端口和网段留作待核实。
- 对象生命周期优先查 `state`，设备链路与网络分区查 `network`，跨组织事件、任务和网关查 `bpmn`。只有当前服务在 `kinds` 列出对应标识时才调用。不要把旧图型关键字直接移植到新图型。未列出时说明版本差异，保留用户原意。

## 编写与校验

1. 先列业务对象、角色、判断、联系和归属，再写 DSL。先声明后引用，英文别名唯一，显示名可用中文。输入只含 DSL 正文。术语和约束有歧义时先核对需求或源码，再向用户提出具体问题。
2. 论文原图采用白底、黑线、宋体、二维图元。流程图主线沿图元中心轴上下直通，输入输出平行四边形也沿中心轴进出，横向回线落在斜边中点。判断框接顶点，方向用实心三角箭头。同向汇入同一目标时末段只画一个箭头。仅在条件结果、后续动作、副作用均相同时合并判断。图号、图注、分段括线和侧边说明留给正文排版。
3. 在本地对照输入，逐一检查别名、缩进、重复声明、字段归属、条件与去向。再用 `check` 获取行号与问题。该命令调用 `POST /api/v1/validate`，免积分，不触发计费生成。`render`、`paper`、`batch` 和 `ucv` 已内置预检。批量发现错误时列出相应项序号并暂停整批。修复后再次预检，禁止删除角色、节点、关系或属性来消除告警。遇到旧服务兼容问题看[接口说明](references/api-reference.md)。
4. 查看实际 SVG 和目标导出文件。逐项核对所有节点、每条关系的两个端点、判断语义、文字与线框、汇合箭头和屏幕外裁剪。预检零错误仍需视觉复验。参阅[构图与验收](references/figure-quality.md)。

```bash
node scripts/ds.mjs check --kind flowchart --file flow.dsl
node scripts/ds.mjs paper --file flow.dsl --out figures/flow.svg
node scripts/ds.mjs render --kind functional --file modules.dsl --out figures/modules.vsdx
node scripts/ds.mjs render --kind sequence --file messages.dsl --format png --dpi 600 --out figures/messages.png
node scripts/ds.mjs batch --manifest list.json --outdir figures
node scripts/ds.mjs ucv --file roles.dsl --outdir figures/roles
```

角色图按有直接业务关联的参与者各输出一张。需要逐张在线编辑时，先按角色整理独立 DSL，保留已确认的包含和扩展方向，再用 `render --kind usecase` 或 `batch` 生成。使用免密的 `ucv` 拆图时，核对 `orphans` 和未关联角色，共享用例可在多个角色图中出现。只有要求全角色总览时才加 `--with-overview`。功能图只用每级两个半角空格的缩进，系统名直接写在首行。

### 外部 AI 如何纠错

- 写 DSL 前整理“原始事实、对应节点、起点、条件、终点”的核对表。每条业务规则至少映射到一处图元或联系。保持一个业务对象一个别名，引用已声明的别名，严禁将图例名或示例数据混入实际模型。
- 先从入口沿边逐项检查，再从每个终点反向追溯。出现 `FLOW_UNREACHABLE` 时找缺失的入口路径，`FLOW_DEAD_END` 时找缺失的后继步骤，`FLOW_NO_EXIT` 时核实循环退出条件。普通处理框不能代替判断，不得直接将未知分支硬接到结束框。
- `DSL_SYNTAX` 按报告行号检查别名、缩进和当前图型关键字。每次只改有依据的错误，再免费运行 `check`。同样错误反复出现时回查语法约定和业务原文，禁止重复付费碰运气。
- `review` 要回看受影响的图元，尤其是同页连接符、重复实体、泳道回线、生命线和长文字。不要把多个角色的职责、多个实体的属性或不同分支标签挪到一起以腾出空间。完成后对照核对表检查数量和方向。仍不确定的关系向用户指出具体冲突。
- 需要成套图时，在工作区比较同题角色目标与功能叶项，避免两图内容重复。按用户指定的文件类型交付，先看实际图片再确认可读性。

## 数据库与 E-R 图

- SQL 先用 `node scripts/sql-audit.mjs --file schema.sql` 本地体检。仅把显式外键当作已声明联系，检查单列和复合唯一约束。仅凭名称匹配的 `xxx_id` 保留为属性，列为待核实。源码或业务另行证实的概念联系注明依据。保留同一实体对之间的多种职责，不把猜测写成物理外键。
- `node scripts/ds.mjs er --file schema.sql --outdir figures/er` 接收 SQL、实体名称清单或分图块语法，输出实体分图、无属性总图和含属性视图。分图块示例见[SQL 与 E-R 建模](references/sql-to-erd.md)。`sql-audit.mjs --emit-dsl model.dsl` 输出供此命令使用的草稿。
- `render --kind chen-er` 和 `check --kind chen-er` 使用参与关系语法。写 `申请人` 与 `预约单` 间的联系时，先声明实体和 `relationship 提交 as Submit`，再写 `User(1) -- Submit -- (n) Request`。属性写 `key 申请人编号 as UserNo of User`。勿混入 SQL 或分图块语法。
- 无属性总图最多 64 个实体。名称清单只能表达实体。优先保留完整单图，检查重复引用和各页关系并集；含属性总图可分页。按实际表和业务范围选图，不为凑数量增删实体。

## 导出与交付

默认可编辑 SVG。需要 Visio 时传 `--format vsdx`，单图也可直接指定 `--out 文件名.vsdx`。PNG 使用 300 或 600 DPI。默认 SVG 可在资源管理器复制文件后粘贴到 Visio，目标机应有相应字体。改为超长文字时文本框可能折行。需要动态扩宽可用 Windows 工具 `scripts/copy-to-visio.ps1`。要求固定字形轮廓时才使用 SVG 的 `--outline`。

图稿及时存入交付目录，明确交付图数与复验情况，保留 DSL 和业务依据供复查。图内仅有业务图元及必要标注。用户要求只交付图片时，核对记录留在工作区。

### 在线编辑与再次导出

1. 使用密钥生成的单图、论文流程和批量成功项，按图交付本地文件及 CLI 输出的可点击 Markdown 链接“打开编辑”。多图按文件名或批量序号对应，提示用户使用密钥所属账号登录。链接只是图稿地址，不含密钥或登录凭证。
2. 命令只返回文件时，如实说明“文件已生成，服务未返回可用的编辑链接”。禁止猜测 ID、拼接未验证的外部链接、把同一链接套给其他图或为补链接而重复计费。免密 `er` 和 `ucv` 直接交付文件。
3. 用户调整并保存后，使用同一账号的密钥按已确认的图稿 ID 提取。若用户提供编辑链接，先核对服务同源及路径 `/editor/<id>`，只取 ID，不跟随陌生域名。缺少 ID 时请用户提供图稿链接或 ID。只导出已保存的版本，仍在画布上的修改需要先点击保存。

```bash
node scripts/ds.mjs export --id "$DIAGRAM_ID" --out figures/updated.vsdx
node scripts/ds.mjs export --id "$DIAGRAM_ID" --format png --dpi 600 --out figures/updated.png
node scripts/ds.mjs export --id "$DIAGRAM_ID" --out figures/updated.json
```

将 `DIAGRAM_ID` 设置为真实 ID，也可以直接把图稿 ID 作为 `--id` 的参数。提取保存版本支持 SVG、PNG、VSDX 及 JSON 工程，不重复扣除出图积分。如果旧服务不支持提取、记录过期或账号无权访问，报告实际状态，保留已有文件。
