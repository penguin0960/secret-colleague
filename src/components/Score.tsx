import { Snowflake } from "lucide-react";

export function PineconeIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 5.5c5.8 0 9.5 5.2 9.5 11.2 0 6.2-4.5 10.8-9.5 10.8s-9.5-4.6-9.5-10.8C6.5 10.7 10.2 5.5 16 5.5Z" stroke="currentColor" strokeWidth="2" />
      <path d="m16 5.5-2.5-3M16 5.5l2.7-3M11 11.2l5 4 5-4M8.7 17l7.3 5.8 7.3-5.8M12 24.1l4 3.4 4-3.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ScoreBadge({ type, value, compact = false }: { type: "snow" | "pine"; value: number; compact?: boolean }) {
  const isSnow = type === "snow";
  return (
    <div className={`score-badge ${isSnow ? "score-snow" : "score-pine"} ${compact ? "score-compact" : ""}`} aria-label={`${isSnow ? "Снежинки" : "Шишки"}: ${value}`}>
      <span className="score-icon">{isSnow ? <Snowflake size={compact ? 20 : 24} /> : <PineconeIcon size={compact ? 20 : 24} />}</span>
      <span className="score-label">{isSnow ? "Снежинки" : "Шишки"}</span>
      <strong>{value}</strong>
    </div>
  );
}
