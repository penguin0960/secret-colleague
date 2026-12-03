import { Snowflake } from "lucide-react";
import { PineconeIcon } from "./Score";

export type LeaderboardEntry = {
  id: number;
  playerName: string;
  snowflakes: number;
  pinecones: number;
  total: number;
  completedAt: Date | null;
};

export function Leaderboard({ entries, loading = false }: { entries?: LeaderboardEntry[]; loading?: boolean }) {
  if (loading) {
    return (
      <div className="leaderboard-loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Собираем зимний рейтинг…
      </div>
    );
  }
  if (!entries?.length) {
    return (
      <div className="empty-state">
        <Snowflake size={34} aria-hidden="true" />
        <h3>Здесь пока тихо и снежно</h3>
        <p>Завершите первую игру — и ваш результат появится здесь.</p>
      </div>
    );
  }
  return (
    <ol className="leaderboard-list">
      {entries.map((entry, index) => (
        <li className={`leaderboard-row ${index < 3 ? "leaderboard-top" : ""}`} key={entry.id}>
          <span className="leaderboard-rank" aria-label={`Место ${index + 1}`}>{String(index + 1).padStart(2, "0")}</span>
          <div className="leaderboard-person">
            <strong>{entry.playerName}</strong>
            <span>
              {entry.completedAt
                ? new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(entry.completedAt)
                : "Игра завершена"}
            </span>
          </div>
          <div className="leaderboard-scores">
            <span title="Снежинки"><Snowflake size={19} aria-hidden="true" /><b>{entry.snowflakes}</b><span className="sr-only">снежинок</span></span>
            <span title="Шишки"><PineconeIcon size={19} /><b>{entry.pinecones}</b><span className="sr-only">шишек</span></span>
          </div>
        </li>
      ))}
    </ol>
  );
}
