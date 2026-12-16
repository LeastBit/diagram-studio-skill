# DSL 伪代码语法手册

v1.5.2 的目标目录包含 25 种图型。先使用 `node scripts/ds.mjs kinds` 确认当前服务的图型，再用 `syntax <kind>` 或 `prompt <kind>` 查看实时输入规则。以下是常用语法举例。先声明后引用。

---

## 0. 总则（所有图型通用）

| 规则 | 说明 |
| --- | --- |
| 注释 | `#` 开头整行忽略（不支持行尾注释） |
| 空行 | 忽略，可用来分组 |
| 冒号 | 半角 `:` 与全角 `：` 等价 |
| 标题 | `title: 文本`（**`functional` 例外，见该节**）；标题作为名称或工程元数据，论文图注另排 |
| 标识符 | 正则 `^[A-Za-z_][\w-]*$`：字母或下划线开头，可含字母、数字、下划线、短横线；**不能重复**，不能是纯数字，不能用中文 |
| 显示文字 | 中文/空格/标点都直接写，**不要加引号** |
| 大小写 | 关键字不区分大小写（`Process` = `process`），标识符区分大小写 |
| 行号报错 | 语法错误返回 400，`message` 形如 `第 7 行：无法识别…`，按行号改 |
| 长度 | 单次 DSL ≤ 100,000 字符（API 侧请求体上限 2MB） |

三条最容易踩的通用坑：

1. **先声明后引用**。`A -> B` 里的 A、B 必须已在上方用 `start/process/class/table/...` 声明过。
2. 保留 `18:30 前` 等含冒号的真实条件，检查输出是否完整。旧版若截断，先升级服务或等价地写为“18 时 30 分前”。
3. 别名使用英文标识符，中文写在显示名位置。例如 `usecase 审核申请 as Review`。

---

## 1. flowchart · 程序流程图

标准：GB/T 1526-1989 / ISO 5807:1985。用于算法、业务流程、控制流。

```
title: <图题>                                  # 可省
( start | end | input | io | process | decision ) <别名> : <显示文字>
<别名> ( -> <别名> )+ [ : <标签> ]
```

- `input` 与 `io` 都是「输入/输出」平行四边形。
- 支持链式：`S -> I -> P -> D`，一次连多条边。
- **链式末尾的标签只落在最后一条边上**；每条边都要标签就拆成多行。
- 判断节点不会自动出两个分支，`是/否` 靠两个 `->` 行表达。

最小可用：

```
start S: 开始
process P: 处理数据
end E: 结束
S -> P -> E
```

完整示例（判断 + 回流）：

```
title: 用户登录流程
start S: 开始
input I: 输入账号和密码
process P: 校验登录信息
decision D: 认证通过？
process A: 写入登录日志
end E: 结束
S -> I -> P -> D
D -> A: 是
D -> E: 否
A -> E
```

---

## 2. usecase · 按角色画业务目标

优先使用角色和目标之间的实线关联。默认隐藏系统边界框与框内标题。目标用椭圆，关联从角色手部以斜直线连向椭圆边沿。用 `->` 声明 UML 关联，图面无箭头。

```text
title: 实验设备共享平台
actor 借用人 as Borrower
actor 实验员 as Technician
usecase 提交预约申请 as Apply
usecase 查询办理进度 as Track
usecase 审核预约申请 as Review
usecase 确认设备交接 as Handoff
Borrower -> Apply
Borrower -> Track
Technician -> Review
Technician -> Handoff
```

上例有两位有效参与者，默认保存两张无框角色图。`title:` 把“实验设备共享平台”记为图名，不会单独触发画框或在图内显示文字。共享用例先声明一次，可分别与不同角色关联。未建立任何关联的参与者会被提示，须核对权限依据。角色数量按实际关联计算。

```bash
node scripts/ds.mjs ucv --file roles.dsl --outdir figures/usecase
node scripts/ds.mjs ucv --file roles.dsl --with-overview
```

### 可选系统边界

只有明确要求外框时才开启边界。将 `boundary: on` 或 `boundary: off` 单独写一行，与角色和用例声明分开。开启时，参与者留在边界外，用例椭圆位于框内。以下示例只加边框，不提供标题。禁止用“系统”或角色名称补位。

```text
boundary: on
actor 借用人 as Borrower
usecase 提交预约申请 as Apply
Borrower -> Apply
```

| DSL 设置 | 未传页面覆盖参数时的图面 |
| --- | --- |
| 未写 `boundary:`，无论是否有 `title:` | 不显示边框和框内标题 |
| `boundary: off` | 不显示边框和框内标题 |
| `boundary: on` 且没有 `title:` | 仅显示边框，无标题 |
| `boundary: on` 且有 `title: 实验设备共享平台` | 显示边框，框内显示“实验设备共享平台” |

若要在本次出图中覆盖 DSL，可传 `--usecase-boundary on` 或 `--usecase-boundary off`。对应的 `page.usecaseBoundary` 优先于 DSL。角色图和 `--with-overview` 总览遵循同一设置，保存的图稿需先更新设置再按 ID 重新导出。

### 关联与依赖

仅当用户要求或已有材料明示时才增加包含或扩展，默认样稿省略两者。必须执行的包含行为使用 `基础用例 ..> 被包含用例: include`。按条件插入的扩展使用 `可选用例 ..> 基础用例: extend`。保留显式关系，勿将未知关系标签猜为包含关系。复核 `views[]` 中 `primary` 与 `linked` 的归属，确认 `orphans` 没有遗漏的业务目标。只在需要总览时加 `--with-overview`。详见[接口说明](api-reference.md)。

## 3. functional · 按模块展开具体职责

首行直接写系统名。每层增加两个半角空格，不能跳过中间层，不写箭头。父子关系只表示职责分解。避免把用例图按角色列出的目标改写成同一组图框。

```text
实验设备共享平台
  预约受理
    规则配置
    资格核验
    冲突检测
    时段占用
  审核与调度
    审核队列
    驳回原因维护
    调度分配
    通知重试
  借还验收
    凭证校验
    交接登记
    附件清点
    状态恢复
```

同题用例图说明实验员能“审核预约申请”，这张图进一步细分相关模块的队列、调度和通知职责。中间层名称按模块命名，叶项要有业务依据。用 `--functional-layout auto` 按树形自然宽度与 A4 内宽选择排列。`tree` 保留竖条叶项，`compact` 将模块和职责横排分组。`--orientation portrait` 指定纵向，`--orientation landscape` 指定横向。`--font-size 16` 表示字号为 16 像素。可用 `--margin 20` 指定左右页边距各 20 毫米。布局参数通过命令行或 `page` 传入。

## 4. sequence · UML 时序图

标准：OMG UML 2.5.1 §17。

```
title: <图题>
( participant | actor | database ) <显示名> as <别名>
<别名> ( -> | ->> | --> | ->> ) <别名> : <消息文本>
activate <别名>
deactivate <别名>
( alt | opt | loop | par | critical | ref ) [ <片段标签> ]
  ...
  else [ <分支标签> ]            # 只能出现在 alt 内
end
note ( left | right ) of <别名> : <文本>
```

四种箭头的语义：

| 写法 | 含义 |
| --- | --- |
| `A -> B: msg` | 同步消息（实线实心箭头） |
| `A ->> B: msg` | 异步消息（实线开放箭头） |
| `A --> B: msg` | 返回消息（虚线） |
| `A -->> B: msg` | 异步返回（虚线开放箭头） |

- **消息行必须有 `: 文本`**，不写文本会报「无法识别时序图语句」。
- `alt/opt/loop/par/critical/ref` 必须成对 `end`；`else` 只能出现在 `alt` 内。
- `activate` / `deactivate` 成对出现才画得出激活条；未 `deactivate` 的会在图末尾自动闭合。
- 生命线顺序 = 声明顺序，横向排布。

```
title: 借阅图书时序图
actor 读者 as U
participant 借阅页面 as UI
participant 借阅服务 as S
database 图书数据库 as DB
U -> UI: 提交借阅请求
activate UI
UI -> S: borrow(bookId)
activate S
S -> DB: 查询图书库存
activate DB
DB --> S: 库存记录
deactivate DB
alt 库存充足
  S -> DB: 写入借阅记录
  S --> UI: 借阅成功
else 库存不足
  S --> UI: 返回缺货原因
end
deactivate S
UI --> U: 显示借阅结果
deactivate UI
note right of S: 借阅记录与库存更新应在同一事务中
```

---

## 5. class · UML 类图

标准：OMG UML 2.5.1 §11。

```
( class | interface | abstract class | abstract | enum ) <类名> [ as <别名> ] {
  <成员>
}
<类A> " <源基数> " -- " <目标基数> " <类B> [ : <标签> ]      # 关联（带多重性）
<类A> ( ..> | --|> | <|.. | o-- | *-- | -- ) <类B> [ : <标签> ]
```

成员解析规则（无 `+/-/#` 也能画，它们只是文本前缀）：

| 行内容 | 归类 |
| --- | --- |
| 含 `(` | 操作方法（下半栏） |
| 不含 `(` | 属性（中栏） |
| `enum` 体内的所有行 | 全部进属性栏（枚举值） |

关系运算符：

| 运算符 | 语义 | 方向写法 |
| --- | --- | --- |
| `--` | 关联（无基数） | `A -- B` |
| `..>` | 依赖 | `A ..> B`（A 依赖 B，箭头指向 B） |
| `--\|>` | 泛化/继承 | `子类 --\|> 父类` |
| `<\|..` | 实现 | `接口 <\|.. 实现类`（**左操作数是接口**，空心三角指在接口上） |
| `o--` | 聚合（空心菱形） | `整体 o-- 部分`（菱形在整体侧） |
| `*--` | 组合（实心菱形） | `整体 *-- 部分`（菱形在整体侧） |

> `<|..` 的方向容易记反：它的空心三角落在**右边的操作数**上，所以接口要写在左边 —— `Api <|.. ApiImpl` 渲染成 `ApiImpl ──▷ Api`。

- 类体必须用 `}` 收尾，缺了就报「缺少结束花括号」。
- 一行只写一条关系，基数必须**两侧都写**（`A "1" -- "0..*" B`）。
- **类名同时是标识符，必须是英文**：`class 学生` 会报「标识符 学生 不合法」。中文只能写在类体的成员行里，或改用 `class Student` + 成员 `+ 学号: String`。

```
class User {
  + id: UUID
  + name: String
  + login(): Boolean
}
class Order {
  + id: UUID
  + status: OrderStatus
  + submit(): void
}
interface OrderService {
  + place(order: Order): Receipt
}
User "1" -- "0..*" Order: 拥有
Order ..> OrderService: 使用
```

---

## 6. dfd · 数据流图

标准：Yourdon/DeMarco 与 Gane/Sarson。画数据变换，不画控制流。

```
title: <图题>
level: <层号数字>
entity <外部实体名> as <别名>
process <编号> <加工名> as <别名>
store <编号> <数据存储名> as <别名>
<别名> -> <别名> : <数据流名>
```

- **`process` 与 `store` 必须写编号**：`process 1.0 验证订单 as P1`。少了编号（只写名字）会解析失败。
- 编号习惯：加工 `1.0 / 2.0`，存储 `D1 / D2`。
- 数据流必须有名称，否则报错（DFD 规范要求每条流有名字）。

```
title: 订单处理数据流图
level: 1
entity 客户 as C
process 1.0 验证订单 as P1
process 2.0 生成确认单 as P2
store D1 订单 as D1
entity 支付系统 as Pay
C -> P1: 订单明细
P1 -> D1: 有效订单
P1 -> P2: 有效订单
P2 -> Pay: 支付请求
P2 -> C: 订单确认单
```

---

## 7. architecture · 系统架构图

标准：分层架构 / C4 风格规则包。

```
title: <图题>
layer <层名> as <别名>
( service | database | client | external ) <组件名> as <别名> [ in <层别名> ]
<别名> -> <别名> : <协议或说明>            # 可选，一般不写
```

- **分层图只表达层次**：组件用 `in` 归属到层，渲染结果是「层容器竖向排列、层间留白」，**不要在组件之间画调用线**（画了也不会按架构风格呈现）。
- `in` 必须引用已声明的 `layer`。
- 层的顺序 = 声明顺序（自上而下）。论文习惯：表现层 → 应用服务层 → 数据访问层 → 基础设施层。

```
title: 在线图书系统架构
layer 表现层 as L1
service 借阅页面 as UI in L1
service 管理后台 as Admin in L1
layer 应用服务层 as L2
service 借阅服务 as Borrow in L2
service 用户服务 as User in L2
layer 数据访问层 as L3
database 图书数据库 as DB in L3
```

---

## 8. component · UML 构件图

标准：OMG UML 2.5.1 §12。接口画在构件边界上。

```
title: <图题>
component <构件名> as <别名>
<构件别名> provides <接口名> as <接口别名>      # 提供接口（棒棒糖）
<构件别名> requires <接口名> as <接口别名>      # 需求接口（插座）
( provided | required ) <接口名> as <别名>      # 旧式独立接口，一般不用
<别名> ..> <别名> [ : <标签> ]                  # 依赖
<别名> <|.. <别名> [ : <标签> ]                 # 实现
```

- `provides/requires` 的第一个标识符必须是**已声明的构件**，接口会自动附着在它的边界上。
- 依赖方向：`A ..> B` 表示 A 依赖 B（A 调 B）。
- 实现关系同样把**接口写在左边**：`渲染接口 <|.. 导出服务`。

```
component 图编辑器 as Editor
component 布局引擎 as Layout
component 导出服务 as Export
Editor provides SVG导出接口 as Svg
Editor requires 模型访问接口 as Model
Export provides 渲染接口 as Render
Export requires 模型访问接口 as Store
Editor ..> Layout: 调用
Editor ..> Export: 调用
```

---

## 9. chen-er · 概念 E-R 图（Chen 记法）

这里使用单图参与语法，无属性总图最多 64 个实体。SQL 和分图块语法另用 `ds.mjs er`，见 [SQL 与 E-R 建模](sql-to-erd.md)。**含属性 = 分 E-R 图；不含属性 = 总 E-R 图**（由是否出现属性自动判定）。

```
title: <图题>
( entity | weak | relationship | identifying ) <名称> as <别名>
( attribute | key | derived | multivalued ) <名称> as <别名> of <宿主别名>
<实体>(<基数>) -- <联系> -- (<基数>) <实体>
```

| 关键字 | 图形 |
| --- | --- |
| `entity` | 矩形（实体） |
| `weak` | 双线矩形（弱实体） |
| `relationship` | 菱形（联系） |
| `identifying` | 双线菱形（标识性联系） |
| `attribute` | 椭圆（属性） |
| `key` | 带下划线的椭圆（码属性） |
| `derived` | 虚线椭圆（派生属性） |
| `multivalued` | 双线椭圆（多值属性） |

- 每个 `attribute/key/derived/multivalued` **必须带 `of <宿主>`**，否则属性会成为孤立节点。
- 参与关系一行写两侧基数：`Student(1) -- Enroll -- (n) Course`。
- 联系自身也可以挂属性：`attribute 成绩 as Score of Enroll`。
- 属性多时图会很大；论文里常见的做法是「分 E-R 图带属性 + 总 E-R 图不带属性」。

```
title: 学生选课局部 E-R 图
entity 学生 as Student
entity 课程 as Course
relationship 选修 as Enroll
attribute 学号 as Sno of Student
attribute 姓名 as Sname of Student
attribute 课程号 as Cno of Course
attribute 成绩 as Score of Enroll
Student(1) -- Enroll -- (n) Course
```

---

## 10. erd · 数据库 ERD（Crow's Foot）

标准：Crow's Foot / 关系模式。可直接从建表语句手抄。

```
table <表名> [ as <别名> ] {
  <字段名> <类型> [PK] [FK] [NOT NULL] [UNIQUE]
}
<别名> ||--o{ <别名> [ : <标签> ]     # 一对多
<别名> ||--|| <别名> [ : <标签> ]     # 一对一
<别名> }o--o{ <别名> [ : <标签> ]     # 多对多
```

- 字段三个 token 起：名称、类型、可选约束；类型可带长度 `VARCHAR(80)`。
- `PK` 自动加下划线，`FK` 自动标记；`NOT NULL` 决定可空性。
- 表名与别名都可用于关系行（别名优先）。

```
table users {
  id BIGINT PK
  name VARCHAR(80) NOT NULL
  email VARCHAR(120) UNIQUE
}
table orders {
  id BIGINT PK
  user_id BIGINT FK NOT NULL
  status VARCHAR(20)
}
users ||--o{ orders: 拥有
```

---

## 11. swimlane · 泳道图

标准：UML Activity Partition / BPMN 分区规则。按角色横向分道。

```
lane <泳道名> as <别名>
( start | end | action | decision ) <显示文字> as <别名> in <泳道别名>
( fork | join | merge ) <别名> in <泳道别名>
<别名> -> <别名> [ : <标签> ]
```

- 每个流程节点**必须 `in` 一条泳道**，否则不会落在任何道里。
- 泳道按声明顺序从左到右排列，步骤在泳道内从上向下展开。
- 跨道连线自动走折线，表达职责交接。

```
lane 用户 as U
lane 系统 as S
lane 管理员 as A
start 开始 as Start in U
action 提交申请 as Apply in U
action 审核申请 as Review in A
decision 审核通过？ as D in A
action 发送审核结果 as Notify in S
end 结束 as End in U
Start -> Apply
Apply -> Review
Review -> D
D -> Notify: 是
D -> Apply: 否
Notify -> End
```

---

## 12. activity · UML 活动图

标准：OMG UML 2.5.1 §15。

```
title: <图题>
initial <别名>                      # 实心圆起点
final <别名>                        # 同心圆终点
fork <别名>                         # 分叉（粗横线）
join <别名>                         # 汇合（粗横线）
action <显示文字> as <别名>
decision <显示文字> as <别名>
<别名> -> <别名> [ : [<守卫条件>] ]
```

- `initial/final/fork/join` **只写一个别名**，不写显示文字。
- 守卫条件写成方括号：`D -> F: [有库存]`。
- **没有 `merge` 关键字**（面板上有图形，DSL 不支持）：合并直接连回 `decision` 或下一个 `action` 即可。
- `fork` 出去的每条分支都要有对应 `join` 汇入，否则图会显得悬空。

```
initial I
action 接收订单 as Receive
decision 库存充足？ as D
fork F
action 预扣库存 as Reserve
action 请求支付 as Pay
join J
action 标记缺货 as Reject
final End
I -> Receive
Receive -> D
D -> F: [有库存]
D -> Reject: [无库存]
F -> Reserve
F -> Pay
Reserve -> J
Pay -> J
J -> End
Reject -> End
```

---

## 13. deployment · UML 部署图

标准：OMG UML 2.5.1 §19。节点内可嵌套执行环境与制品。

```
title: <图题>
( device | node | execution | artifact | database ) <名称> as <别名> [ in <上层别名> ]
<别名> ( <--> | -- | ..> ) <别名> [ : <标签> ]
```

- `in` 表达「部署在……之内」，可多层嵌套（database in node，artifact in execution）。
- `<-->` 通信路径（带标签写协议，如 `HTTPS`）；`--` 无向连接；`..>` 部署依赖（制品→节点）。

```
device 客户端设备 as Client
node 应用服务器 as Server
execution Node.js运行环境 as Runtime in Server
artifact web-app as App in Server
node 数据库服务器 as DBServer
database PostgreSQL as DB in DBServer
Client <--> Server: HTTPS
Server <--> DBServer: TCP 5432
Runtime ..> App: 部署
```

---

## 新增图型

先查 `node scripts/ds.mjs kinds`。以下约定仅适用于已列出对应标识的服务，使用前以 `syntax <kind>` 当前示例为准。

### state · 对象生命周期

```text
initial I
state 待审核 as Pending
state 已确认 as Confirmed
state 已驳回 as Rejected
final F
I -> Pending
Pending -> Confirmed: 审核通过
Pending -> Rejected: 审核驳回
Confirmed -> F
Rejected -> F
```

初始转移无触发条件，终态无出口。转移可写 `事件 [守卫] / 动作`。本例只描述审核阶段，确认或驳回均结束本阶段。

### bpmn · 跨参与方业务流程

声明 `pool 设备中心 as Lab` 后，每个开始、任务、网关和结束都属一个池，如 `task 审核申请 as Review in Lab`。池内写 `A -> B`，跨池写 `Apply ~> Review: 预约申请`。把跨池消息误写为普通顺序流会混淆职责。排他网关写不同条件，并行分支配合同步。使用 `node scripts/ds.mjs prompt bpmn` 读取完整案例。

### network · 网络拓扑

读取 `node scripts/ds.mjs syntax network`，根据真实设备清单、区域和链路写入。物理链路用 `A -- B`，逻辑流向用 `A -> B: 用途`。核对核心交换机、数据库和备份存储的上下游关系并检查主轴。未声明的连接、协议、地址或端口列为待核实项。服务尚未列出该标识时先说明可用范围。

### algorithm · 算法原理图

用来说明数据如何经过运算得到输出。按真实计算顺序填写。写了 `parallel` 就要在下一行写明 `fuse` 以及具体融合方式。每次并行包含 2–8 个分支。每个分支是一项处理，竖线两侧内容均需非空。串行算法只使用 `input`、`step`、`output` 即可。互斥分支、异常回退和用户审批使用 `flowchart`。

```text
title: 文档检索原理
input 检索词与候选文档
step 文本规范化
parallel 关键词匹配 | 向量相似度计算
fuse 按权重合并两路得分
output 按得分排序的文档列表
```

反例是写完 `parallel 词项匹配 | 向量检索` 后直接写 `output 推荐结果`。此时先查明实际融合操作。若两种算法只是实验的两组对照，使用实验设计图表达。

### roadmap · 技术路线图

至少写两个阶段，每行恰好三个部分。第一栏是阶段，第二栏写该阶段研究内容，第三栏是所用方法。按研究计划的先后顺序声明，不混入系统处理步骤或虚构成果。

```text
title: 文档检索研究路线
stage 问题界定 | 确定检索场景与评价问题 | 文献分析
stage 方法构建 | 设计多路召回与排序方案 | 算法建模
stage 实验评估 | 比较不同召回策略 | 对照实验
```

### experiment · 实验设计图

`sample` 写各组共同输入。声明 2–8 个组，组名唯一。每个 `group` 独占一行，组名与处理条件以 `|` 分隔。最后的 `measure` 写所有组共同评价的指标。若用户未给样本量、比例、指标数值或实验结论，勿自行补写。

```text
title: 文档检索方法对照
sample 同一测试集与相关性标注
group 基线组 | 仅使用关键词匹配
group 试验组 | 关键词与向量联合检索
measure 前十项精确率与召回率
```

### screening · 文献筛选图

至少一轮筛选。数量用 0 或最多 9 位的正整数，紧随关键字，数字后留空格再写说明。每次筛选同时列进入数量与排除数量，最后一行 `include` 表示最终纳入。这里的 `include` 是文献筛选语句，与用例图关系无关。下例数字仅用于说明语法。

```text
title: 检索研究文献筛选示例
screen 260 数据库检索记录 | 40 剔除重复记录
screen 220 题名与摘要筛选 | 126 排除主题无关记录
screen 94 全文资格评估 | 66 排除不符合纳入标准的全文
include 28 最终纳入文献
```

逐步核算 260 − 40 = 220、220 − 126 = 94、94 − 66 = 28。若来源写明“最终纳入 29 篇”，需要核对原始台账、检索范围或筛选轮次。禁止将排除量擅自改为 65 来通过校验。文献、报告和记录的计数单位须一致。

这四类图都允许在开头写一行 `title: 名称`，标题最多 150 个字符。每栏最多 120 个字符，最多 80 行有效步骤。单图使用 `node scripts/ds.mjs render --kind <kind> --file input.dsl --out figure.svg`，预检用相同图型与输入。已经在线编辑并保存的图稿用原 ID 重新导出。

## 研究数据图

先查当前服务 `kinds` 列表，读取对应的 `syntax` 和 `rules`。所有数值均应来自已确认的研究资料。缺少数据时列明字段、单位和列顺序，不能把给出的单一结论反推成样本。新图型的完整示例、取数条件与原始参考资料见[研究数据图手册](research-data.md)。

| kind | 每组输入 | 需要核对 |
| --- | --- | --- |
| `km` | `group 组名` 后逐行写 `obs 时间 状态 [数量]` | 状态 1 为事件、0 为右删失。数量是相同终点记录的计数 |
| `forest` | `effect RR` 等，逐行写 `study 名称 \| 估计 \| 下界 \| 上界 \| 权重` | 有合并结果时才写 `pooled`，核对方向和置信水平 |
| `agreement` | `methods 方法甲 \| 方法乙`、`unit 单位`、每行 `pair 读数甲 \| 读数乙` | 至少两对独立测量，差值是甲减乙 |
| `roc` | `models 模型名` 后逐行写 `case 类别 \| 分数`，多模型追加分数列 | 正负类均需出现，确认分数方向 |
| `correlation` | `variables` 和 `metric` 后，选择 `row` 完整矩阵或 `sample` 配对观测 | 不混用两种输入，矩阵行列必须同序 |

浏览器本地制图、下载可在本机完成。远程预检也会提交输入，涉及身份或研究敏感信息时勿发送。只有获准使用的数据可以提交给 API。

## 14. 自然语言 → 图型选择

| 用户说法 | 选这个 kind |
| --- | --- |
| 「画个流程图 / 业务办理步骤 / 算法流程」 | `flowchart` |
| 「系统有哪些功能 / 功能模块划分 / 功能分解」 | `functional` |
| 「谁能做什么 / 参与者与用例 / 用例规约」 | `usecase` |
| 「接口调用顺序 / 消息交互 / 时序」 | `sequence` |
| 「类有哪些属性方法 / 类之间的关系」 | `class` |
| 「数据怎么流动 / 数据加工过程」 | `dfd` |
| 「系统分几层 / 技术架构 / 部署形态（软件分层）」 | `architecture` |
| 「构件、接口、依赖」 | `component` |
| 「概念模型 / 实体联系 / 分 E-R 图」 | `chen-er` |
| 「数据库表结构 / 主外键 / 建表」 | `erd`（或 `POST /api/v1/er/views` 直接从 SQL 出全套 E-R 图） |
| 「跨部门流程 / 谁在哪个环节做什么」 | `swimlane` |
| 「并行分支 / 活动图」 | `activity` |
| 「单据生命周期」 | `state` |
| 「参与方之间的消息与任务」 | `bpmn` |
| 「网络分区与链路」 | `network` |
| 「输入如何经过计算得到结果」 | `algorithm` |
| 「按何种研究阶段、内容和方法展开」 | `roadmap` |
| 「同一批样本如何分组比较」 | `experiment` |
| 「文献如何逐轮筛选和纳入」 | `screening` |
| 「首次故障、事件时间与删失」 | `km` |
| 「各项研究的效应量与区间」 | `forest` |
| 「两种测量方法的偏倚及一致性」 | `agreement` |
| 「二分类模型的敏感度、误报与阈值变化」 | `roc` |
| 「一组变量之间的相关系数」 | `correlation` |
| 「服务器、容器、制品部署在哪台机器」 | `deployment` |

服务版本可能还支持 `state`（生命周期）、`network`（网络拓扑）、`bpmn`（业务流程与协作）。先读 `kinds` 的实时清单，再用 `syntax <kind>` 查询具体写法。

一批可提交 1–10 张。CLI 会逐项预检，单独计算预检请求数。

---

## 15. 常见报错对照

| 报错 | 原因 | 修法 |
| --- | --- | --- |
| `标识符 X 不合法` | 用了中文或数字开头 | 换成 `X` 之类的英文别名，中文放显示位置 |
| `标识符 X 重复` | 同一别名声明两次 | 改别名或删重复声明 |
| `引用了未声明的标识符 X` | 连线写在了声明之前 / 漏声明 | 把声明行提前，或补 `actor/process/...` |
| `第 N 行：无法识别…语句` | 该图型不支持这种写法 | 对照本文件对应章节的语句表 |
| `缩进必须使用两个空格` | functional 用了 4 空格或 tab | 统一 2 空格 |
| `类 X 缺少结束花括号` | 类体没写 `}` | 补 `}` |
| `else 必须位于 alt 组合片段内` | `else` 前面没有 `alt` | 加 `alt` 或删 `else` |
| `end 没有对应的组合片段` | `end` 多了 | 删掉或补 `alt/opt/...` |
| `组合片段缺少 end` | 片段没闭合 | 补 `end` |
| `字段格式应为 名称 类型 PK/FK` | erd 字段少写类型 | `id BIGINT PK` |

---

## 16. 校验码速查（`X-Diagram-Errors` 与 `check` 的 `issues`）

图能画出来 ≠ 画法合规。渲染成功但 `X-Diagram-Errors > 0` 时，到这一节对号入座改 DSL。

| 代码 | 级别 | 含义 | 怎么改 |
| --- | --- | --- | --- |
| `DECISION_BRANCHES` | error | 判断节点只有 1 条出口 | 核实业务条件和实际去向。没有另一种结果时改用处理框 |
| `MIXED_DECISION` | warning | 同一判断混用了是、否和独立条件 | 拆开独立问题；同一分类问题保留全部互斥出口 |
| `DECISION_YES` / `DECISION_NO` | warning | 判断框缺「是/否」标注 | 两条出线分别写 `: 是`、`: 否` |
| `MISSING_GUARD` | warning | 判断出口没有条件文字 | 同上，给出条件 |
| `FLOW_NO_END` | warning | 流程图没有结束框 | 加 `end E: 结束` 并连上 |
| `FORK_BRANCHES` | error | 分叉没有「一个入口多个出口」 | 检查 `fork` 前后连线 |
| `JOIN_INPUTS` | error | 汇合没有多个入口 | 用 `join` 前接多条分支 |
| `UNNAMED_DATAFLOW` | error | DFD 数据流没名字 | `A -> B: 数据名` |
| `DFD_BYPASS` | error | 外部实体与数据存储直连 | 中间加一个 `process` |
| `MESSAGE_LIFELINE` | error | 消息连到了非生命线 | 先 `participant X as X` 再连 |
| `MESSAGE_NAME` | warning | 消息没有名称 | 补 `: 文本` |
| `INVALID_USECASE_RELATION` | error | include/extend 连的不是两个用例 | 按原意核对两端和方向 |
| `ACTOR_TO_ACTOR` | error | 参与者之间用了关联线 | 改用泛化或在中间加用例 |
| `REALIZATION_TARGET` | warning | 实现关系箭头没指向接口 | 把接口写到左边：`Api <|.. Impl` |
| `ER_PARTITIONED` / `ER_REFERENCE` | 需复核 | 分区或重复实体引用 | 核对总图页数、分区及参与端，禁止拼图冒充连续总图 |
| `ER_ISOLATED_ENTITY` | 需复核 | 实体没有参与边 | 回查关联实体、真实外键和查询证据，禁止猜边 |
| `PHYSICAL_TERM_IN_CONCEPT` | 需复核 | 概念图混入物理术语 | 将主键、编号等字段名改为有依据的业务动作，原字段保留在分图或 ERD |
| `LARGE_DIAGRAM` | warning | 节点 > 34 或连线 > 40 | 核对尺寸与完整性，论文流程保留连续原图 |
| `EMPTY_LABEL` | warning | 有节点名称为空 | 补显示文字 |
| `FLOW_UNREACHABLE` | error | 步骤从入口不可达 | 核实入口和遗漏的前置路径 |
| `FLOW_DEAD_END` | error | 普通节点缺少去向 | 补真实后续或明确终止 |
| `FLOW_NO_EXIT` | error | 循环没有可达出口 | 核实退出条件与目标 |
| `CYCLIC_INHERITANCE` | error | 继承成环 | 核对继承与实现方向 |

看明细：

```bash
node scripts/ds.mjs check --kind flowchart --file a.dsl
# 节点 4 · 连线 3 · 错误 1 · 建议 4
#   [error] DECISION_BRANCHES 判断节点应至少有两条出口流。（GB/T 1526 / UML Activity）
```
