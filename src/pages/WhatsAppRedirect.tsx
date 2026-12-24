import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { trackFunnel } from "@/lib/funnelAnalytics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ArrowLeft, LogIn, MessageCircle } from "lucide-react";
import { DIAGNOSTICO_CHECKOUT_PATH, diagnosticoWhatsappUrl } from "@/lib/diagnosticoCta";

/**
 * Resultado do Diagnóstico (item 7.1): porta de venda do aluno.
 * Título e preço sempre visíveis, sem elemento decorativo por cima.
 * Compra é o CTA primário; WhatsApp é secundário e só aparece com
 * número real configurado (VITE_WHATSAPP_NUMBER) — sem número, o
 * secundário é o suporte, nunca um link morto ou placeholder.
 */
export default function WhatsAppRedirect() {
  const navigate = useNavigate();
  // Fim do Diagnóstico no funil (o questionário de 7 perguntas vive fora
  // deste repo; diagnostico_start entra quando a 1ª pergunta estiver aqui).
  useEffect(() => { trackFunnel("diagnostico_complete", "diagnostico"); }, []);
  const whatsappUrl = diagnosticoWhatsappUrl(import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined);
  return (
    <main className="min-h-screen bg-gradient-to-br from-background to-muted flex items-center justify-center p-4">
      <h1 className="sr-only">Diagnóstico concluído — Comprar 9FIT PRO</h1>
      <Card className="relative max-w-md w-full shadow-xl">
        <CardHeader className="relative z-10 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-primary mx-auto" aria-hidden="true" />
          <CardTitle className="text-2xl font-bold">Diagnóstico concluído!</CardTitle>
          <p className="text-muted-foreground">
            Sua indicação é o <strong>9FIT PRO</strong>: planejamento, registro de cargas e histórico de evolução no app.
          </p>
          <p className="text-3xl font-black" aria-label="Preço: 97 reais por mês de acesso">
            R$ 97<span className="text-base font-semibold text-muted-foreground">/mês de acesso</span>
          </p>
          <p className="text-xs text-muted-foreground">Pagamento único, sem renovação automática. Acesso liberado após a confirmação do pagamento.</p>
        </CardHeader>
        <CardContent className="relative z-10 space-y-4">
          <Button className="w-full min-h-12 gap-2" size="lg" onClick={() => { trackFunnel("buy_click", "diagnostico"); navigate(DIAGNOSTICO_CHECKOUT_PATH, { state: { origin: "diagnostico" } }); }}>
            Comprar 9FIT PRO — R$ 97
          </Button>
          {whatsappUrl ? (
            <Button asChild variant="outline" className="w-full min-h-12 gap-2">
              <a href={whatsappUrl} target="_blank" rel="noreferrer">
                <MessageCircle className="w-4 h-4" aria-hidden="true" /> Tirar dúvida no WhatsApp
              </a>
            </Button>
          ) : (
            <Button variant="outline" className="w-full min-h-12 gap-2" onClick={() => navigate("/suporte")}>
              <MessageCircle className="w-4 h-4" aria-hidden="true" /> Tirar dúvida antes de comprar
            </Button>
          )}
          <Button variant="ghost" className="w-full gap-2" onClick={() => navigate("/treinar#planos")}>
            Ver planos e benefícios
          </Button>
          <div className="space-y-2 pt-2">
            <p className="text-sm text-center text-muted-foreground">Você é professor?</p>
            <Button variant="ghost" className="w-full gap-2" onClick={() => navigate("/auth")}>
              <LogIn className="w-4 h-4" /> Entrar como professor
            </Button>
          </div>
          <Button variant="ghost" className="w-full gap-2" onClick={() => navigate("/")}>
            <ArrowLeft className="w-4 h-4" /> Voltar ao Início
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
