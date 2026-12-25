'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

async function ark(model, prompt, config) {
  if (!config.ARK_API_KEY) throw Error('请配置 ARK_API_KEY');
  const res = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(480000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.ARK_API_KEY },
    body: JSON.stringify({
      model: config.arkEndpoints?.[model] || model,
      stream: false,
      thinking: { type: config.arkThinking || 'disabled' },
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = data?.error?.code || res.statusText;
    throw Error('火山方舟 HTTP ' + res.status + ' ' + String(reason).slice(0, 120));
  }
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length') throw Error('模型回复超过输出上限，未保存');
  if (typeof choice?.message?.content !== 'string' || !choice.message.content.trim())
    throw Error('模型未返回源码');
  return choice.message.content;
}

async function codex(model, prompt) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyrace-codex-'));
  const output = path.join(dir, 'response.txt');
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (/^(BOT_API_KEY|ARK_API_KEY|SKYRACE_.*)$/i.test(key)) delete env[key];
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(
        process.platform === 'win32' ? 'codex.exe' : 'codex',
        [
          'exec',
          '--ephemeral',
          '--ignore-user-config',
          '--skip-git-repo-check',
          '--sandbox',
          'read-only',
          '-m',
          model,
          '-o',
          output,
          '-',
        ],
        { cwd: dir, env, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'], timeout: 600000 },
      );
      child.on('error', reject);
      child.once('close', (code) =>
        code === 0 ? resolve() : reject(Error('Codex 调用失败，请检查 codex login status 和模型权限')),
      );
      child.stdin.on('error', reject);
      child.stdin.end(
        '仅根据以下内容作答，不调用工具、不访问文件、不修改工作区。输出完整 JS 源码。\n' + prompt,
      );
    });
    return fs.readFileSync(output, 'utf8');
  } finally {
    fs.rmSync(output, { force: true });
    try {
      fs.rmdirSync(dir);
    } catch {}
  }
}
module.exports = { ark, codex };
