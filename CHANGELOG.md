# Changelog

## 0.2.3 — 2026-01-02

修复发布包在 DSH Web 端（以及任何从 GitHub Release tarball / 市场安装的 profile）加载失败的问题。

- 发布包的 `client.js` 仍把客户端模块注册成 `@local/session-trash`，而 `package.json` 与 `cordis.patch.yml` 已改用发布包名 `dsh-session-recycle-panel`。DSH 的 Web 启动图以包名作为模块身份，因此找不到该 factory，启动审计报 `dsh-session-recycle-panel: import failed ... loaded without registering "dsh-session-recycle-panel"`，侧栏回收站入口与菜单均不出现；批量脚本回退单资源加载时还会触发 `duplicate factory registration for "@local/session-trash"`。
- 将 `client.js` 的 `__ModuleLoader__.load({ id })` 改为 `dsh-session-recycle-panel`，与发布包名、`dsh.client` 声明和 `cordis.patch.yml` 保持一致。本机 `@local/session-trash` 链接副本是另一个包身份，继续保留 `@local/session-trash` 注册名，不随之改名。
- 新增 `test/client-module-id.test.mjs`，校验 `client.js` 注册 id、`cordis.patch.yml` 行名与 `package.json` 的包名一致，防止再次在改名/发布时漏改。
- README 安装说明改为当前实际分发方式（GitHub Release tarball；尚未发布 npm，直接按包名安装会 404）。

## 0.2.2 — 2026-12-31

修复 DSH 0.4 下“只是访问过、实际空闲”的会话被误判为正在运行或已打开的问题。

- DSH 0.4 会将访问过的会话作为空闲 Agent 常驻内存。旧版只要 `ctx.agents` / `ctx.sessions` 中还有记录就拒绝删除；现在界面单条删除与工作区批量删除会显式区分真正运行中、当前界面打开、可安全释放的空闲驻留会话。
- 正在运行和当前界面打开的会话始终受保护；其他空闲驻留会话在移动目录前先调用 AgentLoop 为该会话注册的完整 teardown，等待日志写入关闭并确认 Agent 和 Session 都离开注册表。
- 释放入口按 `agentLoop.scope(<sessionId>)` 精确定位并做能力检测；找不到唯一入口的 Host 版本会安全退回“仍被 Host 占用”的提示，不会移动目录。
- 批量弹窗对 `running`、`open`、`loaded` 分别显示原因；非界面调用继续默认只处理冷会话。
- 新增 `test/idle-release.test.mjs`，覆盖空闲释放成功、当前界面保护、运行中拒绝、缺少释放入口与释放失败不落盘等路径。

## 0.2.1 — 2026-12-30

适配 DeepSeek Harness 0.4.0-rc.2。

- 恢复（含批量恢复、撤销）兼容 DSH 0.4 的 workspace v3 存储：优先按回收站 `workspaceOrder` 中记录的 `workspaceId` 找回原工作区；旧条目或工作区重建时回退到 `resolveByPath`、`environments.mainDirectory` 及环境目录资源匹配，不再读取已移除的 `Workspace.path`。
- 会话目录移回后的工作区挂载、排序、归档/置顶及列表通知均改为可降级警告，避免出现「界面提示恢复失败、回收站条目已消失但会话未挂回工作区」的半恢复状态。
- `engines.dsh` 更新为 `^0.3.0-rc.4 || ^0.4.0-rc.2`，同时支持并实测 0.3.0-rc.4 与 0.4.0-rc.2。
- 新增 `test/trash-core-v3.test.mjs`，模拟无 `path` 的 workspace v3 环境，覆盖单条/批量恢复顺序、旧元数据回退及挂载失败降级警告。

## 0.2.0 — 2026-12-21

批量选择与批量操作。

- 工作区「…」/ 右键菜单新增「批量删除会话…」：打开带复选框的弹窗，列出该工作区会话；仅未打开、未运行的冷会话可勾选，活跃会话置灰并显示原因。
- 批量移入回收站：全选只选可删除项；成功后提示可「撤销」并批量恢复原位置；部分失败保留弹窗并显示成功/失败数量与原因。
- 回收站面板每行新增复选框，支持全选、取消全选、批量恢复、批量彻底删除（仍需二次确认）。
- 批量操作返回逐项结果；回收站多选以 entryId 为键，批量恢复按原工作区锚点顺序执行，彻底删除逐条保持投影缓存清理条件。
- Host 新增 owner-only RPC：`workspace-candidates` / `delete-many` / `restore-many` / `purge-many`。
- Host 核心测试新增批量删除、活跃会话拒绝、恢复顺序、部分失败、批量彻底删除用例。

## 0.1.0 — 2026-12-21

首次公开发布。

- 侧栏会话菜单新增「删除会话…」：确认后把未打开、未运行的会话移入回收站，并可撤销。
- 侧栏底部「回收站」面板：查看已删会话、恢复、刷新，以及二次确认后的彻底删除。
- 彻底删除回收站条目，并在安全时清理该会话的投影缓存。
- `/session-trash` 命令：`list` / `restore` / `purge` / `help`。
- 中英文界面文案、键盘焦点与读屏标签。
