# 项目 Agent 指南

## 项目背景

这个项目是一个客户端桌面产品，技术栈包括：

- React：负责 UI 层
- Tauri：负责桌面外壳和原生能力
- shadcn/ui：负责可复用界面组件
- Tailwind CSS：负责样式系统

请把这个项目当作真实应用产品来处理，而不是营销网站。除非用户明确要求落地页或宣传页，否则首屏应该优先呈现可用的产品界面和核心工作流。

## 必须使用的 Skill

当编写、审查或重构 React 代码时，必须参考项目内安装的 `vercel-react-best-practices` skill。

Skill 位置：

```text
.codex/skills/vercel-react-best-practices/SKILL.md
```

尤其在以下场景中需要参考：

- React 组件实现
- React hooks 和状态管理
- 客户端数据获取
- 异步逻辑和请求编排
- bundle 体积和 import 规范
- 渲染和重复渲染性能
- 热路径中的 JavaScript 性能

该 skill 也包含 Next.js 相关规则。因为本项目当前是 React + Tauri，所以应直接应用其中的 React、浏览器、JavaScript、客户端性能相关规则。只有当项目后续引入 Next.js 时，才应用 Next.js 或服务端组件相关规则。

## React 开发规范

- 优先编写小而聚焦的组件，保持 props 清晰、职责明确。
- 不要在父组件函数体内部定义子组件。
- 能在 render 期间推导出来的值，不要用 effect 再同步到 state。
- 只有在能避免明显重复计算、不稳定依赖或昂贵子组件重复渲染时，才使用 `useMemo` 和 `useCallback`。
- 当状态更新依赖旧值时，使用函数式 state 更新。
- effect 的依赖应尽量保持原始类型、明确且可追踪。
- 如果逻辑由用户交互触发，优先放在事件处理函数中，而不是放进 effect。
- 在 effect 中注册的订阅、计时器、Tauri 事件监听和全局浏览器监听，必须正确清理。
- 对可能阻塞输入响应的非紧急 UI 更新，使用 `startTransition` 或 deferred value。
- 对不需要触发渲染的高频临时值，优先使用 ref 保存。

## 异步和数据流规范

- 独立的异步任务应尽早启动、尽晚 await。
- 对彼此独立的请求或 Tauri command，使用 `Promise.all` 并发执行。
- 在执行昂贵或远程异步操作前，先完成便宜的同步条件判断。
- 避免在组件树、事件流程和数据流中制造异步瀑布。
- 对重复读取的数据进行适当缓存，例如 localStorage、昂贵转换结果和高频查找数据。
- 高频查找场景优先使用 `Map` 或 `Set`，避免反复扫描数组。
- 函数中优先使用 early return，让控制流更简单。

## Bundle 和 Import 规范

- 当依赖包支持时，优先使用直接 import，避免过宽的 barrel import。
- 对体积较大或低频使用的功能，使用 lazy import。
- 避免把只能在 Node.js 中使用的包引入 React 前端。
- 如果 React、shadcn/ui、Tailwind 或项目已有 helper 已经能覆盖需求，不要为简单 UI 或工具逻辑新增依赖。
- 保持前端模块路径和 import 静态可分析，保证 bundling 行为可预测。

## Tauri 开发规范

- 将 React 前端视为不可信 UI 层，将 Tauri 后端视为有权限的边界层。
- 原生能力应通过 Tauri API 或类型化 command wrapper 调用；不要假设浏览器代码拥有 Node.js 能力。
- secrets、文件系统访问、shell 执行和高权限操作不得放在 React 层。
- 所有跨越 React 到 Tauri command 边界的数据都需要校验和收窄类型。
- Tauri 调用应优先使用类型明确的 request/response 结构。
- 原生错误应转化为用户可理解、可处理的 UI 状态，不要直接暴露原始错误。
- 组件卸载时必须移除 Tauri 事件监听。

## shadcn/ui 和 Tailwind 规范

- 优先复用 shadcn/ui 组件，再考虑创建自定义基础组件。
- 当项目出现 `components.json`、`cn` helper 或组件别名后，遵循项目已有组件约定。
- 使用 Tailwind utility class 完成布局和样式，并保持 class 可读。
- 优先使用 shadcn/ui 提供的 design tokens 和 CSS variables，避免硬编码一次性颜色。
- 如果项目已经使用 `class-variance-authority`，可用其组织可复用组件变体。
- card、dialog、sidebar、toolbar、tabs、menu、form、button 等组件应保持与 shadcn/ui 的行为和可访问性预期一致。
- 当项目中可用 lucide icons 时，图标按钮和常见操作优先使用 lucide icons。

## 产品 UI 原则

- 优先构建真实可用的核心工作流。
- 产品界面应保持信息密度、冷静克制、易扫描。
- 除非明确要求，不要做营销风格的大型 hero 区域。
- 不要在 card 内再嵌套 card。
- card 只用于重复项、modal 或确实需要框定边界的工具区域。
- 控件应清晰且符合直觉：模式选择用 segmented control，二元设置用 toggle，数值设置用 slider 或 input，选项集合用 menu，并列视图用 tabs。
- 确保按钮、tabs、sidebar 和紧凑面板中的文字在桌面和窄屏下都不会溢出。
- 避免装饰性的渐变光斑、单一色系界面，以及只营造氛围但不服务产品理解的图片。

## 验证要求

完成 React 或 UI 相关工作前：

- 先检查 `package.json` 中已有脚本，并使用项目现有的包管理器。
- 运行范围最小但相关的检查，例如 typecheck、lint、tests 或 build。
- 对视觉变更，在可行时本地启动应用并检查修改过的界面。
- 对 Tauri 相关变更，在可行时同时验证 React 前端路径和原生 command 边界。

如果仓库仍处于初始化阶段、相关脚本尚不存在，需要明确说明这一点，不要凭空编造命令。
