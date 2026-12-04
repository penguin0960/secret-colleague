import { ArrowLeft, Snowflake } from "lucide-react";
import { Link } from "react-router";
import { WinterScene } from "@/components/WinterScene";

export default function NotFound() {
  return (
    <div className="app-shell">
      <WinterScene />
      <main className="center-state not-found">
        <Snowflake size={48} />
        <span className="panel-step">Ошибка 404</span>
        <h1>Эта страница<br />заметена снегом</h1>
        <p>Вернитесь к игре — там всё на своих местах.</p>
        <Link to="/" className="primary-button"><ArrowLeft size={20} /> На главную</Link>
      </main>
    </div>
  );
}
