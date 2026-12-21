# 会话回收站

给 DeepSeek Harness 的侧栏会话加上一个回收站：删除前确认，删错了可以撤销或恢复，想清掉时再二次确认后彻底删除。

> 适用于 DeepSeek Harness 0.3.x（在 0.3.0-rc.4 上实测）。

## 功能

- **从会话菜单删除**：侧栏会话「…」→「删除会话…」→ 确认 → 移入回收站；成功提示里可以点「撤销」。
- **回收站面板**：侧栏底部「回收站」入口（带数量角标），列出已删除会话的标题和删除时间。
  - 「恢复」：放回原来的工作区位置，并还原归档 / 置顶标记。
  - 「彻底删除」：先出现「彻底删除后无法恢复。」，再点「确认彻底删除」才会永久删除。该会话没有其它回收站条目、也不存在真实或活跃会话时，会同时清理它的投影缓存。
- **命令**：`/session-trash`（见下）。
- **可访问性**：Esc 关闭、焦点圈、焦点归位、`aria-busy` / `role=status` / `role=alert`，中英文界面。

## 截图

![回收站面板](screenshots/trash-panel.png)

![彻底删除的二次确认](screenshots/purge-confirm.png)

## 安装

在 DSH 的「插件」页用「添加插件」安装 `dsh-session-recycle-panel`，或者在终端执行：

```powershell
dsh plugin add dsh-session-recycle-panel
```

要求 DSH `^0.3.0-rc.4`（已在 `engines.dsh` 声明，只在 0.3.0-rc.4 上实测）。

## 使用

1. 侧栏会话的「…」菜单里点「删除会话…」，确认后移入回收站。成功提示可以「撤销」。
2. 侧栏底部「回收站」打开面板，对条目点「恢复」或「彻底删除」。
3. 命令：

| 命令 | 作用 |
| --- | --- |
| `/session-trash <sessionId>` | 把冷会话移入回收站 |
| `/session-trash list` | 查看回收站 |
| `/session-trash restore <sessionId>` | 恢复该会话最近的回收站条目 |
| `/session-trash purge <sessionId>` | 彻底删除该会话最近的回收站条目 |
| `/session-trash help` | 帮助 |

### 限制

- 只处理**冷会话**（未打开、未运行）；仍被 Host 加载的会话会被拒绝并给出提示。等会话不再活跃（例如重启 DSH）后再删。
- 删除会话时不会连带删除它的子代理会话、fork / side / rewind 派生会话。
- 不会删除工作区里的文件或附件。
- 「彻底删除」不可恢复；回收站里的条目仍在磁盘上（`%DSH_HOME%\session-trash`）时，可以用「恢复」放回。

## 数据与权限

- 本地运行，无网络请求，不发送遥测。
- **删除**：把会话日志目录移到 `%DSH_HOME%\session-trash\<sessionId>\<时间戳>\session\`，写 `meta.json`（标题、删除时间、原路径、工作区顺序、归档 / 置顶状态），并更新工作区账本、归档 / 置顶标记。
- **恢复**：按 `meta.json` 把目录移回原位置，并恢复工作区位置、归档 / 置顶状态。
- **彻底删除**：删掉对应回收站条目目录；在安全时删掉该 sessionId 的投影缓存记录。
- 读取 / 写入的目录：DSH 的会话存储、`workspace.json`、`storages/session_projcache` 以及配置的回收站目录。
- 可选配置：`trashDir`（默认 `%DSH_HOME%\session-trash`）可覆盖回收站目录。

## 开发

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
& $env:DSH_NODE_EXECUTABLE '.\test\trash-core.test.mjs'
```

Host 代码在 `index.js`，客户端界面在 `client.js`，Host 核心测试在 `test/trash-core.test.mjs`。

## 许可

[MIT](LICENSE)
