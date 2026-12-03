import { Snowflake } from "lucide-react";
import { Link } from "react-router";

const flakes = [
  [4, 0, 11, 18],
  [12, 4, 14, 12],
  [21, 1, 9, 22],
  [31, 6, 13, 15],
  [40, 2, 10, 18],
  [49, 8, 15, 12],
  [58, 3, 11, 20],
  [66, 7, 14, 16],
  [75, 0, 10, 22],
  [83, 5, 12, 14],
  [91, 2, 16, 18],
  [97, 9, 13, 12],
];

export function WinterScene() {
  return (
    <div className="winter-scene" aria-hidden="true">
      <div className="snowflakes">
        {flakes.map(([left, delay, duration, size], index) => (
          <span
            className="snowflake"
            key={index}
            style={{ left: `${left}%`, animationDelay: `-${delay}s`, animationDuration: `${duration * 0.6}s` }}
          >
            <span
              className="snowflake-inner"
              style={{ animationDelay: `-${delay * 0.7}s`, animationDuration: `${duration}s`, fontSize: `${size}px` }}
            >
              ❄
            </span>
          </span>
        ))}
      </div>
      <svg className="garland" viewBox="0 0 1440 110" preserveAspectRatio="none">
        <path d="M-20 16 Q180 105 360 34 T720 34 T1080 34 T1460 20" className="garland-wire" />
        {[
          [90, 55], [220, 69], [355, 35], [505, 68], [650, 58], [790, 61], [935, 65], [1080, 35], [1225, 65], [1370, 48],
        ].map(([cx, cy], index) => (
          <g key={index} className={`garland-bulb bulb-${(index % 3) + 1}`}>
            <line x1={cx} y1={cy - 9} x2={cx} y2={cy} />
            <circle cx={cx} cy={cy + 7} r="6" />
          </g>
        ))}
      </svg>
      <Snowflake className="scene-flake scene-flake-one" strokeWidth={0.7} />
      <Snowflake className="scene-flake scene-flake-two" strokeWidth={0.7} />
    </div>
  );
}

export function SiteHeader({ admin = false }: { admin?: boolean }) {
  return (
    <header className="site-header">
      <Link to="/" className="brand" aria-label="Угадай коллегу — на главную">
        <Snowflake size={26} aria-hidden="true" />
        <span>Угадай коллегу</span>
      </Link>
      <Link to={admin ? "/" : "/admin"} className="header-link">
        {admin ? "Вернуться к игре" : "Для организатора"}
      </Link>
    </header>
  );
}
