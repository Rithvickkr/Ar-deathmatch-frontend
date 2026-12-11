"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { PoseTracker } from "@/hooks/usePoseTracker";
import { coverTransform, type Point, type ShotAnalysis } from "@/lib/hitDetection";

interface Props {
  tracker: PoseTracker;
  aimRadius: number;
  /** Must include a position (`relative` or `absolute …`) and a size. */
  className?: string;
  showCrosshair?: boolean;
  /** Called every frame with the current analysis (for HUD hints). */
  onAnalysis?: (a: ShotAnalysis | null) => void;
  children?: React.ReactNode;
}

const ZONE_TEXT = { head: "HEAD", body: "BODY", legs: "LEGS" } as const;

/**
 * Shows the tracker's camera feed (the same <video> element is moved between
 * the waiting room preview and the full-screen arena, so the stream never
 * restarts) and draws the aim circle + tracked body on top of it.
 */
export default function CameraView({ tracker, aimRadius, className = "", showCrosshair = true, onAnalysis, children }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const aimRef = useRef(aimRadius);
  const onAnalysisRef = useRef(onAnalysis);
  aimRef.current = aimRadius;
  onAnalysisRef.current = onAnalysis;

  const { video, setView, analyze } = tracker;

  // Attach the shared video element.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || !video) return;
    container.prepend(video);
    void video.play().catch(() => {});
  }, [video]);

  // Report our size so hit tests use this view's geometry.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const update = () => setView(container.clientWidth, container.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(container);
    return () => ro.disconnect();
  }, [setView]);

  // Overlay drawing loop.
  useEffect(() => {
    let raf = 0;
    // Canvas can't resolve CSS variables, so read the loaded font family once.
    const fontFamily =
      getComputedStyle(document.documentElement).getPropertyValue("--font-orbitron-face").trim() || "monospace";
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const analysis = analyze(aimRef.current);
      onAnalysisRef.current?.(analysis);
      if (!analysis || !video) return;

      const t = coverTransform({ videoWidth: video.videoWidth, videoHeight: video.videoHeight, viewWidth: w, viewHeight: h });
      const toView = (p: Point): Point => ({ x: p.x * t.scale + t.offsetX, y: p.y * t.scale + t.offsetY });
      const s = analysis.shapes;
      const lockColor = "rgba(248,113,113,0.9)";
      const idleColor = "rgba(74,222,128,0.55)";

      if (s) {
        ctx.lineWidth = 2;
        if (s.torso) {
          const pts = s.torso.poly.map(toView);
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.closePath();
          ctx.strokeStyle = analysis.zone === "body" ? lockColor : idleColor;
          ctx.fillStyle = analysis.zone === "body" ? "rgba(248,113,113,0.2)" : "rgba(74,222,128,0.06)";
          ctx.fill();
          ctx.stroke();
        }
        for (const limb of s.limbs) {
          const a = toView(limb.a);
          const b = toView(limb.b);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineCap = "round";
          ctx.lineWidth = Math.max(2, limb.r * t.scale * 2);
          ctx.strokeStyle = analysis.zone === limb.zone ? "rgba(248,113,113,0.35)" : "rgba(74,222,128,0.12)";
          ctx.stroke();
        }
        if (s.head) {
          const c = toView(s.head.c);
          ctx.beginPath();
          ctx.arc(c.x, c.y, s.head.r * t.scale, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.strokeStyle = analysis.zone === "head" ? lockColor : idleColor;
          ctx.fillStyle = analysis.zone === "head" ? "rgba(248,113,113,0.25)" : "rgba(74,222,128,0.06)";
          ctx.fill();
          ctx.stroke();
        }
      }

      if (showCrosshair) {
        const c = toView(analysis.aim);
        const r = analysis.aim.r * t.scale;
        const locked = analysis.zone !== null;
        const color = locked ? "#f87171" : "#ffffff";
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.8)";
        ctx.shadowBlur = 4;
        ctx.strokeStyle = color;
        ctx.lineWidth = locked ? 3 : 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.stroke();
        const gap = Math.max(4, r * 0.35);
        const len = Math.max(10, r * 0.6);
        ctx.beginPath();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          ctx.moveTo(c.x + dx * (r + gap * 0.3), c.y + dy * (r + gap * 0.3));
          ctx.lineTo(c.x + dx * (r + len), c.y + dy * (r + len));
        }
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 2, 0, Math.PI * 2);
        ctx.fill();
        if (locked) {
          ctx.font = `700 13px ${fontFamily}, monospace`;
          ctx.textAlign = "center";
          const label = `${ZONE_TEXT[analysis.zone!]}${analysis.far ? " · FAR" : ""}`;
          ctx.fillText(label, c.x, c.y + r + len + 16);
        }
        ctx.restore();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [analyze, video, showCrosshair]);

  return (
    <div ref={containerRef} className={`overflow-hidden bg-black ${className || "relative"}`}>
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {children}
    </div>
  );
}
