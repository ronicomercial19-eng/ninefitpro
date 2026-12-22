import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ArrowLeft, LogIn } from "lucide-react";

/** Resultado do Diagnóstico: porta de venda do aluno. Título e preço sempre visíveis, sem elemento decorativo por cima. */
export default function WhatsAppRedirect() {
  const navigate = useNavigate();
  return (
    <main className="min-h-screen bg-gradient-to-br from-background to-muted flex items-center justify-center p-4">
      <h1 className="sr-only">Diagnóstico concluído — Comprar 9FIT PRO</h1>
      <Card className="max-w-md w-full shadow-xl">
        <CardHeader className="text-center space-y-2">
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
        <CardContent className="space-y-4">
          <Button className="w-full gap-2" size="lg" onClick={() => { try { sessionStorage.setItem("9fit:diagnostico-resultado", "1"); } catch { /* resultado continua acessível pela rota */ } navigate("/9fit/checkout/basic"); }}>
            Comprar 9FIT PRO — R$ 97
          </Button>
          <Button variant="outline" className="w-full gap-2" onClick={() => navigate("/treinar#planos")}>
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
