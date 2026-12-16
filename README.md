# Diagram Studio Skill · v1.5.2

> 外部 AI 读取这里的制图规则并编写 DSL。SE Diagram Studio 提供语法校验、确定性布局与文件导出，图稿支持 SVG、PNG 和 VSDX。

将技能装入本地助手后，助手按当前服务的规则与示例编写 DSL，仅对允许提交给服务的数据进行免积分预检。用户可到[绘图工作室](https://47-251-74-254.sslip.io/studio)查看输入格式和编辑图稿。自然语言理解和业务事实核对由外部助手完成。

---

## 为什么需要它

用例图按角色说明业务目标，默认隐藏系统边界和框内标题。功能结构图按模块细化实现职责。根据数据授权范围选择在浏览器本地制图或调用 API，出图后核对实际业务含义和文字间距。

| 能力 | 说明 |
|---|---|
| 25 种图型 | 流程图 / 用例图 / 功能结构图 / 时序图 / 类图 / 数据流图 / 架构图 / 构件图 / 概念 E-R / 数据库 ERD / 泳道图 / 活动图 / 部署图 / 状态图 / 网络拓扑图 / BPMN 协作图 / 算法原理图 / 技术路线图 / 实验设计图 / 文献筛选图 / KM 曲线 / 森林图 / 一致性图 / ROC 曲线 / 相关矩阵 |
| 输出格式 | 可编辑 SVG、PNG（300 / 600 DPI）和可编辑的 Visio 绘图（.vsdx） |
| 规范自检 | 响应头 `X-Diagram-Errors` 返回错误数。先用免积分的 `check` 检查并按行修订 |
| 编辑与复用 | 凭 API Key 生成后按图交付“打开编辑”链接，保存后可按 ID 导出当前版本，无需重复渲染计费 |
| 批量渲染 | 单次请求最多 10 张，预检有错误时先修订输入 |
| **SQL 体检** | 本地分析建表脚本，找出引擎推断不到的业务联系（审核人、发布者、多对多中介表），生成概念 E-R DSL 骨架 |
| **用例图按角色拆图** | 用例图的**默认**出图方式：一段用例 DSL → 每个参与者一张独立用例图（张数 = 角色数），加 `--with-overview` 再附 1 张全角色总览；公共用例自动带出，孤立用例单独提示 |
| 零依赖 CLI | `scripts/ds.mjs` + `scripts/sql-audit.mjs` 只用 Node.js 内置模块，无需 `npm install` |

---

## 安装

### 方式一：下载压缩包（推荐）

从[网站下载技能包](https://47-251-74-254.sslip.io/downloads/diagram-studio.zip?v=1.5.2)，将 `diagram-studio.zip` 解压到本地技能目录。

```bash
# macOS / Linux
unzip diagram-studio.zip -d ~/.workbuddy/skills/

# Windows (PowerShell)
Expand-Archive diagram-studio.zip -DestinationPath "$env:USERPROFILE\.workbuddy\skills\"
```

### 方式二：克隆仓库

```bash
git clone https://github.com/LeastBit/diagram-studio-skill.git \
  ~/.workbuddy/skills/diagram-studio
```

安装后目录形如：

```
~/.workbuddy/skills/diagram-studio/
├── SKILL.md
├── references/
│   ├── dsl-syntax.md        # 25 种图型的 DSL 伪代码语法
│   ├── research-data.md     # 研究数据图的输入、算例和方法来源
│   ├── figure-quality.md    # 逐图检查要点
│   ├── sql-to-erd.md        # 脏 SQL → 规范 E-R 图：补全引擎看不见的关系
│   └── api-reference.md     # 鉴权 / 计费 / 端点 / 错误码
└── scripts/
    ├── ds.mjs               # 零依赖 CLI（出图）
    └── sql-audit.mjs        # 零依赖 CLI（SQL 体检 / 生成 DSL 骨架）
```

---

## 配置 API Key

登录[密钥管理](https://47-251-74-254.sslip.io/dashboard/keys)并创建 API Key，在本机环境变量或助手的安全凭据设置中配置 `DIAGRAM_STUDIO_API_KEY`。密钥仅供当前服务鉴权，请勿贴入会话、写入图稿、编辑链接或提交到代码库。命令 `node scripts/ds.mjs doctor` 可检查配置状态。

自建服务可通过 `DIAGRAM_STUDIO_BASE` 或 `--base` 指定地址。默认绘图工作室路径为 `/studio`，API 文档位于 `/api-docs`。

---

## 研究资料与隐私

先确认数据能否发送给所选服务。优先用经授权的去标识汇总数据，勿向 API 提交身份信息、个人记录或敏感研究资料。绘图工作室可以在浏览器本地排版和下载，输入无需经过服务器。限制在本机处理的资料采用这种方式，不要在线保存或调用 API。

`kinds`、`syntax`、`prompt` 查询图型和规则，不需要研究数据。主动保存和 API 制图会传输输入，免积分的 `check` 也会发送完整 DSL。工程文件和保存的图稿可能保留研究输入，交付前要核对内容与分享范围。

## 快速开始

```bash
cd ~/.workbuddy/skills/diagram-studio

# 列出 25 种图型
node scripts/ds.mjs kinds

# 查看某种图型的 DSL 语法
node scripts/ds.mjs syntax sequence
node scripts/ds.mjs prompt usecase
node scripts/ds.mjs check --kind flowchart --file flow.dsl

# 从 DSL 文本渲染 SVG
node scripts/ds.mjs render --kind flowchart --source "start S: 开始
input I: 输入读者证号
end E: 结束
S -> I -> E" --out fig-3-1.svg

# 直接生成可编辑的 Visio 文件
node scripts/ds.mjs render --kind flowchart --file flow.dsl --out flow.vsdx

# 出 600 DPI PNG
node scripts/ds.mjs render --kind usecase --file uc.dsl \
  --format png --dpi 600 --out fig-3-1.png

# 只做规范校验，不出图（查看错误码）
node scripts/ds.mjs check --kind flowchart --file fc.dsl

# 用例图按角色拆成多张（每个参与者一张 + 全角色总览）
node scripts/ds.mjs ucv --file uc.dsl --outdir figures/usecase --with-overview
```

命令 `check` 使用免积分的 `POST /api/v1/validate` 检查语法与模型。外部助手应先查 `syntax` 或 `prompt`，再按行号、错误码和提示修正输入。成图后仍需逐项核对图形、业务含义和文字间距。

### 打开编辑并按 ID 重新导出

1. 使用密钥执行 `render`、`paper` 或 `batch`。服务有保存记录时，CLI 会按图输出可点击的“打开编辑”链接。批量输出保留各项序号。外部助手应把每份文件连同它的链接交给用户。
2. 在浏览器中使用同一账号打开链接，微调文字、图形或位置并点击保存。链接指向 `/editor/<id>`，最后一段是图稿 ID。它不授予其他账号访问权。
3. 在本机将 `DIAGRAM_ID` 设为真实的图稿 ID，使用该账号的密钥提取最新保存版本。下列命令都会调用 `GET /api/v1/diagrams/<id>/export`，不扣新的生成积分。

```bash
node scripts/ds.mjs export --id "$DIAGRAM_ID" --out updated.svg
node scripts/ds.mjs export --id "$DIAGRAM_ID" --out updated.vsdx
node scripts/ds.mjs export --id "$DIAGRAM_ID" --format png --dpi 600 --out updated.png
node scripts/ds.mjs export --id "$DIAGRAM_ID" --out updated.json
```

旧服务未返回可用链接时，CLI 仍交付已生成文件。免密的 `er` 和 `ucv` 直接提供文件。如需每个角色的编辑链接，应先准备各角色独立的 DSL，使用 `render --kind usecase` 或 `batch` 生成。遇到图稿过期、账号不匹配或服务未支持提取时，先核查工作室中的记录。

---

## 研究数据图

以下五种研究图型由数据决定坐标、区间或矩阵。先查目录，再按问题选择图型。缺少原始观测或适用的汇总数据时，先列出所缺字段和口径。禁止复制演示数字、反推或虚构观测。以下命令中，`authorized.dsl` 指已获准提交的研究级汇总。

```bash
node scripts/ds.mjs kinds
node scripts/ds.mjs syntax forest
node scripts/ds.mjs prompt roc
node scripts/ds.mjs check --kind forest --file authorized.dsl
node scripts/ds.mjs render --kind forest --file authorized.dsl --out forest.svg
```

| kind | 研究问题 | 必要数据 |
| --- | --- | --- |
| `km` | 从共同起点到首次事件的时间有多长 | 分组、时间、事件或右删失，相同时点状态可以按数量汇总 |
| `forest` | 不同研究的效应和区间如何比较 | 效应量口径、估计、区间、正权重。有明确合并结果才画菱形 |
| `agreement` | 同一对象的两种测量结果相差多少 | 方法名、统一单位及至少两对读数，确认差值方向 |
| `roc` | 模型如何区分正类和负类 | 每个样本的真实类别与对应模型分数，确认分数方向。仅凭 AUC 无法还原曲线 |
| `correlation` | 多个变量间的相关性如何 | 变量名、Pearson 或 Spearman、完整系数矩阵或完整配对观测 |

输入以 DSL 文本提供。参阅[研究数据图手册](references/research-data.md)中的分图型格式、模拟算例和原始文献。交付前核对实际的坐标、组别、单位、样本范围和关键统计量。不得为了避开曲线交点而更改数据。

## 研究方法与设计插图

使用 `kinds` 获取当前部署的能力清单，再用 `syntax <kind>` 确认输入约定。以下四类图表达研究过程与方案。每张图可选一行 `title: 名称`，后续逐行描述。

| 图型 | 表达内容 | 输入要点 |
| --- | --- | --- |
| `algorithm` | 算法从输入到输出的计算过程 | 写 `input`、`step`、`output`。有并行处理时用 `parallel` 和竖线分隔分支，下一行必须写 `fuse` |
| `roadmap` | 各研究阶段的内容与方法 | 每行 `stage 阶段 \| 研究内容 \| 方法` |
| `experiment` | 共同输入下的组间对照 | 用 `sample` 写共同输入，每行 `group 组名 \| 处理条件`，以 `measure` 写共同指标 |
| `screening` | 文献检索、排除和最终纳入 | 每轮 `screen 进入量 阶段 \| 排除量 原因`，以 `include 最终数量 说明` 收尾 |

文献筛选的每轮余数必须与下一轮进入数量或最终纳入量相等。遇到缺失或矛盾的数据，先查证原始记录。研究主题相同的多张图应各自回答计算方法、研究路线、组间比较或筛选依据，不能靠复制同一组节点凑齐图型。参阅[完整语法与示例](references/dsl-syntax.md)。

```bash
node scripts/ds.mjs syntax algorithm
node scripts/ds.mjs check --kind algorithm --file method.dsl
node scripts/ds.mjs render --kind algorithm --file method.dsl --out method.svg
```

单图交付前，应打开生成文件，核对输入数据、步骤或列对应、箭头、框线和文字。在线编辑后，使用同一账号凭图稿 ID 取回最新保存版本，逐项比对改动。重新提取保留已保存的页面设置。

## 功能图的 A4 排布

功能图按“系统、业务模块、模块内具体职责”逐级缩进。用例图说明角色目标，各自表达不同层次。默认 `--functional-layout auto` 先测树图自然宽度，再与 A4 可用内宽比较。能放下时保留树状竖条，过宽时单根结构改为模块与职责紧凑横排，按可用宽度分行。可显式指定 `tree` 或 `compact`。

```bash
node scripts/ds.mjs check --kind functional --file modules.dsl --orientation portrait --font-size 16 --functional-layout auto
node scripts/ds.mjs render --kind functional --file modules.dsl --orientation portrait --font-size 16 --functional-layout auto --out modules.vsdx
```

`--orientation` 使用 `portrait`（纵向）或 `landscape`（横向），`--font-size` 使用 8–36 像素。默认每侧留白 20 毫米，A4 纵向可用内宽 170 毫米，横向为 257 毫米。批量渲染可以在每个功能图的 `page.functionalLayout` 指定布局，单项设置优先。

## 从现成 SQL 出 E-R 图

建表语句中的显式外键与唯一约束是关系和基数的依据。仅凭字段名匹配得到的关系需要结合源码或业务资料核实，不能据此直接补画。

先做本地体检（不联网、不消耗积分）：

```bash
# 体检报告：哪些联系能画、哪些画不出来、各自该怎么修
node scripts/sql-audit.mjs --file schema.sql

# 直接生成概念 E-R DSL 骨架（含待确认项注释）
node scripts/sql-audit.mjs --file schema.sql --emit-dsl er/model.dsl --title "XX 系统 E-R 模型"

# 出图：N 张分 E-R 图 + 总 E-R 图
node scripts/ds.mjs er --file er/model.dsl --outdir figures/er
```

报告把问题分成四类：

| 类别 | 含义 | 处理 |
|---|---|---|
| T1 已声明 | 以实际外键和唯一性约束确定联系 | 复核可选性和基数 |
| T2 字段待核实 | 仅凭字段名找到可能的关联 | 保留属性并核实约束 |
| T3 业务待核实 | 审核人、发布者或回复人的身份依据不足 | 根据源码或业务资料确认后再补概念联系 |
| T4 建模范围 | config、dictionary、token 等 | 结合业务明确是否纳入 |

确认字段、可选性与基数后再出图。参阅[SQL 核对与建模方法](references/sql-to-erd.md)。

---

## 完整总图与跨系统复核

论文总 E-R 图默认保持一个连续视图。若宿主模板给出固定实体分组、节点数或图数，先核对是否来自当前用户的明确要求。保留用户指定范围与实际业务事实。无法满足时报告缺口，不通过删边、拆图或改写 SVG 基数位置消除问题。

```bash
node scripts/ds.mjs er --file model.dsl --single-overview --outdir figures/overview
```

`--single-overview` 只用于 `er`。通过服务的单图结构检查后，只导出一份无属性总图。遇到分区、重复引用、孤立项、联系误用物理术语等问题时停止写入，旧服务缺少复核信息时也会提示。未指定时仍保留常规分图、总图与含属性页。单图结构通过后，仍需按 DDL、原始资料和实际成图核对每个实体及联系。[验收说明](references/sql-to-erd.md)

## 用例图按角色拆图（默认）

以每位参与者能完成的业务目标为主，采用无箭头的斜直线关联。只有资料明确要求包含或扩展关系时才使用 `include`、`extend`。模块功能由功能结构图分别说明。

v1.5.1 起默认不画系统边界，`title: 名称` 单独出现时只记录图名。需要边框时可在 DSL 单独写一行 `boundary: on`，也可在本次命令加 `--usecase-boundary on`。启用边界后，有真实标题才在框内显示。未填写 `title:` 时只加边框，不会补“系统”。

```bash
# 默认按 DSL 出图，未指定边界时无框
node scripts/ds.mjs ucv --file uc.dsl --outdir figures/usecase
```

```bash
# 仅在本次出图中开启边框，各角色与总览一起生效
node scripts/ds.mjs ucv --file uc.dsl --outdir figures/framed --with-overview --usecase-boundary on

# 只在本次检查中覆盖 DSL，关闭边框
node scripts/ds.mjs check --kind usecase --file uc.dsl --usecase-boundary off
```

`check`、`render`、`batch`、`ucv` 的选项均为 `--usecase-boundary on|off`。省略选项时由 DSL 的 `boundary: on` 或 `boundary: off` 决定。API 的 `page.usecaseBoundary` 为布尔值，优先于 DSL。批量清单中的单项页面设置优先于命令行默认值。下例通过 API 开启无标题外框。

```bash
curl -X POST "$DIAGRAM_STUDIO_BASE/api/v1/usecase/views" \
  -H "Content-Type: application/json" \
  -d '{"source":"actor 借用人 as B\nusecase 提交申请 as Apply\nB -> Apply","format":"svg","page":{"usecaseBoundary":true}}'
```

拆分在服务端按模型完成，DSL 不用改：

| 输出 | 含义 |
|---|---|
| `views[]` | 每个参与者一张图（**张数 = 有「角色 → 用例」关联的参与者数**），只含他直接关联的用例 + 有明确依据的包含或扩展用例 |
| `overview` | 全角色画在一张图上的对照图 |
| `shared[]` | 被多个角色共用、会在多张图里重复出现的用例 |
| `orphans[]` | 既无角色使用、也未被 include/extend 引用的用例 —— 通常是漏了关联 |

`usecases[]` 里每条带 `role`：`primary`（直接使用）或 `linked`（由 include/extend 带入）。

**会出几张？** 角色图 = 参与者数（只声明 `actor`、没写关联用例的角色不出图），`--with-overview` 再 +1：

| 场景 | 文件数 |
| --- | --- |
| 3 个角色 | 3 张 |
| 3 个角色 + `--with-overview` | 4 张 |
| 5 个角色 + `--with-overview` | 6 张 |

命令行第一行会直接打印 `共 N 张（角色图 M 张 + 总览 1 张）`，与落盘文件数一一对应。
`render --kind usecase` 仍输出合并图，角色不超过两个时够用。

---

## 25 种图型

| kind | 名称 | 规范依据 |
|---|---|---|
| `flowchart` | 程序流程图 | GB/T 1526-1989 / ISO 5807 |
| `usecase` | 用例图 | UML 2.5.1 |
| `functional` | 功能结构图 | 学位论文制图惯例 |
| `sequence` | 时序图 | UML 2.5.1 |
| `class` | 类图 | UML 2.5.1 |
| `dfd` | 数据流图 | 结构化分析方法 |
| `architecture` | 系统架构图 | 分层视图惯例 |
| `component` | 构件图 | UML 2.5.1 |
| `chen-er` | 概念 E-R 图 | Chen (1976) |
| `erd` | 数据库 ERD | Crow's Foot |
| `swimlane` | 泳道图 | 跨职能流程图惯例 |
| `activity` | 活动图 | UML 2.5.1 |
| `deployment` | 部署图 | UML 2.5.1 |
| `state` | 对象状态图 | UML 状态机 |
| `network` | 网络拓扑图 | 物理链路与逻辑流 |
| `bpmn` | 跨参与方协作图 | BPMN 2.0.2 常用子集 |
| `algorithm` | 算法原理图 | 计算步骤和融合操作 |
| `roadmap` | 技术路线图 | 阶段、研究内容和方法 |
| `experiment` | 实验设计图 | 样本、分组条件与指标 |
| `screening` | 文献筛选图 | 筛选轮次与数量守恒 |
| `km` | Kaplan–Meier 曲线 | 生存概率、右删失与在险数 |
| `forest` | 森林图 | 效应量、权重与置信区间 |
| `agreement` | Bland–Altman 一致性图 | 配对均值、差值与一致性界限 |
| `roc` | 经验 ROC 曲线 | 真阳性率、假阳性率与 AUC |
| `correlation` | 相关矩阵 | Pearson 系数或 Spearman 秩相关 |

语法与选型见[图型语法手册](references/dsl-syntax.md)，数据要求和方法依据详见[研究数据图手册](references/research-data.md)。

## 直接调 API

不使用 CLI 也可以直接 POST：

```bash
curl -X POST "$DIAGRAM_STUDIO_BASE/api/v1/render/svg" \
  -H "Authorization: Bearer $DIAGRAM_STUDIO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "kind": "flowchart",
    "source": "start S: 开始\ninput I: 输入读者证号\nend E: 结束\nS -> I -> E",
    "page": { "theme": "mono" }
  }'
```

端点、参数、计费与错误码见 [`references/api-reference.md`](references/api-reference.md)。

---

## 相关链接

- [绘图工作室](https://47-251-74-254.sslip.io/studio) · [API 文档](https://47-251-74-254.sslip.io/api-docs) · [论文示例](https://47-251-74-254.sslip.io/examples)
- 服务自检：`node scripts/ds.mjs doctor`

---

## License

[MIT](LICENSE)
