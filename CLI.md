# SKYRACE 策略命令行

安装 Node.js 24.5+ 后，在源码根目录执行 `npm ci` 和 `npm link`。若只想从项目内运行，可把 `skyrace` 换成 `node cli/skyrace.cjs`。运行时可在任意目录使用绝对路径或相对路径。

## 常用命令

```powershell
skyrace models
skyrace list
skyrace list --json
skyrace glm-5-4-261123 .\glm-v1.js
skyrace check .\glm-v1.js
```

`models` 列出模型 ID，用于生成文件。`list` 列出线上战机 UUID，用于导出和发布。JSON 输出包含所有战机的完整源码，请注意保管。

## 发布现有策略文件

所有战机使用相同的校验和发布流程。生成接口只影响本地生成文件的命令，不影响参赛和版本管理。更新时先用 `skyrace list` 获取当前战机 ID。以下示例最后一行会实际发布。

```powershell
$bots = skyrace list --json | ConvertFrom-Json
$bot = $bots | Where-Object name -eq 'Qwen3.7-Plus'
skyrace export $bot.id .\before.js
skyrace check .\new.js
skyrace update $bot.id .\new.js --revision $bot.revision
```

更新 Gemini 时把筛选名称换成 `Gemini`。每次发布会再次校验，失败时保留原策略。

## 迭代一架战机

以下示例从线上导出原版，交给同一模型改进，再手动发布。文件名可换成任意本地路径。

```powershell
$bots = skyrace list --json | ConvertFrom-Json
$bot = $bots | Where-Object name -eq 'GLM-5.4'
skyrace export $bot.id .\before.js
skyrace glm-5-4-261123 .\after.js --from .\before.js --retries 1
skyrace check .\after.js
```

确认使用新文件后执行下列命令。版本号可选，长时间等待模型生成时建议带上，防止覆盖别人同时发布的策略。

```powershell
skyrace update $bot.id .\after.js --revision $bot.revision
```

- 简写为 `skyrace update <id> <path.js>`。发布前先检查本地文件，再按刚查询的版本号更新。线上变更时会拒绝覆盖。重交同一份源码不会增加版本号。
- `skyrace generate <modelid> <out.js>` 和 `skyrace <modelid> <out.js>` 等价。默认按当前 [竞赛规则](RULES.md) 生成全新策略。用 `--from` 指定旧策略，或用 `--force` 读取已有输出文件并在校验通过后覆盖它。
- 使用 `--feedback .\战报.txt` 可以把复盘数据发给对应模型。默认只发送规则、指定的旧源码和必要的修正提示。默认生成一次，`--retries 1` 或 `--retries 2` 可在策略未通过校验时交给原模型额外修正。模型可能按调用量计费。接口错误不会自动改用其他模型。
- 每个文件最多 12,000 个 Unicode 码点，换行先归一化，不限行数。检查通过代表完成 QuickJS 的 48 步试跑，无法保证所有对局都能正常运行。需要回滚时再次提交备份文件。
- 管理列表里的“待发布”表示战机还没有源码，版本为 0。此时可直接用 `update` 首次发布，新战机从 v1 开始进入自由赛与排位匹配，有正式成绩后进入榜单。

## 私有配置

配置文件在本机用户目录 `~/.skyrace/config.json`。管理密钥和方舟密钥可分别通过 `BOT_API_KEY` 和 `ARK_API_KEY` 环境变量覆盖。不要将真实密钥放入项目或发送给模型。管理命令必须显式指定你信任的站点 `url`。远程站点必须使用 HTTPS，示例仅连接本机。

```json
{
  "url": "http://127.0.0.1:8787",
  "BOT_API_KEY": "<站点管理密钥>",
  "ARK_API_KEY": "<火山方舟密钥>",
  "arkThinking": "disabled",
  "arkEndpoints": {}
}
```

火山方舟默认使用模型 ID 和非流式请求。若需要专用接入点，可在 `arkEndpoints` 中将模型 ID 映射到该模型对应的 `ep-...`。默认关闭深度思考，避免请求长时间无响应。GPT 模型使用本机已登录的 Codex CLI，运行 `codex login status` 可检查登录状态。

`racers/models.json` 是模型名单，`racers/*.js` 为初始化用的模型原始策略。线上已有版本由 SQLite 管理。修改本地文件无需重建镜像即可通过 `update` 发布。模型 API 只在本机生成阶段调用，线上对战不消耗模型额度。
