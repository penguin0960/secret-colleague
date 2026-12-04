import { useState } from "react";
import { Crown, Medal, Snowflake, Sparkles } from "lucide-react";
import { PineconeIcon } from "./Score";
import { REGION_LABELS, REGIONS, type Region } from "@contracts/types";

export type LeaderboardEntry = {
  id: number;
  playerName: string;
  snowflakes: number;
  pinecones: number;
  total: number;
  region: Region | null;
  startedAt: Date;
  completedAt: Date | null;
};

type RegionFilter = Region | "all" | "unassigned";

type LeaderboardProps = {
  entries?: LeaderboardEntry[];
  loading?: boolean;
  highlightName?: string;
};

function getAchievements(entry: LeaderboardEntry, rank: number) {
  const achievements: string[] = [];
  if (rank === 1) achievements.push("Детектив года");
  if (entry.total > 0 && entry.pinecones === 0) achievements.push("Снайпер");
  if (entry.completedAt && entry.total > 0) {
    const durationSeconds = (entry.completedAt.getTime() - entry.startedAt.getTime()) / 1000;
    if (durationSeconds > 0 && durationSeconds / entry.total <= 20) achievements.push("Скоростной");
  }
  return achievements;
}

function formatCompletedAt(value: Date | null) {
  if (!value) return "игра завершена";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

export function Leaderboard({ entries, loading = false, highlightName }: LeaderboardProps) {
  const [regionFilter, setRegionFilter] = useState<RegionFilter>("all");

  if (loading) {
    return (
      <div className="leaderboard-loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Собираем зимний рейтинг…
      </div>
    );
  }

  const allEntries = entries ?? [];
  const filteredEntries = allEntries.filter((entry) => {
    if (regionFilter === "all") return true;
    if (regionFilter === "unassigned") return entry.region === null;
    return entry.region === regionFilter;
  });
  const archiveCount = allEntries.filter((entry) => entry.region === null).length;
  const selectedRegionLabel = regionFilter !== "all" && regionFilter !== "unassigned"
    ? REGION_LABELS[regionFilter]
    : null;
  const podiumEntries = filteredEntries.slice(0, 3);
  const remainingEntries = filteredEntries.slice(3);

  return (
    <>
      {allEntries.length > 0 && (
        <div className="region-filter" role="group" aria-label="Фильтр рейтинга по региону">
          <button type="button" className={regionFilter === "all" ? "active" : ""} aria-pressed={regionFilter === "all"} onClick={() => setRegionFilter("all")}>
            Все регионы <span>{allEntries.length}</span>
          </button>
          {REGIONS.map((region) => (
            <button key={region} type="button" className={regionFilter === region ? "active" : ""} aria-pressed={regionFilter === region} onClick={() => setRegionFilter(region)}>
              {REGION_LABELS[region]} <span>{allEntries.filter((entry) => entry.region === region).length}</span>
            </button>
          ))}
          {(archiveCount > 0 || regionFilter === "unassigned") && (
            <button type="button" className={regionFilter === "unassigned" ? "active" : ""} aria-pressed={regionFilter === "unassigned"} onClick={() => setRegionFilter("unassigned")}>
              Архив <span>{archiveCount}</span>
            </button>
          )}
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="empty-state">
          <Snowflake size={38} aria-hidden="true" />
          <h3>
            {allEntries.length === 0
              ? "Здесь пока тихо и снежно"
              : regionFilter === "unassigned"
                ? "В архиве пока нет результатов"
                : `В регионе «${selectedRegionLabel}» пока нет результатов`}
          </h3>
          <p>
            {allEntries.length === 0
              ? "Завершите первую игру — и ваш результат появится здесь."
              : "Выберите другой регион или дождитесь новых завершённых игр."}
          </p>
        </div>
      ) : (
        <div className="leaderboard-content" key={regionFilter}>
          <ol className="podium" aria-label="Первые три места">
            {podiumEntries.map((entry, index) => {
              const rank = index + 1;
              const achievements = getAchievements(entry, rank);
              return (
                <li
                  className={`podium-card podium-place-${rank} ${highlightName === entry.playerName ? "is-own" : ""}`}
                  key={entry.id}
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  {rank === 1 && <Sparkles className="podium-stars" size={28} aria-hidden="true" />}
                  <div className="podium-rank">
                    {rank === 1 ? <Crown size={22} aria-hidden="true" /> : <Medal size={21} aria-hidden="true" />}
                    <span>{String(rank).padStart(2, "0")}</span>
                  </div>
                  <strong className="podium-name">{entry.playerName}</strong>
                  {regionFilter === "all" && (
                    <span className="leaderboard-region-badge">{entry.region ? REGION_LABELS[entry.region] : "Архив"}</span>
                  )}
                  <div className="podium-points" aria-label={`${entry.snowflakes} снежинок, ${entry.pinecones} шишек`}>
                    <span><Snowflake size={23} aria-hidden="true" /><b>{entry.snowflakes}</b></span>
                    <span><PineconeIcon size={22} /><b>{entry.pinecones}</b></span>
                  </div>
                  {achievements.length > 0 && (
                    <div className="achievement-list">
                      {achievements.map((achievement) => <span key={achievement}>{achievement}</span>)}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {remainingEntries.length > 0 && (
            <ol className="leaderboard-list" aria-label="Остальные результаты">
              {remainingEntries.map((entry, index) => {
                const rank = index + 4;
                return (
                  <li
                    className={`leaderboard-row ${highlightName === entry.playerName ? "is-own" : ""}`}
                    key={entry.id}
                    style={{ animationDelay: `${Math.min(index, 10) * 45 + 180}ms` }}
                  >
                    <span className="leaderboard-rank" aria-label={`Место ${rank}`}>{String(rank).padStart(2, "0")}</span>
                    <div className="leaderboard-person">
                      <div className="leaderboard-name-line">
                        <strong>{entry.playerName}</strong>
                        {regionFilter === "all" && <span className="leaderboard-region-badge">{entry.region ? REGION_LABELS[entry.region] : "Архив"}</span>}
                      </div>
                      <span>{formatCompletedAt(entry.completedAt)}</span>
                    </div>
                    <div className="leaderboard-scores">
                      <span title="Снежинки"><Snowflake size={19} aria-hidden="true" /><b>{entry.snowflakes}</b><span className="sr-only">снежинок</span></span>
                      <span title="Шишки"><PineconeIcon size={19} /><b>{entry.pinecones}</b><span className="sr-only">шишек</span></span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </>
  );
}
