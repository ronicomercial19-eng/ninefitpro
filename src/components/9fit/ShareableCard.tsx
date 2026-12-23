import { useRef } from "react";
import { Share2, Loader2 } from "lucide-react";
import { useShareEvent, type ShareContentType } from "@/hooks/useShareEvent";

interface Props {
  contentType: ShareContentType;
  title: string;
  subtitle?: string;
  stat?: { label: string; value: string | number };
  /** Ignorado: accent é travado na identidade NINE (laranja estado, gelo número). */
  accent?: string;
}

const clip = (text: string | undefined, max: number) =>
  text && text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/**
 * Card visual de conquista para compartilhar.
 * Formato fixo 4:5 (feed), layout em coluna (sem elementos sobrepostos) e só recursos que o html2canvas
 * exporta fielmente: sem `filter: blur` nem `aspect-ratio` — o brilho é um radial-gradient e a proporção
 * vem de padding percentual. O que aparece na tela é o que sai na imagem.
 */
export function ShareableCard({ contentType, title, subtitle, stat }: Props) {
  const accent = "#E8571A";
  const champagne = "#C9A86A";
  const ref = useRef<HTMLDivElement>(null);
  const { share, sharing } = useShareEvent(contentType);

  const safeTitle = clip(title, 70) || "";
  const titleSize = safeTitle.length > 40 ? 24 : safeTitle.length > 22 ? 28 : 34;

  return (
    <div className="space-y-3">
      <div style={{ width: "100%", maxWidth: 360, margin: "0 auto" }}>
        <div
          ref={ref}
          style={{
            position: "relative",
            width: "100%",
            paddingBottom: "125%",
            borderRadius: 4,
            overflow: "hidden",
            color: "#090909",
            border: "1px solid rgba(9,9,9,0.15)",
            background: "#EFE9DC",
          }}
        >
          <span aria-hidden="true" style={{ position: "absolute", top: -70, right: -18, fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontSize: 300, lineHeight: 1, color: "transparent", WebkitTextStroke: "1px rgba(9,9,9,0.16)" }}>9</span>
          <div
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              padding: 24,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              textAlign: "left",
            }}
          >
            {/* Edição 01: eyebrow + edição, título serifado, número-herói,
                prova em hairline, rodapé "Segue." Premium sussurra. */}
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.22em", textTransform: "uppercase", color: accent }}>
                NINE / {clip(stat?.label, 24) || "Prova"}
              </span>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.22em", textTransform: "uppercase", color: champagne }}>
                Edição 01
              </span>
            </div>

            {/* Meio: conquista */}
            <div>
              <h2
                style={{
                  fontFamily: "Georgia, 'Times New Roman', serif",
                  fontWeight: 400,
                  fontStyle: "italic",
                  fontSize: titleSize,
                  lineHeight: 1.08,
                  letterSpacing: "-0.01em",
                  margin: 0,
                  wordBreak: "break-word",
                }}
              >
                {safeTitle}
              </h2>
            </div>

            {/* Base: número-herói, prova hairline e rodapé da edição */}
            <div>
              {stat && (
                <p style={{ margin: 0, color: "#090909", fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontWeight: 400, fontSize: 88, lineHeight: 1 }}>
                  {stat.value}
                </p>
              )}
              <div style={{ marginTop: 16, height: 3, background: "rgba(9,9,9,0.12)" }}>
                <div style={{ height: "100%", width: "100%", background: accent }} />
              </div>
              {subtitle && (
                <p style={{ margin: "18px 0 0", paddingTop: 12, borderTop: "1px solid rgba(9,9,9,0.15)", fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(9,9,9,0.6)" }}>
                  {clip(subtitle, 48)}
                </p>
              )}
              <div style={{ marginTop: 18, paddingTop: 12, borderTop: "1px solid rgba(9,9,9,0.15)", display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                <span style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontSize: 16, color: "#090909" }}>Segue.</span>
                <span style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontSize: 14, color: "rgba(9,9,9,0.7)" }}>
                  Rony Napoleão
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <button
        onClick={() => ref.current && share(ref.current, { label: title })}
        disabled={sharing}
        className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground font-bold py-3 disabled:opacity-50"
      >
        {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
        Compartilhar conquista
      </button>
    </div>
  );
}
