import { useState } from "react";
import { LoaderCircle, RefreshCw, Snowflake, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { PineconeIcon } from "@/components/Score";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ResultManager() {
  const utils = trpc.useUtils();
  const resultsQuery = trpc.admin.results.useQuery(undefined, { refetchOnWindowFocus: false });
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const deleteMutation = trpc.admin.deleteResults.useMutation({
    onSuccess: async () => {
      toast.success("Запись удалена из рейтинга");
      setConfirmId(null);
      await Promise.all([utils.admin.results.invalidate(), utils.game.leaderboard.invalidate()]);
    },
    onError: (error) => toast.error(error.message),
  });
  const rows = resultsQuery.data ?? [];

  return (
    <section className="results-manager" aria-labelledby="results-title">
      <div className="admin-section-title">
        <div><span className="panel-step">История игр</span><h2 id="results-title">Игроки и результаты</h2></div>
        <span className="photo-limit">Всего записей: {rows.length}</span>
      </div>
      {resultsQuery.isLoading ? (
        <div className="admin-loading"><LoaderCircle className="spin" /> Загружаем результаты…</div>
      ) : resultsQuery.isError ? (
        <div className="empty-state dark-empty" role="alert"><h3>Не удалось загрузить результаты</h3><p>{resultsQuery.error.message}</p><button type="button" className="secondary-button dark-text" onClick={() => resultsQuery.refetch()}><RefreshCw size={18} /> Повторить</button></div>
      ) : rows.length === 0 ? (
        <div className="empty-state dark-empty"><Trophy size={36} /><h3>Результатов пока нет</h3><p>После начала игры здесь появятся имена игроков, очки и статус раунда.</p></div>
      ) : (
        <div className="results-table" role="table" aria-label="Игроки и результаты">
          <div className="results-table-head" role="row">
            <span role="columnheader">Игрок</span><span role="columnheader">Результат</span><span role="columnheader">Статус</span><span role="columnheader">Дата</span><span role="columnheader"><span className="sr-only">Действия</span></span>
          </div>
          {rows.map((row) => (
            <div className="results-table-row" role="row" key={row.id}>
              <strong role="cell">{row.playerName}</strong>
              <div className="result-cell-scores" role="cell">
                <span><Snowflake size={17} />{row.snowflakes}</span>
                <span><PineconeIcon size={17} />{row.pinecones}</span>
                <small>из {row.total}</small>
              </div>
              <span role="cell"><span className={`status-chip ${row.status === "completed" ? "status-done" : "status-active"}`}>{row.status === "completed" ? "Завершена" : "В процессе"}</span></span>
              <span role="cell" className="result-date">{new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(row.completedAt ?? row.startedAt)}</span>
              <button type="button" className="icon-button danger-icon" onClick={() => setConfirmId(row.id)} aria-label={`Удалить результат игрока ${row.playerName}`}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={confirmId !== null} onOpenChange={(open) => { if (!open && !deleteMutation.isPending) setConfirmId(null); }}>
        <DialogContent className="winter-dialog">
          <DialogHeader>
            <DialogTitle>Удалить запись игрока?</DialogTitle>
            <DialogDescription>Результат исчезнет из турнирной таблицы. Это действие нельзя отменить.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><button type="button" className="secondary-button dark-text" disabled={deleteMutation.isPending}>Отмена</button></DialogClose>
            <button type="button" className="danger-button" onClick={() => confirmId !== null && deleteMutation.mutate({ ids: [confirmId] })} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? <LoaderCircle className="spin" size={18} /> : <Trash2 size={18} />} Удалить
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
