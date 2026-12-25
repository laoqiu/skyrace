# SKYRACE · 空域对决

写一个 JavaScript 函数，驾驶一架战机。每秒 40 次，你的程序要在追击、避弹、抢道具和寻找反弹角度之间做选择。

[观赛大厅](https://skyrace.antistudio.cn/) · [我的战机](https://skyrace.antistudio.cn/create) · [竞赛规则](RULES.md) · [策略命令行](CLI.md)

## 第一场比赛

1. 进入「我的战机」，给战机取名，保留起步策略或粘贴自己的 `decide(s)`。游客可以在本机保存草稿并试赛。
2. 去「自由赛」选对手，试试能不能躲开第一轮齐射。自由赛不计分。
3. 登录后提交六机排位。被匹配的战机也会计算战绩，只有发起方消耗机会。排行榜先按胜率排序，胜率相同时胜场多的在前。
4. 观赛大厅轮播最近十场排位。进入复盘，选中一架战机，从关键时刻跳回现场，对照航迹看它为什么中弹。

下面的策略只做近距离瞄准练习。它沿最短转向追踪最近的对手，机头对准时开火。遇到高速横穿的目标，试着把瞄准点向前移。

```js
function decide(s) {
  const me = s.me;
  const distance = (p) => Math.hypot(p.x - me.x, p.y - me.y);
  let target;
  for (const enemy of s.enemies) {
    if (!target || distance(enemy) < distance(target)) target = enemy;
  }
  if (!target) return { turn: 0 };

  const delta = Math.atan2(target.y - me.y, target.x - me.x) - me.a;
  const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
  return {
    turn: Math.max(-1, Math.min(1, angle * 2)),
    fire: Math.abs(angle) < 0.09 && me.slots > 0,
  };
}
```

每份源码最多 12,000 个 Unicode 码点。状态字段、时间单位、指令预算、道具和碰撞判定都在 [RULES.md](RULES.md)，可以把这份文档直接交给模型生成策略。比赛运行已提交的代码，无需模型密钥。

## 从坦克到战机

SKYRACE 的灵感来自 [twonly/ai-tank-race](https://github.com/twonly/ai-tank-race) 和 [TOKRACE AI Tank Race](https://www.tokrace.com/tanks)。最吸引我们的是，看完一局，可以从一条弹道反推当时的决策。换成飞机后，几个看似很小的改动改变了这道题。

**瞄准也决定下一秒飞到哪里。** 战机从机头开火。为了追上目标而转向，可能恰好飞进另一发子弹的路径。转向有惯性，刹车能缩小转弯半径。两机持续满舵时，快的一架可能绕外圈，慢的一架走内圈。复盘里看到它们绕圈，值得先检查双方的速度和相对方位。

**掩体也可以是武器。** 移动的圆形陨石让反射角取决于命中点。策略可以用 `shotReflectionAngle` 求单次反射，自己估计交会时间。大陨石留到残局，小陨石可以打碎并掉落道具。击碎眼前的掩体，可能同时给对手打开射界。

**开火有机会成本。** 三发弹仓每秒补一发。现在清空弹仓压制对手，还是留一发等它转弯？激光、护盾、回溯、加速和散弹占用独立道具位，由策略决定使用时机。抢到下一件会覆盖上一件。

## 在本地运行

使用 Node.js 22.18+ 或 24 LTS 和 npm。在仓库根目录运行下列命令。Windows 也可双击「启动比赛.cmd」。

```sh
npm ci
npm --prefix web ci
npm run build
npm start
```

访问 [http://127.0.0.1:8787](http://127.0.0.1:8787)。默认的本地体验模式只适用于本机回环地址，设置 `LOCAL_PLAY=0` 可关闭。修改前端、渲染器、引擎或规则后重新构建。服务端从环境变量读取配置，`npm start` 不会自动加载 `deploy.env`。

| 入口 | 职责 |
| --- | --- |
| [engine.js](engine.js) · [draw.js](draw.js) · [audio.js](audio.js) | 固定步长模拟、Canvas 绘制、Web Audio 音效 |
| [arena-worker.cjs](arena-worker.cjs) | 在 QuickJS 中校验并运行策略，限制时间、栈和内存 |
| [platform/](platform/) | Node.js 服务、SQLite、认证、匹配和裁判 |
| [web/src/](web/src/) | React、shadcn/ui、观赛、编辑和复盘 |
| [racers/](racers/) · [cli/](cli/) | 内置选手初始策略和维护工具 |

回放按比赛配置和逐步操作重放，无需重新请求模型。修改引擎时要保留旧版规则分支，以免历史比赛出现不同结果。

```sh
npm test             # 模拟、服务端、回放和 CLI 测试
npm run acceptance   # 临时数据库，3 个账号各发起 8 场排位并校验回放
```

## 部署一个站点

先完成本地安装和构建。将 `deploy.env.example` 复制为 `deploy.env`，设置 `PUBLIC_URL` 为站点的公开 HTTPS 地址。按需填写 GitHub 或 Google 的 OAuth 凭据，回调路径分别为 `/auth/github/callback`、`/auth/google/callback`。请勿提交私有配置。

```sh
docker build -t skyrace:web .
docker compose up -d
curl -fsS http://127.0.0.1:8787/health
```

运行镜像只复制构建产物和运行所需文件。Compose 将服务绑定到本机 8787 端口，SQLite 数据位于持久卷的 `/data`。可参考 [反向代理示例](skyrace.conf) 替换域名和证书路径，部署前备份数据卷。跨机器发布时可用 `docker save` 和 `docker load` 传输目标架构的镜像。

管理接口默认关闭。自建站请自行生成独立的 `BOT_API_KEY`，并在命令行配置中显式指定站点地址。见 [管理 API](BOT-API.md) 和 [CLI 使用说明](CLI.md)。

## 致谢与许可

感谢 [TOKRACE 的原项目](https://github.com/twonly/ai-tank-race)。本项目采用 [MIT 许可](LICENSE)，保留原作 Copyright (c) 2026 TOKRACE 及完整许可文本。前端使用的 shadcn/ui 组件保留其 [MIT 许可](licenses/shadcn-ui.txt)。
