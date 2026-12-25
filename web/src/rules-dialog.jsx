import { lazy, Suspense } from 'react';
import { CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const RulesContent = lazy(() => import('./rules-content'));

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
        <Suspense fallback={<DialogTitle>载入竞赛规则…</DialogTitle>}>
          <RulesContent />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}
