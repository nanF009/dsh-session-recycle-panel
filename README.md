# 会话回收站

给 DeepSeek Harness 的侧栏会话加上一个回收站：单个或批量删除，删错了可以撤销或恢复，想清掉时再二次确认后彻底删除。

> 适用于 DeepSeek Harness 0.3.x 与 0.4.x（在 0.3.0-rc.4 与 0.4.0-rc.2 上实测）。

## 功能

- **从会话菜单删除**：侧栏会话「…」→「删除会话…」→ 确认 → 移入回收站；成功提示里可以点「撤销」。
- **从工作区菜单批量删除**：工作区「…」（或右键工作区）→「批量删除会话…」，打开带复选框的多选弹窗。
  - 只列出该工作区的会话；正在运行或当前界面打开的会话置灰并说明原因，其他会话（包括 DSH 0.4 中访问过但已空闲的驻留会话）可勾选，删除前会先安全释放。
  - 「全选可删除的会话」只选可删除项；底部显示「已选 N 个」和「移入回收站（N）」。
  - 成功后提示「已把 N 个会话移入回收站。」并可点「撤销」批量恢复；部分失败时保留弹窗并显示成功/失败数量与原因。
- **回收站面板**：侧栏底部「回收站」入口（带数量角标），列出已删除会话的标题和删除时间。
  - 每行有复选框，顶部有「全选」和已选数量；可「恢复所选（N）」或「彻底删除所选（N）」。
  - 批量彻底删除会先显示「彻底删除选中的 N 个会话？」，再点「确认彻底删除（N）」才会永久删除。
  - 单条「恢复」/「彻底删除」仍然保留；「恢复」放回原来的工作区位置并还原归档 / 置顶标记；「彻底删除」仍有二次确认。
  - 只有该会话没有其它回收站条目、也不存在真实或活跃会话时，才会同时清理它的投影缓存。
- **命令**：`/session-trash`（见下，单条操作用于测试和脚本）。
- **可访问性**：Esc 关闭、焦点圈、焦点归位、`aria-busy` / `role=status` / `role=alert`，中英文界面；复选框带读屏标签，全选支持半选状态。

## 截图

以下为 v0.1.0 的单条流程截图；v0.2.x 在相同面板上增加了复选框和批量操作区（界面布局未再变化）。

![回收站面板](screenshots/trash-panel.png)

![彻底删除的二次确认](screenshots/purge-confirm.png)

## 安装

当前通过 GitHub Release 的 tarball 分发（尚未发布到 npm，直接按包名 `dsh-session-recycle-panel` 安装会报 404）。在 DSH 的「插件」页点「添加插件」，粘贴对应版本的 Release tarball 地址，例如 v0.2.3：

```powershell
https://github.com/nanF009/dsh-session-recycle-panel/releases/download/v0.2.3/dsh-session-recycle-panel-0.2.3.tgz
```

也可以下载 Release 附件后，在「添加插件」里填本地 tarball 的绝对路径，或在终端执行：

```powershell
dsh plugin --profile web add https://github.com/nanF009/dsh-session-recycle-panel/releases/download/v0.2.3/dsh-session-recycle-panel-0.2.3.tgz
```

以上两种入口对 DSH Desktop 同样适用（`dsh plugin --profile desktop add <tarball>` 需要先完全退出 Desktop）。`github:` 源安装需要本机有 Git，且本仓库未配置 `prepare` 构建脚本，推荐使用上面的 tarball。

要求 DSH `^0.3.0-rc.4 || ^0.4.0-rc.2`（已在 `engines.dsh` 声明，并在 0.3.0-rc.4 与 0.4.0-rc.2 上实测）。

## 使用

1. **单个删除**：侧栏会话的「…」菜单里点「删除会话…」，确认后移入回收站。成功提示可以「撤销」。
2. **批量删除**：工作区「…」菜单里点「批量删除会话…」，在弹窗里勾选可删除会话（或点「全选可删除的会话」），再点「移入回收站（N）」。成功提示可「撤销」；撤销按原工作区相对顺序批量恢复。
3. **回收站**：侧栏底部「回收站」打开面板，可单条恢复/彻底删除，也可勾选多个条目后点「恢复所选（N）」或「彻底删除所选（N）」并确认。
4. **命令**（单条操作）：

| 命令 | 作用 |
| --- | --- |
| `/session-trash <sessionId>` | 把冷会话移入回收站 |
| `/session-trash list` | 查看回收站 |
| `/session-trash restore <sessionId>` | 恢复该会话最近的回收站条目 |
| `/session-trash purge <sessionId>` | 彻底删除该会话最近的回收站条目 |
| `/session-trash help` | 帮助 |

### 限制

- **正在运行**或**当前界面正在打开**的会话始终受保护。其他未运行的会话在界面删除时会先安全释放；DSH 0.4 之前访问过而驻留内存的空闲 Agent 不会再被误报为正在运行。
- 非界面入口（如 `/session-trash` 命令）以及无法识别释放入口的 Host 版本仍只处理冷会话；遇到「仍被 Host 占用」提示时可先重启 DSH 再试。
- 批量操作不是原子的：如果预检后状态变化导致部分条目失败，会返回成功/失败明细并保留失败项；不会回滚已成功的条目。
- 删除会话时不会连带删除它的子代理会话、fork / side / rewind 派生会话。
- 不会删除工作区里的文件或附件。
- 「彻底删除」不可恢复；回收站里的条目仍在磁盘上（`%DSH_HOME%\session-trash`）时，可以用「恢复」放回。

## 数据与权限

- 本地运行，无网络请求，不发送遥测。RPC 仅接受本机所有者（owner）。
- **删除**：把会话日志目录移到 `%DSH_HOME%\session-trash\<sessionId>\<时间戳>\session\`，写 `meta.json`（标题、删除时间、原路径、工作区顺序、归档 / 置顶状态），并更新工作区账本、归档 / 置顶标记。
- **恢复**：按 `meta.json` 把目录移回原位置，并恢复工作区归属与位置、归档 / 置顶状态。批量恢复会按锚点依赖顺序执行，避免相邻会话顺序颠倒。
  - 在 DSH 0.4 的 workspace v3 存储下，优先用删除时记录的 `workspaceId` 找回原工作区；旧条目或工作区重建时，回退到 `workspace.resolveByPath` / `environments.mainDirectory` 与目录资源匹配，不再依赖已移除的 `Workspace.path`。
  - 会话文件移回之后的工作区重新挂载、顺序与标记恢复如果失败，会以警告返回，不会出现「提示恢复失败但回收站条目已消失」的半恢复状态。
- **彻底删除**：删掉对应回收站条目目录；在安全时删掉该 sessionId 的投影缓存记录。批量彻底删除逐条检查同样的条件。
- **空闲驻留释放（DSH 0.4.0-rc.2）**：界面单条/批量删除会携带当前选中的 session id 并请求释放空闲驻留 Agent；Host 仅在 Agent 为 `idle`、`whenIdle()` 正常、注册项仍是同一个 Agent，且能按 `agentLoop.scope(<sessionId>)` 唯一定位 AgentLoop 的完整 teardown effect 时执行。释放后必须确认 Agent 与 Session 都已离开注册表，才会开始移动目录；否则保持原样并返回可读错误。
- 回收站按条目 ID（`<sessionId>/<时间戳>`）多选；同一会话的多条历史条目互不影响。
- 读取 / 写入的目录：DSH 的会话存储、`workspace.json`、`storages/session_projcache` 以及配置的回收站目录。
- 可选配置：`trashDir`（默认 `%DSH_HOME%\session-trash`）可覆盖回收站目录。

## 开发

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& $env:DSH_NODE_EXECUTABLE '.\test\trash-core.test.mjs'
& $env:DSH_NODE_EXECUTABLE '.\test\trash-core-v3.test.mjs'
& $env:DSH_NODE_EXECUTABLE '.\test\idle-release.test.mjs'
& $env:DSH_NODE_EXECUTABLE '.\test\client-module-id.test.mjs'
```

Host 代码在 `index.js`，客户端界面在 `client.js`。`test/trash-core.test.mjs` 覆盖批量删除、活跃会话拒绝、恢复顺序、部分失败、批量彻底删除等核心行为；`test/trash-core-v3.test.mjs` 覆盖 DSH 0.4 workspace v3（无 `Workspace.path`）下的删除、单条/批量恢复、旧条目回退及恢复警告不抛出；`test/idle-release.test.mjs` 覆盖 DSH 0.4 空闲驻留释放、当前界面保护、运行中拒绝与失败保护；`test/client-module-id.test.mjs` 校验浏览器半侧注册身份。

客户端模块身份：`client.js` 的 `window.__ModuleLoader__.load({ id })` 必须等于 `package.json` 的 `name`（DSH 的 Web 启动图以包名作为模块身份），`cordis.patch.yml` 的 `name` 也必须指向同一个包名。改名或发布打包时三处要一起改，否则 Web 启动审计会报 `loaded without registering "<package>"`，插件无法激活。本机以 `@local/session-trash` 链接安装的副本保持自己的包名与注册 id，不要直接套用发布包的 `dsh-session-recycle-panel` 注册 id。

## 许可

[MIT](LICENSE)
