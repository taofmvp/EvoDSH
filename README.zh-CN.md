# EvoDSH

> **模型不会因此变聪明。只有评测证明有效时，Harness 才算真正变得更好。**

EvoDSH 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的独立下游扩展与进化控制层。它从 Agent 轨迹中发现重复行为，提出受约束的复合工具，并通过可复现评测判断候选是否有资格由人工晋升。

EvoDSH 不训练模型权重，也不是 DeepSeek Harness 源码分叉。

[English](README.md)

## 当前状态

**G4 公开源码 MVP、L1 代码层控制链路与 G5 三 Capsule 确定性评测均已完成；目前仍没有真实模型或生产 Benchmark 结果。**

`0.1.0` 源码里程碑覆盖从授权 DSH 轨迹、候选生成，到 fresh-workspace 配对执行、确定性 grading、公平性报告、人工晋升和精确 parent rollback 的受约束链路。它新增受支持的源码安装、只读单命令演示、证据新鲜度与发布检查、基础治理和 MIT 许可证。Package 仍保持 `private: true`：这不是 npm 发布，也不承诺稳定 Library API。

已提交的 [G3 报告](fixtures/reports/g3-reference-report.json)保留原有“只返回值”的管线证据，[单 Capsule 编码报告](fixtures/reports/l1-coding-reference-report.json)关闭了会修改状态的 L1 代码链路。更强的 [G5 多 Capsule 报告](fixtures/reports/l1-coding-multicapsule-report.json)与[派生摘要](fixtures/reports/l1-coding-multicapsule-summary.txt)覆盖三个内容绑定的 TypeScript fixture，包括 LF/CRLF 输入和一个受限定的 post-candidate holdout。baseline 与 candidate 各 6 次运行全部通过受保护 grading；模型可见调用均值为 3/2，primitive dispatch 均值都为 3。这不是真实模型 Coding Benchmark、统计泛化结果或生产隔离声明。解释前请阅读[限制与非声明](docs/limitations.md)。

G1 已在 Node.js `24.19.0` 上针对已发布的 DeepSeek Harness `0.1.0-rc.6` package family 通过；Runtime 由精确版本和 lockfile integrity 共同固定。本地 `rc.5` 源码 commit `47f943859bef60e4160492346772ded9b24f765a` 仍只作为 API 设计参照，不代表已测试的 Runtime artifact 身份。精确范围与源码/package 身份差异见[上游集成](docs/upstream.md)。

## 运行参考演示

使用 `package.json` 约束的 Node.js 22 或 24，以及 pnpm `11.19.0`：

```bash
pnpm install --frozen-lockfile
pnpm demo
```

依赖安装完成后，演示不需要模型凭证、网络访问或单独的 DSH 源码目录。它会重建已接受候选、执行 G3、单 Capsule 编码与 G5 多 Capsule Suite，并在任一已提交报告或摘要格式错误或过期时失败。

运行全部发布控制：

```bash
pnpm release:check
```

前置条件、故障排查、制品再生成和卸载方式见[从源码开始](docs/getting-started.md)。

## 要解决的问题

Agent Session 中经常出现重复且昂贵的操作链，例如读取文件、检查 diff、执行类型检查、运行定向测试并汇总结果。这些经验通常停留在历史轨迹中，或者被直接转化为未经验证的 Prompt/代码改动。

EvoDSH 验证一条更窄的路线：

```text
观察真实轨迹
  → 发现重复且可静态组合的序列
  → 提出带类型的 CompositeToolSpec
  → 校验能力和参数
  → 生成不可变 DSH 候选
  → 在等价任务上运行 baseline 和 candidate
  → 拒绝、判定证据不足，或允许人工晋升
```

项目的核心规则是：

> **没有评测，就没有进化。**

## EvoDSH 的差异

- **原生集成 DSH，而不是 fork。** Runtime 集成优先使用公开的 tool、event、session、plugin、profile 和 patch 机制。
- **它是控制层，不只是一个插件。** DSH 内运行观察器和候选工具；评测、筛选、谱系及晋升逻辑位于候选无法触达的外部控制面。
- **先做受约束的变异。** L1 只允许通过有限结构化规范组合已登记原语，不生成任意 TypeScript。
- **保留策略执行链。** 每个原语步骤必须重新进入 DSH ToolRuntime，候选不能直接调用文件系统、进程或网络 API 绕过它。
- **公平对照。** 历史轨迹用于产生假设；等价且隔离的 Task Capsule 用于验证假设。
- **指标不混淆。** 分别统计模型可见调用和实际 primitive dispatch。
- **谱系可复现。** Candidate、Evaluation Report、晋升后的 baseline 和 rollback parent 都具有明确不可变身份。

## 系统边界

```text
DeepSeek Harness Runtime
  Agent / Session / ToolRuntime / policy / providers
                     ↑
  EvoDSH observer 和 composite-tool plugins
                     │
                     ↓
EvoDSH 可信控制面
  miner / proposer / validator / evaluator / curator
  Primitive Catalog / lineage / promotion / rollback
```

DSH 继续负责运行时策略、审批、Guard、已配置的沙箱型 provider 及插件生命周期。EvoDSH 负责提出变异，以及提供接受或拒绝变异所需的外部证据。

详见[系统架构](docs/architecture.md)和[上游集成](docs/upstream.md)。

## L1 MVP

首个版本只支持 **L1 Composite Tool Evolution**。

| 层级 | 进化对象 | v0 状态 |
|---|---|---|
| L1 | 重复 primitive 序列 → 受约束复合工具 | 当前 MVP |
| L2 | 上下文召回、压缩、复用和表示 | 仅路线图 |
| L3 | 规划、路由、调度和 agent-loop 策略 | 仅研究 |
| L4 | Profile/global composition | 实验设想 |

L1 Composite 是由 allowlisted primitives 构成的有限顺序程序。参数只能来自带类型的复合输入、JSON 字面量和对前序步骤结构化输出的直接引用。它不能包含循环、递归、任意表达式、动态工具名、模型调用或开放式分支。

因此，“编辑 → 读取编译错误 → 推理 → 再次编辑”这类自适应链可以作为有价值的发现证据，但 v0 不会自动把它编译成候选。

### 演示形态示例

以下只描述预期交互，不是实测结果：

```text
发现重复静态模式
read_file → inspect_diff → typecheck_package → test_package

生成候选
verify_package_change(path, package)

配对评测
相同 Task Capsules、隔离 workspace、固定 runtime/model/grader 身份

报告
任务成功
模型可见工具调用
primitive dispatch
可用时记录 tokens 和 duration
安全与公平性检查

决策
eligible / rejected / inconclusive
```

README 中任何结果数字都必须指向并匹配已提交的可复现报告。当前所有报告仍只属于 fixture 范围的管线证据，不是真实模型 Benchmark 声明。

## v0 明确不做

EvoDSH v0 不会：

- 宣称通用自主或递归式自我提升；
- 修改模型权重；
- 修改 DSH core 或 agent loop；
- 生成任意候选源代码；
- 进化上下文、策略、审批、沙箱、evaluator、grader、curator、凭证或晋升阈值；
- 把进程内动态插件当成恶意代码安全边界；
- 把历史 transcript replay 当成性能提升证据；
- 自动晋升候选；
- 用小型 Demo Suite 宣称统计意义上的通用提升。

## 安全与评测

Proposer 和 candidate 都不可信。Primitive Catalog、validator/compiler、Task Capsules、evaluator、graders、curator、lineage、promotion 与 rollback 逻辑都是受保护控制项。

如果能力无法证明、schema 发生漂移、artifact 与身份不一致、起始环境不等价、评测输入被改变或必需证据缺失，候选必须被拒绝或标记为 `inconclusive`。

详见[安全契约](docs/safety.md)和[评测契约](docs/evaluation.md)。

## 交付门槛

1. **文档基础——已完成**——范围、契约和当前状态一致。
2. **无凭证 DSH Spike——已完成**——外部插件加载、注册/卸载、nested dispatch、事件归一化、不修改 core。
3. **Observer-to-candidate 垂直切片——已完成**——授权重复静态模式、结构化提案、可信校验、不可变候选。
4. **配对评测——已完成**——等价 fixture 环境、确定性 graders、不公平比较拒绝、报告完整性、人工晋升与回滚。
5. **公开源码参考 MVP——已完成**——clean-clone 安装、只读演示、可复现证据检查、兼容/安全/限制文档、基础治理、MIT 许可证与声明审查。
6. **L1 编码控制链路闭环——已完成**——版本化 TypeScript 维护 Capsule、可信但不进入 Catalog 的精确编辑、受保护不变量 grading、可复现报告与边界负向测试。
7. **G5 多 Capsule 评测——已完成**——三个内容不同的编码 Capsule、12 条完整配对运行、受限定的 post-candidate holdout、确定性制品与不变的 L1 安全边界。

如果无凭证集成必须修改 DSH core、找不到有用的静态模式，或候选无法证明预先声明的收益，项目应该停止或转向轨迹/评测工具，而不是扩大变异面来强行完成 Demo。

详见[开发流程](docs/development.md)。

## 文档

从 [docs/README.md](docs/README.md) 开始。AI Coding Agent 还必须阅读 [AGENTS.md](AGENTS.md)。

- [系统架构](docs/architecture.md)
- [开发流程](docs/development.md)
- [从源码开始](docs/getting-started.md)
- [限制与非声明](docs/limitations.md)
- [评测契约](docs/evaluation.md)
- [安全契约](docs/safety.md)
- [DeepSeek Harness 集成](docs/upstream.md)
- [Spec 流程](docs/specs/README.md)
- [L1 MVP Spec](docs/specs/0001-l1-composite-tool-evolution.md)
- [G3 配对评测 Spec](docs/specs/0002-g3-paired-evaluation-and-lineage.md)
- [G4 公开参考 MVP Spec](docs/specs/0003-g4-public-reference-mvp.md)
- [L1 编码 Capsule 闭环 Spec](docs/specs/0004-l1-coding-capsule-closure.md)
- [G5 多 Capsule 编码 Spec](docs/specs/0005-l1-multicapsule-coding-evaluation.md)
- [贡献指南](CONTRIBUTING.md)和[安全策略](SECURITY.md)
- [Agent Notes](.agents/notes/README.md)

## 第一阶段成功标准

在一组可复现 Coding Suite 上，EvoDSH 必须从真实或已获授权的轨迹中发现至少一个重复静态模式，在不修改 DSH core 的情况下生成受约束候选，与 baseline 公平对照，拒绝一个不安全或无效比较，并产出可审查的 accept/reject 结果、谱系和回滚元数据。

具名确定性 [L1 编码报告](fixtures/reports/l1-coding-reference-report.json)已经满足这项代码层实现标准。它的证据范围仅是一项维护者编写的内存任务和确定性 actor；真实模型有效性与泛化能力仍未验证。

## 许可证

EvoDSH 使用 [MIT License](LICENSE)。DeepSeek Harness 与其他依赖保留各自许可证，EvoDSH 不会重新许可它们。
