import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, MapPin, RotateCcw, Snowflake, Sparkles, Timer, Trophy, UserRound, Volume2, VolumeX } from "lucide-react";
import { Link } from "react-router";
import { trpc } from "@/providers/trpc";
import { REGION_LABELS, REGIONS, isRegion, type Region } from "@contracts/types";
import { Leaderboard } from "@/components/Leaderboard";
import { PineconeIcon, ScoreBadge } from "@/components/Score";
import { SiteHeader, WinterScene } from "@/components/WinterScene";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type GameState = {
  token: string;
  status: "in_progress" | "completed";
  playerName: string;
  region: Region | null;
  currentPhoto: { id: number; url: string } | null;
  currentIndex: number;
  total: number;
  snowflakes: number;
  pinecones: number;
  startedAt: Date;
  completedAt: Date | null;
};

type Feedback = { id: number; correct: boolean; expectedName: string };
type IntroStatus = "paused" | "playing" | "ended" | "unavailable";

function useDebouncedValue(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function plural(value: number, one: string, few: string, many: string) {
  const mod100 = value % 100;
  const mod10 = value % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

function GameTimer({ startedAt }: { startedAt: Date }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const elapsedSeconds = Math.max(0, Math.floor((now - startedAt.getTime()) / 1000));
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;

  return (
    <div className="game-timer" role="timer" aria-label="Время игры" aria-live="off">
      <Timer size={20} aria-hidden="true" />
      <span>{String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}</span>
    </div>
  );
}

export default function Home() {
  const [name, setName] = useState(() => localStorage.getItem("winter_player_name") ?? "");
  const [region, setRegion] = useState<Region | "">(() => {
    const saved = localStorage.getItem("winter_player_region");
    return isRegion(saved) ? saved : "";
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("winter_game_token"));
  const [localGame, setLocalGame] = useState<GameState | null>(null);
  const [answer, setAnswer] = useState("");
  const [formError, setFormError] = useState("");
  const [answerError, setAnswerError] = useState("");
  const [noPhotos, setNoPhotos] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [startCelebration, setStartCelebration] = useState(0);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const [introStatus, setIntroStatus] = useState<IntroStatus>("paused");
  const introAudioRef = useRef<HTMLAudioElement>(null);
  const autoplayAttemptedRef = useRef(false);
  const utils = trpc.useUtils();
  const debouncedName = useDebouncedValue(name, 450);

  const stateQuery = trpc.game.state.useQuery(
    { token: token ?? "00000000-0000-0000-0000-000000000000" },
    { enabled: Boolean(token), retry: false, refetchOnWindowFocus: false },
  );
  const game = localGame ?? stateQuery.data ?? null;
  const lookupQuery = trpc.game.lookup.useQuery(
    { name: debouncedName, region: region || "south" },
    { enabled: !token && Boolean(region) && debouncedName.trim().length >= 2, retry: false, refetchOnWindowFocus: false },
  );
  const leaderboardQuery = trpc.game.leaderboard.useQuery(undefined, {
    enabled: game?.status === "completed",
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!stateQuery.error) return;
    localStorage.removeItem("winter_game_token");
    const timer = window.setTimeout(() => {
      setToken(null);
      setLocalGame(null);
      setFormError("Не удалось восстановить прошлый раунд. Начните игру заново.");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [stateQuery.error]);

  useEffect(() => {
    if (!welcomeOpen || autoplayAttemptedRef.current) return;
    autoplayAttemptedRef.current = true;
    const audio = introAudioRef.current;
    if (!audio) return;
    // Autoplay is allowed only in some browsers; otherwise the visible sound button starts it.
    void audio.play().catch(() => undefined);
  }, [welcomeOpen]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 2200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const startMutation = trpc.game.start.useMutation({
    onSuccess: ({ state }) => {
      setFormError("");
      if (!state) {
        setNoPhotos(true);
        return;
      }
      setNoPhotos(false);
      setStartCelebration((value) => value + 1);
      localStorage.setItem("winter_game_token", state.token);
      localStorage.setItem("winter_player_name", state.playerName);
      if (state.region) {
        localStorage.setItem("winter_player_region", state.region);
        setRegion(state.region);
      }
      setName(state.playerName);
      setToken(state.token);
      setImageReady(false);
      setImageFailed(false);
      setLocalGame(state);
      utils.game.state.setData({ token: state.token }, state);
    },
    onError: (error) => setFormError(error.message),
  });

  const answerMutation = trpc.game.answer.useMutation({
    onSuccess: ({ correct, expectedName, state }) => {
      setImageReady(false);
      setImageFailed(false);
      setLocalGame(state);
      setAnswer("");
      setAnswerError("");
      setFeedback({ id: Date.now(), correct, expectedName });
      utils.game.state.setData({ token: state.token }, state);
      if (state.status === "completed") utils.game.leaderboard.invalidate();
    },
    onError: (error) => setAnswerError(error.message),
  });

  function stopIntro() {
    const audio = introAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIntroStatus("paused");
  }

  function handleWelcomeChange(open: boolean) {
    if (!open) stopIntro();
    setWelcomeOpen(open);
  }

  async function toggleIntro() {
    const audio = introAudioRef.current;
    if (!audio || introStatus === "unavailable") return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (introStatus === "ended") audio.currentTime = 0;
    try {
      await audio.play();
    } catch {
      setIntroStatus("paused");
    }
  }

  function handleStart(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      setFormError("Введите имя и фамилию");
      return;
    }
    if (!region) {
      setFormError("Выберите свой регион");
      return;
    }
    startMutation.mutate({ name, region });
  }

  function handleAnswer(event: FormEvent) {
    event.preventDefault();
    if (!game?.currentPhoto || answerMutation.isPending) return;
    if (answer.trim().length < 2) {
      setAnswerError("Напишите фамилию коллеги");
      return;
    }
    answerMutation.mutate({ token: game.token, answer });
  }

  function changePlayer() {
    localStorage.removeItem("winter_game_token");
    localStorage.removeItem("winter_player_name");
    localStorage.removeItem("winter_player_region");
    setToken(null);
    setLocalGame(null);
    setName("");
    setRegion("");
    setAnswer("");
    setFeedback(null);
    setFormError("");
  }

  const loadingSavedGame = Boolean(token && !game && stateQuery.isLoading);
  const pastResult = lookupQuery.data?.found ? lookupQuery.data : null;
  const introActionLabel = introStatus === "playing"
    ? "Пауза"
    : introStatus === "ended"
      ? "Слушать снова"
      : introStatus === "unavailable"
        ? "Аудио недоступно"
        : "Включить · 21 секунда";

  return (
    <div className="app-shell">
      <WinterScene />
      <SiteHeader />

      <Dialog open={welcomeOpen} onOpenChange={handleWelcomeChange}>
        <DialogContent className="welcome-dialog">
          <div className="welcome-card">
            <div className="welcome-emblem" aria-hidden="true"><Snowflake size={34} /></div>
            <span className="panel-step">Mango Office · HR-команда</span>
            <DialogTitle>Привет!</DialogTitle>
            <DialogDescription className="welcome-copy">
              <span>На связи HR-команда Mango Office, мы подготовили эту игру, чтобы ты снова окунулся в атмосферу детства, где каждый праздник ощущался по истине волшебно, где шерстяная варежка прилипала к качеле, мама будила с утра горячими блинчиками, а выпавший снег означал румянец на щечках.</span>
              <span>Сейчас ты сможешь проверить свою интуицию: угадай, кто из этих очаровательных карапузов сейчас закрывает сложные задачи и проводит деловые созвоны</span>
            </DialogDescription>
            <div className="welcome-audio">
              <audio
                ref={introAudioRef}
                src="/audio/winter-intro.mp3"
                preload="auto"
                onPlay={() => setIntroStatus("playing")}
                onPause={() => setIntroStatus("paused")}
                onEnded={() => setIntroStatus("ended")}
                onError={() => setIntroStatus("unavailable")}
              />
              <button
                type="button"
                className={`welcome-music-button ${introStatus === "playing" ? "is-playing" : ""}`}
                onClick={toggleIntro}
                aria-pressed={introStatus === "playing"}
                aria-label={`Музыкальное интро: ${introActionLabel}`}
                disabled={introStatus === "unavailable"}
              >
                {introStatus === "playing" ? <Volume2 size={21} aria-hidden="true" /> : <VolumeX size={21} aria-hidden="true" />}
                <span className="welcome-music-copy">
                  <strong>Зимняя музыкальная заставка</strong>
                  <small>{introActionLabel}</small>
                </span>
                <span className="welcome-music-bars" aria-hidden="true"><i /><i /><i /><i /></span>
              </button>
            </div>
            <DialogClose asChild>
              <button type="button" className="primary-button welcome-button" onClick={stopIntro}>
                В игру!
                <ArrowRight size={21} aria-hidden="true" />
              </button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>

      {loadingSavedGame ? (
        <main className="center-state" role="status">
          <span className="spinner light" aria-hidden="true" />
          <p>Достаём вашу игру из сугроба…</p>
        </main>
      ) : !game ? (
        <main className="start-layout page-enter">
          <section className="start-copy">
            <div className="season-tag"><Sparkles size={16} aria-hidden="true" /> Новогодняя командная игра</div>
            <h1>Угадай<br /><span>коллегу</span></h1>
            <p>Узнаёте команду не только по переписке? Проверим. Один портрет, одно имя — и немного зимнего волшебства.</p>
            <div className="start-hint"><Snowflake size={20} aria-hidden="true" /><span>Верный ответ — снежинка.<br />{" "}Ошибка — шишка.</span></div>
          </section>

          <section className="paper-panel start-panel" aria-labelledby="start-title">
            <span className="panel-step">Начнём знакомство</span>
            <h2 id="start-title">Как вас зовут?</h2>
            <p>Регистрация не нужна. Сохраним имя, прогресс и результат.</p>
            <form onSubmit={handleStart} noValidate>
              <div className="input-with-icon floating-field">
                <UserRound size={20} aria-hidden="true" />
                <input
                  id="player-name"
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => { setName(event.target.value); setFormError(""); setNoPhotos(false); }}
                  placeholder=" "
                  maxLength={120}
                  aria-describedby={formError ? "start-error" : "name-help"}
                />
                <label htmlFor="player-name">Имя и фамилия</label>
              </div>
              <span id="name-help" className="field-help">Можно вводить без учёта регистра и лишних пробелов.</span>

              <fieldset className="region-fieldset" aria-describedby="region-help">
                <legend><MapPin size={16} aria-hidden="true" /> Ваш регион</legend>
                <div className="region-options">
                  {REGIONS.map((item) => (
                    <label key={item} className={`region-option ${region === item ? "is-selected" : ""}`}>
                      <input
                        className="sr-only"
                        type="radio"
                        name="region"
                        value={item}
                        checked={region === item}
                        onChange={() => { setRegion(item); setFormError(""); setNoPhotos(false); }}
                        disabled={startMutation.isPending}
                      />
                      {REGION_LABELS[item]}
                    </label>
                  ))}
                </div>
                <span id="region-help" className="field-help">Покажем фотографии коллег только из этого региона.</span>
              </fieldset>

              {lookupQuery.isFetching && region && debouncedName.trim().length >= 2 && <div className="past-result muted-loading">Ищем прошлый результат…</div>}
              {pastResult && (
                <div className="past-result" role="status">
                  <strong>{pastResult.hasActiveGame ? "У вас есть незавершённая игра" : pastResult.lastResult ? "С возвращением!" : "Имя сохранено"}</strong>
                  {pastResult.lastResult ? (
                    <span>Прошлый результат: {pastResult.lastResult.snowflakes} {plural(pastResult.lastResult.snowflakes, "снежинка", "снежинки", "снежинок")} и {pastResult.lastResult.pinecones} {plural(pastResult.lastResult.pinecones, "шишка", "шишки", "шишек")} из {pastResult.lastResult.total}.</span>
                  ) : (
                    <span>{pastResult.hasActiveGame ? "Начните — продолжим с текущей фотографии." : "Прошлых завершённых игр пока нет."}</span>
                  )}
                </div>
              )}
              {noPhotos && (
                <div className="form-message" role="alert">В регионе «{region ? REGION_LABELS[region] : ""}» пока нет фотографий. Организатор может добавить их <a href="/admin">в админке</a>.</div>
              )}
              {formError && <div className="form-message" id="start-error" role="alert">{formError}</div>}
              <button className="primary-button big-button" type="submit" disabled={startMutation.isPending}>
                {startMutation.isPending ? <LoaderCircle className="spin" size={22} /> : <Snowflake size={22} />}
                {startMutation.isPending ? "Готовим фотографии…" : "Начать игру"}
                {!startMutation.isPending && <ArrowRight size={22} />}
              </button>
            </form>
            <Link to="/hall-of-fame" className="hall-of-fame-link">
              <Trophy size={21} aria-hidden="true" />
              <span><strong>Зал зимней славы</strong><small>Посмотреть рейтинг без игры</small></span>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </section>
        </main>
      ) : game.status === "in_progress" && game.currentPhoto ? (
        <main className="game-main page-enter">
          <div className="game-topline">
            <div className="game-context">
              <div className="player-meta">
                <span className="player-greeting">Играет {game.playerName}</span>
                {game.region && <span className="region-badge"><MapPin size={14} aria-hidden="true" /> {REGION_LABELS[game.region]}</span>}
              </div>
              <div className="game-progress-copy">Фотография {Math.min(game.currentIndex + 1, game.total)} из {game.total}</div>
            </div>
            <GameTimer startedAt={game.startedAt} />
            <div className="score-group" aria-live="polite">
              <ScoreBadge type="snow" value={game.snowflakes} />
              <ScoreBadge type="pine" value={game.pinecones} />
            </div>
          </div>
          <div className="progress-track" aria-hidden="true"><span style={{ width: `${(game.currentIndex / game.total) * 100}%` }} /></div>
          <div className="round-lights" aria-hidden="true">
            {Array.from({ length: game.total }, (_, index) => (
              <span key={index} className={index < game.currentIndex ? "is-done" : index === game.currentIndex ? "is-current" : ""} />
            ))}
          </div>

          <div className="game-layout">
            <section className="photo-stage" aria-label="Фотография коллеги">
              <span className="photo-tape" aria-hidden="true" />
              {!imageReady && !imageFailed && <div className="photo-loading"><span className="spinner light" /><span>Проявляем фото…</span></div>}
              {imageFailed ? (
                <div className="photo-loading" role="alert">Не удалось открыть фото. Проверьте соединение и обновите страницу.</div>
              ) : (
                <img
                  key={game.currentPhoto.id}
                  src={game.currentPhoto.url}
                  alt="Коллега, которого нужно узнать"
                  className={imageReady ? "employee-photo is-ready" : "employee-photo"}
                  onLoad={() => setImageReady(true)}
                  onError={() => setImageFailed(true)}
                />
              )}
              <span className="photo-caption">Кто в кадре?</span>
            </section>

            <section className="answer-section" aria-labelledby="answer-title">
              <span className="panel-step">Ваш вариант</span>
              <h1 id="answer-title">Кто этот<br />замечательный человек?</h1>
              <p>Введи фамилию коллеги, желательно - без ошибок (:</p>
              <form onSubmit={handleAnswer} noValidate>
                <label htmlFor="colleague-name" className="sr-only">Фамилия коллеги</label>
                <input
                  id="colleague-name"
                  value={answer}
                  onChange={(event) => { setAnswer(event.target.value); setAnswerError(""); }}
                  placeholder="Например, Петров"
                  autoComplete="off"
                  maxLength={120}
                  autoFocus
                  disabled={answerMutation.isPending}
                />
                {answerError && <div className="form-message" role="alert">{answerError}</div>}
                <button className="primary-button big-button" type="submit" disabled={answerMutation.isPending || !answer.trim()}>
                  {answerMutation.isPending ? <LoaderCircle className="spin" size={22} /> : <Sparkles size={22} />}
                  {answerMutation.isPending ? "Проверяем…" : "Ответить"}
                  {!answerMutation.isPending && <ArrowRight size={22} />}
                </button>
              </form>
              <button type="button" className="text-button" onClick={changePlayer}>Сменить игрока</button>
            </section>
          </div>
        </main>
      ) : (
        <main className="result-main page-enter">
          <section className="result-hero">
            <div>
              <div className="season-tag"><Sparkles size={16} /> Снежный финиш</div>
              <h1>Игра<br /><span>окончена!</span></h1>
              <p>{game.playerName}, пусть в новом году будет столько же поводов для радости, сколько снежинок в зимнем небе!</p>
            </div>
            <div className="result-score" aria-label="Итоговый результат">
              <ScoreBadge type="snow" value={game.snowflakes} />
              <ScoreBadge type="pine" value={game.pinecones} />
              <span>Всего фотографий: {game.total}</span>
            </div>
          </section>

          <section className="leaderboard-section" aria-labelledby="leaderboard-title">
            <div className="section-heading">
              <div><span className="panel-step">Рейтинг команды</span><h2 id="leaderboard-title">Зал зимней славы</h2></div>
              <button type="button" className="secondary-button" onClick={() => game.region && startMutation.mutate({ name: game.playerName, region: game.region })} disabled={startMutation.isPending || !game.region}>
                <RotateCcw size={18} /> Сыграть ещё раз
              </button>
            </div>
            {formError && <div className="form-message light-message" role="alert">{formError}</div>}
            <Leaderboard entries={leaderboardQuery.data} loading={leaderboardQuery.isLoading} highlightName={game.playerName} />
            <button type="button" className="text-button result-change" onClick={changePlayer}>Играть другим именем</button>
          </section>
        </main>
      )}

      {startCelebration > 0 && (
        <div key={startCelebration} className="start-confetti" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => <Snowflake key={index} size={index % 3 === 0 ? 22 : 15} />)}
        </div>
      )}

      {feedback && (
        <div key={feedback.id} className={`answer-feedback ${feedback.correct ? "feedback-correct" : "feedback-wrong"}`} role="status" aria-live="assertive">
          {feedback.correct && (
            <div className="feedback-confetti" aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => <Snowflake key={index} size={12 + (index % 3) * 4} />)}
            </div>
          )}
          <span className="feedback-icon" aria-hidden="true">{feedback.correct ? <Snowflake size={38} /> : <PineconeIcon size={38} />}</span>
          <div><strong>{feedback.correct ? "Верно! +1 снежинка" : "+1 шишка"}</strong><span>{feedback.correct ? "Отличная память на лица." : `Правильный ответ: ${feedback.expectedName}. Следующее фото!`}</span></div>
        </div>
      )}
    </div>
  );
}
