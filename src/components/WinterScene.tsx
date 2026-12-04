import { useEffect, useRef } from "react";
import { Heart, Snowflake } from "lucide-react";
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
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frameId = 0;

    function updateParallax() {
      frameId = 0;
      const offset = motionQuery.matches ? 0 : Math.min(window.scrollY * 0.06, 36);
      scene!.style.setProperty("--parallax-offset", `${offset}px`);
    }

    function requestParallaxUpdate() {
      if (!frameId) frameId = window.requestAnimationFrame(updateParallax);
    }

    function handleMotionChange() {
      window.cancelAnimationFrame(frameId);
      frameId = 0;
      updateParallax();
    }

    updateParallax();
    window.addEventListener("scroll", requestParallaxUpdate, { passive: true });
    motionQuery.addEventListener("change", handleMotionChange);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", requestParallaxUpdate);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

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
          particle.phase += 0.006 + particle.radius * 0.001;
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
        context!.fillStyle = `rgba(214, 228, 255, ${particle.alpha})`;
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
      const count = width >= 1024 ? 150 : Math.min(120, Math.max(60, Math.floor(width / 4)));
      particles = Array.from({ length: count }, () => {
        const radius = 0.55 + Math.random() * 1.85;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          radius,
          speed: 0.1 + radius * 0.17 + Math.random() * 0.18,
          drift: 0.025 + Math.random() * 0.15,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.6 + Math.random() * 0.3,
        };
      });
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
    <div ref={sceneRef} className="winter-scene" aria-hidden="true">
      <div className="scene-base" />
      <div className="aurora">
        <span className="aurora-ice" />
        <span className="aurora-amber" />
        <span className="aurora-ice-secondary" />
      </div>
      <div className="depth-rings" />
      <div className="distant-landscape">
        <svg className="winter-horizon" viewBox="0 0 1440 320" preserveAspectRatio="none">
          <defs>
            <path id="winter-tree" d="M0 58 L18 32 L10 34 L25 7 L40 34 L32 32 L50 58 Z" />
          </defs>
          <path className="winter-mountains" d="M0 214 L135 96 L225 178 L360 54 L520 202 L680 92 L835 204 L1000 62 L1160 190 L1300 108 L1440 198 L1440 320 L0 320 Z" />
          <path className="winter-snow-ridge" d="M0 214 L135 96 L225 178 L360 54 L520 202 L680 92 L835 204 L1000 62 L1160 190 L1300 108 L1440 198" />
          <g className="winter-forest">
            <use href="#winter-tree" x="14" y="218" />
            <use href="#winter-tree" x="78" y="230" transform="scale(0.8)" />
            <use href="#winter-tree" x="160" y="213" transform="scale(1.15)" />
            <use href="#winter-tree" x="265" y="226" />
            <use href="#winter-tree" x="1110" y="218" transform="scale(1.1)" />
            <use href="#winter-tree" x="1200" y="230" transform="scale(0.82)" />
            <use href="#winter-tree" x="1300" y="208" transform="scale(1.2)" />
            <use href="#winter-tree" x="1380" y="225" />
          </g>
          <path className="winter-roofs" d="M905 320 V254 L955 214 L1005 254 V320 Z M1025 320 V270 L1062 240 L1099 270 V320 Z" />
        </svg>
      </div>
      <Snowflake className="scene-flake scene-flake-one" strokeWidth={0.65} />
      <Snowflake className="scene-flake scene-flake-two" strokeWidth={0.65} />
      <Snowflake className="scene-flake scene-flake-three" strokeWidth={0.55} />
      <canvas ref={canvasRef} className="snow-canvas" />
      <div className="light-rays" />
      <div className="soft-glows" />
      <div className="winter-grain" />
      <div className="scene-vignette" />
    </div>
  );
}

export function SiteHeader({ admin = false }: { admin?: boolean }) {
  return (
    <header className="site-header">
      <Link to="/" className="brand" aria-label="Угадай коллегу — на главную">
        <Snowflake size={26} aria-hidden="true" />
        <span className="brand-copy">
          <span className="brand-title">Угадай коллегу</span>
          <span className="brand-signature">
            Создано HR-командой Mango Office с любовью
            <Heart aria-hidden="true" />
          </span>
        </span>
      </Link>
      <Link to={admin ? "/" : "/admin"} className="header-link">
        {admin ? "Вернуться к игре" : "Для организатора"}
      </Link>
    </header>
  );
}
