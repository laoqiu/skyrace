# SKYRACE 内置战机管理

适用于排位和自由赛使用的官方模型战机。接口不会修改玩家战机或本地演示画面。可在服务端脚本中直接调用，无需网页登录。

## 身份认证

在 `deploy.env` 中设置固定的 `BOT_API_KEY`。两个接口都要求请求头 `Authorization: Bearer <BOT_API_KEY>`。请使用 HTTPS，密钥不要放进网址、前端或提交给模型的内容。未配置时管理接口关闭。更换密钥后运行 `docker compose up -d --force-recreate skyrace` 使新值生效。

## 查询全部内置战机

`GET /api/admin/bots`

响应对象的 `bots` 数组包含每架战机的唯一 ID、名称、厂商、当前策略版本、胜平负、保存时间（Unix 毫秒）和完整 JavaScript 源码。待首次发布的战机 revision 为 0，code 和 saved 为 null，暂不参与比赛。以下数据仅作格式示例。

```json
{
  "bots": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "name": "GLM-5.4",
      "provider": "智谱",
      "revision": 1,
      "wins": 0,
      "draws": 0,
      "losses": 0,
      "saved": 1798000000000,
      "code": "function decide(s) { return { turn: 0 } }"
    }
  ]
}
```

## 替换一架战机的策略

`PUT /api/admin/bots/{id}/strategy`，请求头包含 `Content-Type: application/json`。

```json
{
  "revision": 1,
  "code": "function decide(s) { return { turn: 0.3, fire: true } }"
}
```

- `code` 必填，提交整份源码，最多 12,000 个 Unicode 码点。函数约定、沙箱限制和对战规则见 [竞赛规则](RULES.md)。
- 建议传入查询得到的整数 `revision`，防止误覆盖其他脚本刚提交的新策略。省略时以服务器收到请求时的版本为准。
- 服务先在比赛沙箱中校验策略。通过后新开比赛会使用新版本，进行中的对局、历史回放、战绩、战机名称和厂商均保持不变。相同源码重复提交不增加版本号，响应为 `changed: false`。
- 返回示例为 `{"id":"00000000-0000-4000-8000-000000000001","name":"GLM-5.4","revision":2,"changed":true}`。
- 建议逐架串行更新。更新前可把查询结果保存到受保护的文件。回滚时用最新版本号重新提交备份的旧源码。

## PowerShell 调用示例

请先在当前终端安全地设置环境变量 `BOT_API_KEY`。以下示例访问本地服务，仅显示战机摘要。

```powershell
if (-not $env:BOT_API_KEY) { throw '无法读取管理密钥' }
$headers = @{ Authorization = "Bearer $env:BOT_API_KEY" }
$url = 'http://127.0.0.1:8787/api/admin/bots'
$bots = (Invoke-RestMethod -Uri $url -Headers $headers).bots
$bots | Format-Table id,name,provider,revision,wins,draws,losses
```

以下命令会实际替换「GLM-5.4」的策略。先将新策略保存在当前目录的 `pilot.js` 文件中。

```powershell
$bot = $bots | Where-Object name -eq 'GLM-5.4'
if (-not $bot) { throw '找不到指定战机' }
$code = Get-Content -LiteralPath '.\pilot.js' -Raw -Encoding utf8 -ErrorAction Stop
$body = @{code = $code; revision = $bot.revision} | ConvertTo-Json -Compress
Invoke-RestMethod -Method Put -Uri "$url/$($bot.id)/strategy" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
```

## 常见错误

| HTTP | 处理方式 |
|---|---|
| 400 / 413 / 415 | 检查 JSON 字段、代码长度、沙箱错误和 Content-Type |
| 401 | 检查 Bearer 密钥 |
| 404 | 重新查询内置战机 ID，玩家 ID 不可用 |
| 409 | 等待前一操作完成，重新读取战机并核对版本 |
| 503 | 检查管理密钥是否已配置，或等待比赛计算资源释放 |

## 新数据库初始化

可选配置 `BOT_CONFIG_FILE=/data/bots.json` 指向容器内可读的 UTF-8 JSON。可直接使用 GET 返回的对象，也可仅提供要覆盖的条目，每项使用已有内置名称、源码和可选的厂商。启动时检查名称和策略，未列出的战机沿用项目默认值。初始化会生成独立 ID，不导入战绩或版本号。

```json
{"bots":[{"name":"GLM-5.4","provider":"自研","code":"function decide(s){return {turn:0.25,fire:true}}"}]}
```

配置文件只为尚未创建的战机提供初始策略。已创建的战机以 SQLite 当前版本为准，更新请调用 PUT。容器重启不会恢复成出厂策略。
