import { useEffect, useRef } from "react";
import { Snowflake } from "lucide-react";
import { Link } from "react-router";

type SnowParticle = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  drift: number;
  phase: number;
  alpha: number;
};

export function WinterScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let frameId = 0;
    let particles: SnowParticle[] = [];

    function draw(advance: boolean) {
      context!.setTransform(canvas!.width / width, 0, 0, canvas!.height / height, 0, 0);
      context!.clearRect(0, 0, width, height);
      for (const particle of particles) {
        if (advance) {
          particle.phase += 0.008;
          particle.y += particle.speed;
          particle.x += Math.sin(particle.phase) * particle.drift;
          if (particle.y > height + 12) {
            particle.y = -12;
            particle.x = Math.random() * width;
          }
          if (particle.x < -12) particle.x = width + 12;
          if (particle.x > width + 12) particle.x = -12;
        }
        context!.beginPath();
        context!.fillStyle = `rgba(255, 255, 255, ${particle.alpha})`;
        context!.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context!.fill();
      }
    }

    function animate() {
      draw(true);
      frameId = window.requestAnimationFrame(animate);
    }

    function start() {
      window.cancelAnimationFrame(frameId);
      if (motionQuery.matches) draw(false);
      else animate();
    }

    function resize() {
      const bounds = canvas!.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      const count = Math.min(52, Math.max(24, Math.floor(width / 28)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.7 + Math.random() * 1.8,
        speed: 0.18 + Math.random() * 0.55,
        drift: 0.04 + Math.random() * 0.16,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.18 + Math.random() * 0.5,
      }));
      start();
    }

    resize();
    window.addEventListener("resize", resize);
    motionQuery.addEventListener("change", start);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", start);
    };
  }, []);

  return (
    <div className="winter-scene" aria-hidden="true">
      <div className="aurora">
        <span className="aurora-cyan" />
        <span className="aurora-amber" />
        <span className="aurora-berry" />
      </div>
      <div className="winter-grain" />
      <canvas ref={canvasRef} className="snow-canvas" />
      <svg className="garland" viewBox="0 0 1440 110" preserveAspectRatio="none">
        <path d="M-20 16 Q180 105 360 34 T720 34 T1080 34 T1460 20" className="garland-wire" />
        {[
          [90, 55], [220, 69], [355, 35], [505, 68], [650, 58], [790, 61], [935, 65], [1080, 35], [1225, 65], [1370, 48],
        ].map(([cx, cy], index) => (
          <g key={index} className={`garland-bulb bulb-${(index % 3) + 1}`}>
            <line x1={cx} y1={cy - 9} x2={cx} y2={cy} />
            <circle cx={cx} cy={cy + 7} r="5" />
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
