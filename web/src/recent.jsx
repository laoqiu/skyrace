import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Records } from './boards';
import { api } from './api';

export function Recent({ archive, close, select }) {
  const [query, setQuery] = useState({ page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    api('recent', query)
      .then((response) => {
        if (!cancelled) setResult(response);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [query]);
  const loading = !error && result?.page !== query.page;
  function page(step) {
    setError('');
    setQuery({ anchor: result.anchor, page: result.page + step });
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="recent-dialog sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>最近比赛</DialogTitle>
          <DialogDescription>
            {result ? '共 ' + result.total + ' 场排位赛，选择一场观看回放。' : '排位赛回放'}
          </DialogDescription>
        </DialogHeader>
        <div className="recent-list" aria-busy={loading}>
          {error ||
            (loading ? (
              <p>正在载入…</p>
            ) : result.total ? (
              <Records list={result.list} onSelect={select} />
            ) : (
              <p>首场排位赛结束后，回放会出现在这里。</p>
            ))}
          {archive.length > 0 && (
            <details>
              <summary>本机旧版对局 · {archive.length}</summary>
              <Records list={archive} legacy onSelect={select} />
            </details>
          )}
        </div>
        {result?.pages > 1 && (
          <div className="lineup">
            <Button
              size="sm"
              variant="outline"
              disabled={loading || result.page === 1}
              onClick={() => page(-1)}
            >
              上一页
            </Button>
            <small>
              第 {result.page} / {result.pages} 页
            </small>
            <Button
              size="sm"
              variant="outline"
              disabled={loading || result.page === result.pages}
              onClick={() => page(1)}
            >
              下一页
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
