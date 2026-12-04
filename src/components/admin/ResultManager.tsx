import { useState } from "react";
import { LoaderCircle, RefreshCw, Snowflake, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { REGION_LABELS, REGIONS, type Region } from "@contracts/types";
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
  const [regionFilter, setRegionFilter] = useState<Region | "all" | "unassigned">("all");
  const deleteMutation = trpc.admin.deleteResults.useMutation({
    onSuccess: async () => {
      toast.success("Запись удалена из рейтинга");
      setConfirmId(null);
      await Promise.all([utils.admin.results.invalidate(), utils.game.leaderboard.invalidate()]);
    },
    onError: (error) => toast.error(error.message),
  });
  const allRows = resultsQuery.data ?? [];
  const rows = allRows.filter((row) => {
    if (regionFilter === "all") return true;
    if (regionFilter === "unassigned") return row.region === null;
    return row.region === regionFilter;
  });
  const unassignedCount = allRows.filter((row) => row.region === null).length;

  return (
    <section className="results-manager" aria-labelledby="results-title">
      <div className="admin-section-title">
        <div><span className="panel-step">История игр</span><h2 id="results-title">Игроки и результаты</h2></div>
        <span className="photo-limit">Показано записей: {rows.length} из {allRows.length}</span>
      </div>
      <div className="region-filter" role="group" aria-label="Фильтр результатов по региону">
        <button type="button" className={regionFilter === "all" ? "active" : ""} aria-pressed={regionFilter === "all"} onClick={() => setRegionFilter("all")}>Все <span>{allRows.length}</span></button>
        {REGIONS.map((item) => (
          <button key={item} type="button" className={regionFilter === item ? "active" : ""} aria-pressed={regionFilter === item} onClick={() => setRegionFilter(item)}>
            {REGION_LABELS[item]} <span>{allRows.filter((row) => row.region === item).length}</span>
          </button>
        ))}
        {(unassignedCount > 0 || regionFilter === "unassigned") && <button type="button" className={regionFilter === "unassigned" ? "active" : ""} aria-pressed={regionFilter === "unassigned"} onClick={() => setRegionFilter("unassigned")}>Архив <span>{unassignedCount}</span></button>}
      </div>
      {resultsQuery.isLoading ? (
        <div className="admin-loading"><LoaderCircle className="spin" /> Загружаем результаты…</div>
      ) : resultsQuery.isError ? (
        <div className="empty-state dark-empty" role="alert"><h3>Не удалось загрузить результаты</h3><p>{resultsQuery.error.message}</p><button type="button" className="secondary-button dark-text" onClick={() => resultsQuery.refetch()}><RefreshCw size={18} /> Повторить</button></div>
      ) : rows.length === 0 ? (
        <div className="empty-state dark-empty"><Trophy size={36} /><h3>{allRows.length === 0 ? "Результатов пока нет" : "В этом регионе результатов нет"}</h3><p>{allRows.length === 0 ? "После начала игры здесь появятся имена игроков, очки и статус раунда." : "Выберите другой регион или дождитесь новых завершённых игр."}</p></div>
      ) : (
        <div className="results-table" role="table" aria-label="Игроки и результаты">
          <div className="results-table-head" role="row">
            <span role="columnheader">Игрок</span><span role="columnheader">Результат</span><span role="columnheader">Статус</span><span role="columnheader">Дата</span><span role="columnheader"><span className="sr-only">Действия</span></span>
          </div>
          {rows.map((row) => (
            <div className="results-table-row" role="row" key={row.id}>
              <div role="cell" className="result-player"><strong>{row.playerName}</strong><small>{row.region ? REGION_LABELS[row.region] : "Архивная игра"}</small></div>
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
