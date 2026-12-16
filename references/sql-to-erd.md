# SQL 与概念 E-R 图

## 先确定要表达的对象

| 目标 | 输入与入口 |
| --- | --- |
| 物理表结构、主外键、可空性 | 根据原始 DDL 整理表、字段、约束和关系，使用 `render --kind erd` |
| 无属性总图或一张独立概念图 | 使用 `render --kind chen-er`，每条联系写两个参与端及基数 |
| 每个实体一张分图并附总图 | 使用 `er`，提交建表 SQL、分图块语法或实体名清单 |
| 输入尚待核实 | 使用本地 `sql-audit.mjs`，先核对关系依据 |

无属性简图支持最多 64 个实体。实体清单只用于概览，无法证明业务联系。带属性总图可分页，按实际返回的所有页检查，不把第一页当全图。

## 完整总图的核对顺序

1. 用用户确认的范围建立核对表，包括实体别名、关系名、参与双方、基数与原始依据。整库请求要保留每张源表及所有声明关系。复合外键按完整约束计数。不同职责的外键指向同一张表也不能合并。确认业务关联实体还在模型中，尤其不能按外键数过滤有独立属性的记录。
2. 若用户要求完整单图，优先使用 `node scripts/ds.mjs er --file model.dsl --outdir figures/overview --single-overview`。含属性详页和逐实体分图单独处理。若未要求另画专题图，不要先筛主干、把实体平均分成几组再分别调用渲染，或只取第一页当完整总图。
3. `overviewReview` 只覆盖服务实际收到的模型，不能证明宿主程序已发送全部事实。对照原始资料逐项核实 `entities`、`relationships` 及参与边，包括 `sourceCardinality` 或 `targetCardinality`。有些视图的两条参与边均由实体指向菱形，不要假定必须一进一出。
4. 如有孤立项，回查被忽略的关联实体、多外键记录、迁移约束、过滤规则及已核实的联表条件。真实孤立项保持原状并说明。关系名称表达对象间的业务动作，例如“作者提交稿件”里的“提交”。不能把“作者主键”“稿件编号”或 `author_id` 作为关系名称。字段注释只提供线索。
5. 若报告为一页但存在 `chenPanels`、`chenReferences`、多个“关系视图”标题或重复实体，仍须停止交付完整单图。不得擅自删除孤立实体、移动基数标签、挪动 SVG 坐标或拼图。请报告未满足的条件与缺少的证据，再按用户指定的范围处理。

## 从证据建立联系

1. 查建表语句中的列级 `REFERENCES`、表级 `FOREIGN KEY (…) REFERENCES …`、主键和唯一约束。每条复合外键表示一条联系，保留整组字段。若约束在其他迁移文件、`ALTER TABLE` 或 ORM 中定义，补查原始约束后再建模。
2. 父对象对应的子记录数由子表外键的唯一性决定。外键包含完整的唯一键或主键时，父对象最多有一个匹配子对象，概念简图标 `1:1`。否则通常是 `1:n`。联合唯一 `UNIQUE(user_id, day)` 不能让单列 `user_id` 变成唯一。是否允许缺省、父对象是否必须有子对象，需要另外核对。
3. 名称相似的 `user_id`、`approver_id`、`reply_user` 等只列为待核实项。没有外键的字段保留为属性。核对联表查询、业务文档或明确的用户解释后，才将已证实的业务联系补入概念图。物理图只画实际数据库约束。
4. 同一实体对存在申请、审核等不同角色时，保留不同的联系与参与角色。两个外键构成的记录是否是纯中间表，要看是否有独立的生命周期和业务标识。禁止为了让图连通就编造关系、丢弃孤立实体或合并不同职责。
5. 默认 SQL 概念视图可能过滤 `config`、`dictionary`、`token`。逐张核对实体清单及 `conflicts`。若这些表本身承载业务对象，用分图块语法显式描述，物理表结构仍按原始数据保留。

## 本地体检与待核实项

```bash
node scripts/sql-audit.mjs --file schema.sql
node scripts/sql-audit.mjs --file schema.sql --json
node scripts/sql-audit.mjs --file schema.sql --emit-dsl model.dsl
node scripts/ds.mjs er --file model.dsl --outdir figures/er
```

体检脚本在本机运行。JSON 中 `relations` 是显式约束，`review` 是仅按名称匹配的候选，`issues` 包含未解析字段、语义歧义和数据质量提示。退出码 2 表示仍有高优先级问题，先核对。脚本生成的草稿要与 DDL 逐项比对，特别是复合键、跨 schema 同名表、独立索引、注释与多态字段。不要为了适应命名匹配去修改实际数据库。

例如以下三表应产生一条已证实的联系。

```sql
CREATE TABLE users (id INT PRIMARY KEY);
CREATE TABLE profiles (
  id INT PRIMARY KEY,
  user_id INT UNIQUE NOT NULL REFERENCES users(id)
);
CREATE TABLE audit (id INT PRIMARY KEY, user_id INT);
```

`profiles.user_id` 受显式外键与唯一约束限制，单个用户最多对应一份资料。审计表的 `user_id` 仅保留为属性，等待确认。无法核实的字段在交付说明中标明来源和缺口。

## 区分两种输入语法

### 单图参与语法

下例供 `check --kind chen-er` 和 `render --kind chen-er` 使用。总图只写实体与联系。局部图若有属性，写 `key 申请人编号 as UserNo of User` 或 `attribute 提交时间 as Created of Request`，确保每个属性都有宿主。联系属性可引用联系别名。

```text
title: 预约管理
entity 申请人 as User
entity 预约单 as Request
relationship 提交 as Submit
User(1) -- Submit -- (n) Request
```

### 分图块语法

下例供 `node scripts/ds.mjs er --file model.dsl` 使用。每个属性单独一行，右大括号也单独一行。关系使用 `between` 和 `cardinality`，左端基数在前。该语法可由 `sql-audit.mjs --emit-dsl` 生成。

```text
title: 预约管理
entity 申请人 as User {
  key 申请人编号
  attribute 姓名
}
entity 预约单 as Request {
  key 预约编号
  attribute 提交时间
}
relationship 提交 as Submit between User, Request cardinality 1:n
```

可选属性关键字包括 `derived`、`multivalued`。弱实体写 `weak entity`，识别联系写 `identifying relationship`。调用 `GET /api/v1/er/views` 查看当前服务接受的完整示例。

## 交付前复核

逐条核对表与实体、外键字段与联系、关系两端及基数。分图中心实体及其属性应能从图上沿线追踪。只有原模型有定义时才给菱形补属性。无属性总图应保留完整联系，优先单张表达。出现重复引用或分页时，先按上面的规则复查。只有用户明确同意多张专题图后，才逐图标明范围并核对并集。
