import { ArrowLeft, RotateCcw, Sparkles, Trophy } from "lucide-react";
import { Link } from "react-router";
import { Leaderboard } from "@/components/Leaderboard";
import { SiteHeader, WinterScene } from "@/components/WinterScene";
import { trpc } from "@/providers/trpc";

export default function HallOfFame() {
  const leaderboardQuery = trpc.game.leaderboard.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  return (
    <div className="app-shell">
      <WinterScene />
      <SiteHeader />

      <main className="public-hall page-enter">
        <section className="public-hall-intro">
          <Link to="/" className="text-button hall-back">
            <ArrowLeft size={18} aria-hidden="true" /> На главную
          </Link>
          <div className="season-tag"><Sparkles size={16} aria-hidden="true" /> Открыто для всех</div>
          <h1>Зал<br /><span>зимней славы</span></h1>
          <p>Результаты коллег, которые уже прошли игру. Чтобы посмотреть рейтинг, входить и угадывать коллег не нужно.</p>
        </section>

        <section className="leaderboard-section public-hall-board" aria-labelledby="public-leaderboard-title">
          <div className="section-heading">
            <div>
              <span className="panel-step">Рейтинг команды</span>
              <h2 id="public-leaderboard-title">Лучшие результаты</h2>
            </div>
            <span className="public-hall-note"><Trophy size={18} aria-hidden="true" /> Без входа и игры</span>
          </div>

          {leaderboardQuery.error ? (
            <div className="public-hall-error" role="alert">
              <p>Не удалось загрузить рейтинг. Проверьте соединение и попробуйте ещё раз.</p>
              <button type="button" className="secondary-button dark-text" onClick={() => leaderboardQuery.refetch()} disabled={leaderboardQuery.isFetching}>
                <RotateCcw size={18} aria-hidden="true" /> Обновить
              </button>
            </div>
          ) : (
            <Leaderboard entries={leaderboardQuery.data} loading={leaderboardQuery.isLoading} />
          )}
        </section>
      </main>
    </div>
  );
}
