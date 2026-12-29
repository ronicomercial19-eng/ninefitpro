import { ModalityArt } from '@/components/9fit/ModalityArt';

/** Palco de cada modalidade dentro da aba Treino. O back-end entra pelo contrato ModalitySession. */
export interface ModalitySession { title: string; big: string; unit: string; steps: [string, string][] }
type Layout = 'anel' | 'placar' | 'trilha' | 'lista';
interface Theme { name: string; bg: string; ink: string; accent: string; radius: number; layout: Layout; voice: string; sample: ModalitySession }

const s = (title: string, big: string, unit: string, ...steps: [string, string][]): ModalitySession => ({ title, big, unit, steps });
const t = (name: string, bg: string, ink: string, accent: string, radius: number, layout: Layout, voice: string, sample: ModalitySession): Theme => ({ name, bg, ink, accent, radius, layout, voice, sample });

export const MODALITIES: Record<string, Theme> = {
  pilates: t('Pilates', '#FBFCFF', '#14214D', '#1F3FBF', 0, 'lista', 'Pelve neutra. Solte o ar.', s('Reformer', '6/10', 'repetições', ['Footwork', '3 molas'], ['Hundred', '2 molas'], ['Short spine', '2 molas'])),
  yoga: t('Yoga', '#1D1230', '#F7E6D4', '#F2C9A0', 999, 'anel', 'Solta o ar, devagar.', s('Guerreiro II', '24', 'segundos', ['A seguir', 'Triângulo'])),
  longevidade: t('Longevidade', '#F6EEDC', '#20301F', '#2F5D3A', 24, 'lista', 'Com calma. Apoie a mão.', s('Hoje é para fazer isto', '3', 'tarefas', ['Levantar da cadeira', '8 vezes'], ['Ficar em um pé', '15 segundos'], ['Subir o degrau', '2 × 6'])),
  boxe: t('Boxe', '#0D0607', '#FFFFFF', '#FF3B46', 0, 'anel', 'VAI. JAB, DIRETO, CRUZADO.', s('Round 3 de 9', '2:14', 'trabalho', ['Pausa', '1:00'])),
  muay_thai: t('Muay thai', '#140A08', '#FFF6EC', '#FFB23E', 0, 'placar', 'CLINCH. SOBE O JOELHO.', s('Round 6 de 10', '3:00', 'clinch', ['Chutes', '80'], ['Joelhadas', '17'])),
  jiu_jitsu: t('Jiu-jitsu', '#070B18', '#FFFFFF', '#5C8DFF', 0, 'placar', 'PASSA. PRESSÃO NO QUADRIL.', s('Rola 3', '04:12', 'passagem de guarda', ['Passagens', '2'], ['Raspagens', '1'])),
  cross_training: t('Cross training', '#090909', '#FFFFFF', '#FFD60A', 0, 'placar', 'Conta cada round.', s('AMRAP 12', '08:42', 'restantes', ['Thruster', '10'], ['Burpee', '12'], ['Box jump', '15'])),
  calistenia: t('Calistenia', '#DCDAD3', '#1C1D1A', '#1C1D1A', 0, 'trilha', 'Trava o core.', s('Planche', '12', 'segundos', ['Planche lean', 'feito'], ['Tuck planche', 'hoje'], ['Advanced tuck', 'depois'])),
  triatlo: t('Triatlo', '#04121C', '#EEF9FF', '#43D9F0', 14, 'trilha', 'Guarda perna para a corrida.', s('Brick', '40', 'km de bike', ['Natação', '1.500 m'], ['Bike', 'agora'], ['Corrida', '6 km'])),
  corrida: t('Corrida', '#06110E', '#EFFDF6', '#4DF0A0', 6, 'placar', 'Segura o pace.', s('Tiro 4 de 6', '4:38', 'min/km', ['Distância', '5,2 km'], ['Frequência', '162 bpm'])),
  caminhada: t('Caminhada', '#F1F3E8', '#1F2A1F', '#2F6B3A', 26, 'anel', 'Passo firme.', s('Trilha leve', '3.482', 'passos', ['Semana', '96 de 150 min'])),
  hibrido: t('Híbrido', '#0C1014', '#F1F5F9', '#F5C451', 14, 'trilha', 'Força primeiro. Depois, gira.', s('Força + Z2', '2', 'blocos', ['Força', '40 min'], ['Transição', '5 min'], ['Bike Z2', '25 min'])),
  funcional: t('Funcional', '#101010', '#FFFFFF', '#FF8A4C', 14, 'placar', 'Troca rápido, sem perder a forma.', s('Circuito 2 de 4', '0:40', 'trabalho', ['Pausa', '0:20'], ['Estações', '6'])),
  hyrox: t('Hyrox', '#111111', '#FFFFFF', '#E8FF47', 0, 'trilha', 'Ritmo constante até a estação.', s('Estação 2 de 8', '1 km', 'corrida', ['SkiErg', 'feito'], ['Trenó empurrar', 'agora'], ['Trenó puxar', 'depois'])),
  ciclismo: t('Ciclismo', '#07101C', '#EEF4FF', '#6EA8FF', 26, 'anel', 'Cadência firme.', s('Zona 2', '88', 'rpm', ['Tempo', '45 min'], ['Distância', '20 km'])),
  natacao: t('Natação', '#EAF7FA', '#0A2E3D', '#0B6E8A', 26, 'lista', 'Alonga a braçada.', s('Série principal', '8×100', 'metros', ['Aquecimento', '300 m'], ['Pausa', '20 s'], ['Soltura', '200 m'])),
};

export function ModalityStage({ modality, session }: { modality: string; session?: ModalitySession }) {
  const m = MODALITIES[modality];
  if (!m) return null;
  const card = { border: `1.5px solid ${m.accent}`, borderRadius: Math.min(m.radius, 24) };
  return (
    <section aria-label={m.name} className="mt-4 p-5" style={{ background: m.bg, color: m.ink, borderRadius: Math.min(m.radius, 24) }}>
      <p className="text-xs uppercase tracking-widest" style={{ color: m.accent }}>{m.name}</p>
      <ModalityArt modality={modality} />
      {!session ? <p className="py-10 text-center">Seu professor ainda não publicou um treino aqui.</p> : <>
        <h2 className="text-3xl font-bold">{session.title}</h2>
        <p className="font-semibold" style={{ color: m.accent }}>{m.voice}</p>
        <div className={m.layout === 'anel' ? 'mx-auto my-6 flex h-56 w-56 flex-col items-center justify-center rounded-full' : 'my-5 py-4 text-center'}
          style={m.layout === 'anel' ? { border: `10px solid ${m.accent}` } : m.layout === 'placar' ? { borderTop: `6px solid ${m.accent}`, borderBottom: `6px solid ${m.accent}` } : undefined}>
          <span className="block text-7xl font-extrabold leading-none">{session.big}</span>
          <span className="text-sm">{session.unit}</span>
        </div>
        <ul className={m.layout === 'placar' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
          {session.steps.map(([name, value], i) => (
            <li key={name} className="flex justify-between gap-3 p-3" style={{ ...card, marginLeft: m.layout === 'trilha' ? i * 24 : 0 }}>
              <span>{name}</span><strong>{value}</strong>
            </li>
          ))}
        </ul>
      </>}
    </section>
  );
}
