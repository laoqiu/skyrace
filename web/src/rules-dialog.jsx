import { useRef, useState } from 'react';
import { Check, CircleHelp, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { copy } from './api';
import rules from '../../RULES.md?raw';

// Render the document's headings, lists and code as text. Copy the original Markdown verbatim.
const [intro, ...chapters] = rules.trim().replaceAll('\r\n', '\n').split(/^## /m);
const sections = chapters.map((chapter) => {
  const [title, ...lines] = chapter.trim().split('\n');
  return {
    title,
    blocks: lines
      .join('\n')
      .trim()
      .split(/\n{2,}/),
  };
});
function Block({ text }) {
  if (text.startsWith('```'))
    return (
      <pre>
        <code>{text.slice(text.indexOf('\n') + 1, -4)}</code>
      </pre>
    );
  if (/^(?:- |\d+\. )/.test(text)) {
    const List = text.startsWith('- ') ? 'ul' : 'ol';
    return (
      <List>
        {text.split('\n').map((line, i) => (
          <li key={i}>{line.replace(/^(?:- |\d+\. )/, '')}</li>
        ))}
      </List>
    );
  }
  return <p>{text}</p>;
}
function RulesContent() {
  const article = useRef(null);
  const [active, setActive] = useState(0);
  const [result, setResult] = useState('');
  function jump(index) {
    const el = article.current;
    el.scrollTop = index ? el.children[index].offsetTop - 8 : 0;
    el.focus({ preventScroll: true });
  }
  function track({ currentTarget: el }) {
    const top = el.scrollTop;
    const last = top + el.clientHeight >= el.scrollHeight - 2;
    const idx = [...el.children].findLastIndex((node) => node.offsetTop <= top + 20);
    setActive(last ? sections.length - 1 : Math.max(0, idx));
  }
  async function copyAll() {
    try {
      await copy(rules);
      setResult('ok');
    } catch {
      setResult('manual');
    }
  }
  return (
    <>
      <div className="rules-bar">
        <DialogTitle>竞赛规则</DialogTitle>
        <DialogDescription className="sr-only">
          按章节查看战斗机制与策略接口，或复制完整规则给 AI。
        </DialogDescription>
        <Button size="sm" onClick={copyAll} aria-live="polite">
          {result === 'ok' ? (
            <>
              <Check />
              已复制全部规则
            </>
          ) : (
            <>
              <Copy />
              复制完整规则
            </>
          )}
        </Button>
      </div>
      {result === 'manual' ? (
        <div className="rules-manual">
          <p role="status">浏览器未允许自动复制，请长按或按 Ctrl+C 复制全文。</p>
          <textarea
            readOnly
            aria-label="完整竞赛规则"
            autoFocus
            onFocus={(e) => e.target.select()}
            value={rules}
          />
          <Button variant="outline" onClick={() => setResult('')}>
            返回阅读
          </Button>
        </div>
      ) : (
        <div className="rules-body">
          <div className="rules-index">
            {sections.map(({ title }, i) => (
              <button
                key={title}
                aria-current={i === active ? 'location' : undefined}
                onClick={() => jump(i)}
              >
                {title}
              </button>
            ))}
          </div>
          <select
            className="rules-picker"
            aria-label="跳转到章节"
            value={active}
            onChange={(e) => jump(Number(e.target.value))}
          >
            {sections.map(({ title }, i) => (
              <option key={title} value={i}>
                {title}
              </option>
            ))}
          </select>
          <article ref={article} tabIndex={0} onScroll={track} aria-label="规则正文">
            {sections.map(({ title, blocks }, i) => (
              <section key={title}>
                {!i && <p className="rules-intro">{intro.slice(intro.indexOf('\n') + 1).trim()}</p>}
                <h3>{title}</h3>
                {blocks.map((block, j) => (
                  <Block text={block} key={j} />
                ))}
              </section>
            ))}
          </article>
        </div>
      )}
    </>
  );
}
export function RulesDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="竞赛规则">
          <CircleHelp data-icon="inline-start" />
          <span className="hideNarrow">竞赛规则</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="rules-dialog">
        <RulesContent />
      </DialogContent>
    </Dialog>
  );
}
