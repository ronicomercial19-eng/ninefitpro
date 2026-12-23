import React, { useEffect, useMemo, useState } from "react";
import { projectRoute } from "@/lib/projectRoute";
import type { MovePoint } from "@/lib/moveMetrics";

export function MoveRoutePreview({ path, url, totals }: {
  path: MovePoint[]; url: string | null; totals: string;
}) {
  const points = useMemo(() => projectRoute(path, 560, 260), [path]);
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!url || !points) return;
    const image = new Image();
    const stop = () => {
      image.onload = image.onerror = null;
      window.clearTimeout(timer);
    };
    const timer = window.setTimeout(stop, 5000);
    image.onload = () => { setLoaded(url); stop(); };
    image.onerror = stop;
    image.src = url;
    return stop;
  }, [url, points]);

  if (!points) return <p className="p-3 text-sm">Rota registrada — mapa indisponível agora · {totals}</p>;
  const start = points[0], end = points[points.length - 1];
  return (
    <div className="rounded-xl overflow-hidden border border-white/10 mb-2 bg-background">
      {url && loaded === url ? (
        <img src={url} alt="Mapa da rota" className="w-full h-auto" onError={() => setLoaded(null)} />
      ) : (
        <svg viewBox="-20 -20 600 300" role="img" aria-label="Trajeto da corrida com início e fim">
          <defs>
            <pattern id="move-grid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M30 0H0V30" fill="none" stroke="white" strokeOpacity=".1" />
            </pattern>
          </defs>
          <rect x="-20" y="-20" width="600" height="300" fill="url(#move-grid)" />
          <polyline points={points.map(p => p.x + "," + p.y).join(" ")}
            style={{ stroke: "hsl(var(--primary))" }} strokeWidth="5" strokeLinejoin="round" fill="none" />
          <circle cx={start.x} cy={start.y} r="10" style={{ fill: "hsl(var(--gray-400))" }}><title>Início</title></circle>
          <circle cx={end.x} cy={end.y} r="6" style={{ fill: "hsl(var(--foreground))" }}><title>Fim</title></circle>
        </svg>
      )}
    </div>
  );
}
