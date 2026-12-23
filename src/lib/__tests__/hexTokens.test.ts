import { strict as assert } from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";

// Item 2.7 (lote 4): cor literal em hex fora dos arquivos de token é regressão.
// Componente usa token existente (preto/gelo/laranja/muted e semânticos):
// classe Tailwind (bg-primary, text-muted-foreground, bg-card...) ou
// hsl(var(--token)) em style/CSS. Paleta não é redefinida aqui.
//
// Exceções justificadas — contextos que NÃO resolvem var():
const EXCEPTIONS: Record<string, string> = {
  // arquivos que definem os tokens
  "src/index.css": "define os tokens",
  "src/styles/brand-nine.css": "define tokens de marca",
  "src/styles/orange-palette.css": "define a paleta laranja",
  "src/styles/experience-theme.css": "define tokens de tema",
  // captura/exportação de imagem: html2canvas não resolve hsl(var(--token))
  "src/components/9fit/AchievementShareSheet.tsx": "html2canvas, hex fixo documentado no arquivo",
  "src/components/9fit/ShareableCard.tsx": "html2canvas",
  "src/components/9fit/RunShareCard.tsx": "html2canvas",
  "src/hooks/useShareEvent.ts": "html2canvas backgroundColor",
  "src/pages/9fit/Collections.tsx": "html2canvas + accent_color vindo do banco",
  "src/pages/9fit/Move.tsx": "Google Maps stroke/fillColor + html2canvas (linhas comentadas)",
  // APIs que exigem hex literal
  "src/services/recordTimelineMedia.ts": "canvas 2d fillStyle não resolve var()",
  "src/services/googleMapsLoader.ts": "Google Maps styler color exige hex",
  "src/utils/capacitor.ts": "StatusBar nativa exige hex",
  "src/components/9fit/WeeklyRadar3D.tsx": "three.js/WebGL não resolve var()",
  // brand de terceiro
  "src/components/9fit/RonCalendarModal.tsx": "cores oficiais do logo Google",
  "src/pages/Auth.tsx": "cores oficiais do logo Google (googleMark)",
};

const HEX = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b/;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

test("sem hex hardcoded fora de tokens e exceções justificadas (2.7)", () => {
  const root = process.cwd();
  const offenders: string[] = [];
  for (const file of walk(join(root, "src"))) {
    if (!/\.(tsx|ts|css)$/.test(file)) continue;
    const rel = relative(root, file).split(sep).join("/");
    if (rel in EXCEPTIONS) continue;
    if (/\.test\./.test(rel) || rel.includes("__tests__")) continue;
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        if (!/^\s*(?:\/\/|\*)/.test(line) && HEX.test(line)) offenders.push(`${rel}:${index + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(
    offenders,
    [],
    `hex literal fora de token — troque por token existente ou justifique a exceção:\n${offenders.join("\n")}`,
  );
});

test("Hub sem emoji e sem Sparkles/Brain repetido (2.9)", () => {
  const root = process.cwd();
  const hubFiles = [
    "src/components/9fit/HubCommandDeck.tsx",
    "src/components/9fit/HubRonCard.tsx",
    "src/components/9fit/EcosystemGrid.tsx",
    "src/components/9fit/HubRhythmCharts.tsx",
    "src/components/9fit/HubSequentialCarousel.tsx",
  ];
  for (const rel of hubFiles) {
    const text = readFileSync(join(root, rel), "utf8");
    assert.equal(/[\u{1F000}-\u{1FAFF}]/u.test(text), false, `${rel} ainda tem emoji`);
    assert.equal(/\bSparkles\b/.test(text), false, `${rel} ainda usa Sparkles genérico`);
  }
  // Brain é só o RON: EcosystemGrid (módulo ron), HubCommandDeck e HubRonCard
  // (perguntar ao RON). Nexus = Waypoints, Mente = Leaf, Elite = HeartPulse.
  const ecosystem = readFileSync(join(root, "src/components/9fit/EcosystemGrid.tsx"), "utf8");
  assert.equal((ecosystem.match(/icon: Brain/g) ?? []).length, 1);
  assert.match(ecosystem, /nexus: \{\s*\n\s*icon: Waypoints/);
});
