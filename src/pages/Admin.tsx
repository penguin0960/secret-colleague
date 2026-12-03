import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Images, LoaderCircle, LockKeyhole, LogOut, Trophy } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { ResultManager } from "@/components/admin/ResultManager";
import { SiteHeader, WinterScene } from "@/components/WinterScene";

export default function Admin() {
  const utils = trpc.useUtils();
  const sessionQuery = trpc.admin.session.useQuery();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<"photos" | "results">("photos");
  const authenticated = sessionQuery.data?.authenticated === true;
  const photosQuery = trpc.admin.photos.useQuery(undefined, { enabled: authenticated, refetchOnWindowFocus: false });

  const loginMutation = trpc.admin.login.useMutation({
    onSuccess: ({ authenticated: loggedIn }) => {
      utils.admin.session.setData(undefined, { authenticated: loggedIn });
      setPassword("");
      setLoginError("");
    },
    onError: (error) => setLoginError(error.message),
  });
  const logoutMutation = trpc.admin.logout.useMutation({
    onSuccess: async () => {
      utils.admin.session.setData(undefined, { authenticated: false });
      await Promise.all([utils.admin.photos.reset(), utils.admin.results.reset()]);
    },
  });

  function handleLogin(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setLoginError("Введите пароль администратора");
      return;
    }
    loginMutation.mutate({ password });
  }

  return (
    <div className="app-shell admin-shell">
      <WinterScene />
      <SiteHeader admin />
      {sessionQuery.isLoading ? (
        <main className="center-state" role="status"><span className="spinner light" /><p>Проверяем доступ…</p></main>
      ) : !authenticated ? (
        <main className="admin-login-layout page-enter">
          <section className="admin-login-copy">
            <span className="season-tag"><LockKeyhole size={16} /> Только для организатора</span>
            <h1>Пульт<br /><span>зимнего волшебства</span></h1>
            <p>Добавляйте коллег, следите за фотографиями и поддерживайте порядок в Зале зимней славы.</p>
          </section>
          <section className="paper-panel admin-login-panel">
            <span className="panel-step">Защищённый вход</span>
            <h2>Пароль администратора</h2>
            <p>После входа доступ сохранится в этом браузере на 8 часов.</p>
            <form onSubmit={handleLogin} noValidate>
              <label htmlFor="admin-password">Пароль</label>
              <div className="password-field">
                <input id="admin-password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => { setPassword(event.target.value); setLoginError(""); }} autoComplete="current-password" autoFocus />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
              </div>
              {loginError && <div className="form-message" role="alert">{loginError}</div>}
              <button type="submit" className="primary-button big-button" disabled={loginMutation.isPending}>
                {loginMutation.isPending ? <LoaderCircle className="spin" size={21} /> : <LockKeyhole size={21} />}
                {loginMutation.isPending ? "Проверяем…" : "Войти в админку"}
              </button>
            </form>
          </section>
        </main>
      ) : (
        <main className="admin-main page-enter">
          <div className="admin-heading">
            <div><span className="season-tag">Панель организатора</span><h1>Новогодняя мастерская</h1><p>Управление фотографиями, играми и рейтингом.</p></div>
            <div className="admin-heading-actions">
              <div className="photo-counter"><Images size={22} /><span>Фотографий в базе</span><strong>{photosQuery.data?.length ?? "—"}<small>/200</small></strong></div>
              <button type="button" className="secondary-button" onClick={() => logoutMutation.mutate()} disabled={logoutMutation.isPending}><LogOut size={18} /> Выйти</button>
            </div>
          </div>

          <div className="admin-tabs" role="tablist" aria-label="Разделы админки">
            <button type="button" role="tab" aria-selected={tab === "photos"} aria-controls="photos-panel" id="photos-tab" className={tab === "photos" ? "active" : ""} onClick={() => setTab("photos")}><Images size={19} /> Фотографии</button>
            <button type="button" role="tab" aria-selected={tab === "results"} aria-controls="results-panel" id="results-tab" className={tab === "results" ? "active" : ""} onClick={() => setTab("results")}><Trophy size={19} /> Игроки и результаты</button>
          </div>

          <div className="admin-workspace">
            {tab === "photos" ? <div role="tabpanel" id="photos-panel" aria-labelledby="photos-tab"><PhotoManager /></div> : <div role="tabpanel" id="results-panel" aria-labelledby="results-tab"><ResultManager /></div>}
          </div>
        </main>
      )}
    </div>
  );
}
