import { CoachStudentPanel } from "./CoachStudentPanel";
import { CoachStudentNotes } from "./CoachStudentNotes";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PeriodizationAssignDialog } from "./PeriodizationAssignDialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import AgendaPage from "@/pages/AgendaPage";
import PosturaProPage from "@/pages/admin/PosturaProPage";
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  User,
  Dumbbell,
  Activity,
  Ruler,
  ClipboardList,
  Camera,
  CreditCard,
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Briefcase,
  MessageCircle,
  Bell,
  Send,
  Utensils,
  Trash2,
  KeyRound,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { StudentPersonalData } from "./tabs/StudentPersonalData";
import { StudentTraining } from "./tabs/StudentTraining";
import { StudentHistory } from "./tabs/StudentHistory";
import { StudentMeasurements } from "./tabs/StudentMeasurements";
import { StudentAnamnesis } from "./tabs/StudentAnamnesis";
import { StudentPhotos } from "./tabs/StudentPhotos";
import { StudentPayments } from "./tabs/StudentPayments";
import { StudentDiet } from "./tabs/StudentDiet";
import {
  loadCoachStudentsPerformance,
  type CoachStudentPerformance,
} from "@/integrations/coachStudentPerformance";

interface Student {
  id: string;
  nome: string;
  email: string;
  telefone?: string;
  whatsapp?: string;
  cpf?: string;
  data_nascimento?: string;
  objetivo: string;
  nivel_experiencia?: string;
  peso_kg?: number;
  altura_cm?: number;
  observacoes?: string;
  ativo: boolean;
  created_at: string;
  foto_url?: string;
  estado_civil?: string;
  profissao?: string;
  endereco_completo?: string;
  data_vencimento_plano?: string;
  forma_pagamento?: string;
  valor_mensalidade?: number;
  status_pagamento?: string;
}

interface StudentDetailedViewProps {
  student: Student;
  onBack: () => void;
  onStudentUpdated: (updatedStudent: Student) => void;
  onStudentDeleted?: () => void;
}

export function StudentDetailedView({
  student,
  onBack,
  onStudentUpdated,
  onStudentDeleted,
}: StudentDetailedViewProps) {
  const navigate = useNavigate();
  const [tabParams,setTabParams]=useSearchParams();
  const allowedTabs=['dados-pessoais','treino','dieta','historico','medidas','anamneses','fotos','postura-pro','mensalidade'];
  const selectedTab=allowedTabs.includes(tabParams.get('tab')||'')?tabParams.get('tab')!:'dados-pessoais';
  const [currentStudent, setCurrentStudent] = useState<Student>(student);
  const [assignOpen, setAssignOpen] = useState(false);
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [performance, setPerformance] =
    useState<CoachStudentPerformance | null>(null);

  useEffect(() => {
    loadCoachStudentsPerformance()
      .then((rows) =>
        setPerformance(
          rows.find((row) => row.athlete_id === student.id) ?? null,
        ),
      )
      .catch((error) => console.warn("Performance summary unavailable", error));
  }, [student.id]);

  const calculateAge = (birthDate: string | undefined) => {
    if (!birthDate) return null;
    const today = new Date();
    const birth = new Date(birthDate);
    const age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();

    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birth.getDate())
    ) {
      return age - 1;
    }
    return age;
  };

  const getStatusBadge = (status?: string) => {
    if (!status)
      return <Badge variant="outline">Pagamento não verificado</Badge>;
    const statusConfig = {
      em_dia: { color: "bg-green-100 text-green-800", text: "Em Dia" },
      atrasado: { color: "bg-red-100 text-red-800", text: "Atrasado" },
      suspenso: { color: "bg-yellow-100 text-yellow-800", text: "Suspenso" },
    };

    const config =
      statusConfig[status as keyof typeof statusConfig] ||
      statusConfig["em_dia"];

    return <Badge className={config.color}>{config.text}</Badge>;
  };

  const handleStudentUpdate = (updatedData: Partial<Student>) => {
    const updated = { ...currentStudent, ...updatedData };
    setCurrentStudent(updated);
    onStudentUpdated(updated);
  };

  const handleDeleteStudent = async () => {
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("athletes")
        .delete()
        .eq("id", currentStudent.id);

      if (error) throw error;
      toast.success("Aluno excluído com sucesso");
      onStudentDeleted?.();
    } catch (error: any) {
      toast.error("Erro ao excluir aluno: " + error.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleResetPassword = async () => {
    if (resettingPassword) return;
    setResettingPassword(true);
    try{
      const link=new URL('/forgot-password',window.location.origin);if(currentStudent.email)link.searchParams.set('email',currentStudent.email);
      await navigator.clipboard.writeText(link.href);toast.success('Link de recuperação copiado para compartilhar com o aluno.');
    }catch{toast.error('Não foi possível copiar. Oriente o aluno a usar Esqueceu a senha? na tela de login.');}
    finally{setResettingPassword(false);}
  };

  // Generate cryptographically secure temporary password (12 chars, mixed alphanumeric)
  const generateTempPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(bytes)
      .map((b) => chars[b % chars.length])
      .join("");
  };

  const handleSendWhatsAppRegistration = async () => {
    const phone = currentStudent.telefone || currentStudent.whatsapp;
    if (!phone) {
      toast.error("Aluno não possui telefone cadastrado");
      return;
    }

    setLoading(true);
    const tempPassword = generateTempPassword();

    try {
      // Create auth user for athlete via edge function
      const response = await fetch(
        `https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/create-athlete-user`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          },
          body: JSON.stringify({
            athleteId: currentStudent.id,
            email: currentStudent.email,
            password: tempPassword,
            name: currentStudent.nome,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success)
        throw new Error(
          result.error?.message ||
            result.error ||
            "Não foi possível confirmar o acesso.",
        );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao criar o acesso.",
      );
      setLoading(false);
      return;
    }

    const cleanPhone = phone.replace(/\D/g, "");
    const appUrl = `${window.location.origin}/9fit/login`;

    const message = `🏋️ *Bem-vindo ao 9FIT PRO!*

Olá ${currentStudent.nome}! 👋

Seu cadastro foi realizado com sucesso! 🎉

*Dados de acesso:*
📧 Email: ${currentStudent.email}
🔐 Senha: ${tempPassword}

*Dados do seu perfil:*
🎯 Objetivo: ${currentStudent.objetivo}
${currentStudent.nivel_experiencia ? `💪 Nível: ${currentStudent.nivel_experiencia}` : ""}

📱 *Acesse o app pelo link:*
${appUrl}

⚠️ _Recomendamos alterar sua senha no primeiro acesso._

Bons treinos! 💪🔥`;

    const whatsappUrl = `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, "_blank");
    toast.info(
      "Acesso confirmado. Revise a mensagem no WhatsApp antes de enviar.",
    );
    setLoading(false);
  };

  const handleSendNewTrainingNotification = () => {
    const phone = currentStudent.telefone || currentStudent.whatsapp;
    if (!phone) {
      toast.error("Aluno não possui telefone cadastrado");
      return;
    }

    const cleanPhone = phone.replace(/\D/g, "");
    const appUrl = `${window.location.origin}/9fit/train`;

    const message = `🆕 *Novo Treino Disponível!*

Olá ${currentStudent.nome}! 👋

Seu professor adicionou um *novo treino* para você no 9FIT PRO! 🏋️

📱 *Acesse agora:*
${appUrl}

Não esqueça de conferir e começar a treinar! 💪🔥

Bons treinos! 🎯`;

    const whatsappUrl = `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, "_blank");
    toast.info(
      "WhatsApp aberto com rascunho. O envio depende da sua confirmação.",
    );
  };

  return (
    <div className="space-y-6">
      {/* Header com informações básicas */}
      <div className="flex items-start justify-between">
        <Button variant="outline" onClick={onBack} className="mb-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar para Lista
        </Button>
      </div>

      {performance && (
        <Card>
          <CardContent className="grid grid-cols-2 md:grid-cols-5 gap-4 p-4">
            <div>
              <p className="text-xs text-muted-foreground">SYNC · prontidão de hoje</p>
              <p className="text-xl font-semibold">
                {performance.sync_score ?? "—"}
              </p>
              <p className="text-xs text-muted-foreground">Engajamento: {performance.engagement_score ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Plano</p>
              <p className="text-sm font-medium truncate">
                {performance.plan_title ?? "Sem plano"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Fase</p>
              <p className="text-sm font-medium">
                {performance.current_phase ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                Treinos concluídos
              </p>
              <p className="text-xl font-semibold">
                {performance.completed_workouts ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">RPE médio</p>
              <p className="text-xl font-semibold">
                {performance.avg_rpe ?? "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Card de perfil do aluno */}
      <Card>
        <CardHeader>
          <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start">
            {/* Avatar */}
            <div className="w-24 h-24 bg-gray-200 rounded-full flex items-center justify-center overflow-hidden">
              {currentStudent.foto_url ? (
                <img
                  src={currentStudent.foto_url}
                  alt={currentStudent.nome}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-12 h-12 text-gray-400" />
              )}
            </div>

            {/* Informações principais */}
            <div className="flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h1 className="w-full break-words text-2xl font-bold">{currentStudent.nome}</h1>
                <Badge
                  className={
                    currentStudent.ativo
                      ? "bg-green-100 text-green-800"
                      : "bg-red-100 text-red-800"
                  }
                >
                  {currentStudent.ativo ? "Ativo" : "Inativo"}
                </Badge>
                {getStatusBadge(currentStudent.status_pagamento)}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="min-h-11 shrink-0 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-400" />
                  <span className="min-w-0 break-all">{currentStudent.email}</span>
                </div>

                {currentStudent.telefone && (
                  <div className="min-h-11 shrink-0 flex items-center gap-2">
                    <Phone className="w-4 h-4 text-gray-400" />
                    <span>{currentStudent.telefone}</span>
                  </div>
                )}

                {currentStudent.data_nascimento && (
                  <div className="min-h-11 shrink-0 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    <span>
                      {calculateAge(currentStudent.data_nascimento)} anos
                    </span>
                  </div>
                )}

                {currentStudent.profissao && (
                  <div className="min-h-11 shrink-0 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-gray-400" />
                    <span>{currentStudent.profissao}</span>
                  </div>
                )}

                {currentStudent.endereco_completo && (
                  <div className="min-h-11 shrink-0 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    <span>{currentStudent.endereco_completo}</span>
                  </div>
                )}

                <div className="min-h-11 shrink-0 flex items-center gap-2">
                  <Dumbbell className="w-4 h-4 text-gray-400" />
                  <span>{currentStudent.objetivo}</span>
                </div>
              </div>
            </div>

            {/* Quick actions */}
            <div className="flex min-w-0 flex-col gap-2">
              <Button className="min-h-11" onClick={() => setAssignOpen(true)}>Periodizar</Button>
              <Button className="min-h-11" variant="outline" onClick={handleSendNewTrainingNotification}><Bell className="mr-2 h-4 w-4" />Notificar treino</Button>
              <details className="rounded-lg border p-2"><summary className="cursor-pointer p-2 text-sm">Mais ações</summary><div className="grid gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleSendWhatsAppRegistration}
              >
                <MessageCircle className="w-4 h-4 mr-2" />
                Enviar Cadastro
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  document.getElementById("student-personal-tab")?.click()
                }
              >
                Editar Perfil
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAgendaOpen(true)}
              >
                Agendar Aula
              </Button>

              {/* Reset Password */}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                  >
                    <KeyRound className="w-4 h-4 mr-2" />
                    Recuperar acesso
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Orientar recuperação de acesso?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      A recuperação será solicitada pelo aluno com seu e-mail.
                      Nenhuma senha será alterada por esta tela.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleResetPassword}
                      disabled={resettingPassword}
                    >
                      {resettingPassword?'Copiando…':'Copiar link de recuperação'}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              </div></details>
              <details className="rounded-lg border p-2"><summary className="cursor-pointer p-2 text-sm">Gerenciar acesso e exclusão</summary><div className="grid gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                className={
                  currentStudent.ativo
                    ? "border-amber-500/50 text-amber-500 hover:bg-amber-500/10"
                    : "border-green-500/50 text-green-500 hover:bg-green-500/10"
                }
                onClick={async () => {
                  try {
                    const newStatus = !currentStudent.ativo;
                    if (!window.confirm(`${newStatus ? "Ativar" : "Desativar"} ${currentStudent.nome}?`)) return;
                    const { error } = await supabase
                      .from("athletes")
                      .update({ activated: newStatus } as any)
                      .eq("id", currentStudent.id)
                      .select("id")
                      .single();
                    if (error) throw error;
                    handleStudentUpdate({ ativo: newStatus });
                    toast.success(
                      newStatus ? "Aluno ativado!" : "Aluno desativado!",
                    );
                  } catch (e: any) {
                    toast.error("Erro: " + e.message);
                  }
                }}
              >
                {currentStudent.ativo ? "Desativar" : "Ativar"} Aluno
              </Button>

              {/* Delete Student */}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-destructive/50 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Excluir Aluno
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Excluir aluno permanentemente?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação é irreversível. Todos os dados de{" "}
                      {currentStudent.nome} serão removidos permanentemente.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleDeleteStudent}
                      disabled={deleting}
                      className="bg-destructive hover:bg-destructive/90"
                    >
                      {deleting ? "Excluindo..." : "Excluir Permanentemente"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              </div></details>
            </div>
          </div>
        </CardHeader>
      </Card>

      <PeriodizationAssignDialog open={assignOpen} onOpenChange={setAssignOpen} studentId={currentStudent.id} studentName={currentStudent.nome} onSuccess={() => window.dispatchEvent(new Event("9fit:workout-updated"))} />
      <Dialog open={agendaOpen} onOpenChange={setAgendaOpen}><DialogContent className="max-h-[85dvh] max-w-4xl overflow-y-auto"><DialogTitle>Agendar · {currentStudent.nome}</DialogTitle><AgendaPage /></DialogContent></Dialog>
      <CoachStudentPanel
        key={currentStudent.id}
        athleteId={currentStudent.id}
      />
      <CoachStudentNotes key={currentStudent.id} athleteId={currentStudent.id} />
      {/* Abas principais */}
      <Tabs value={selectedTab} onValueChange={tab=>{const next=new URLSearchParams(tabParams);next.set("tab",tab);setTabParams(next,{replace:true});}} className="w-full">
        <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto p-1">
          <TabsTrigger
            id="student-personal-tab"
            value="dados-pessoais"
            className="min-h-11 shrink-0 flex items-center gap-2"
          >
            <User className="w-4 h-4" />
            <span className="inline">Dados</span>
          </TabsTrigger>
          <TabsTrigger value="treino" className="min-h-11 shrink-0 flex items-center gap-2">
            <Dumbbell className="w-4 h-4" />
            <span className="inline">Treino</span>
          </TabsTrigger>
          <TabsTrigger value="dieta" className="min-h-11 shrink-0 flex items-center gap-2">
            <Utensils className="w-4 h-4" />
            <span className="inline">Dieta</span>
          </TabsTrigger>
          <TabsTrigger value="historico" className="min-h-11 shrink-0 flex items-center gap-2">
            <Activity className="w-4 h-4" />
            <span className="inline">Histórico</span>
          </TabsTrigger>
          <TabsTrigger value="medidas" className="min-h-11 shrink-0 flex items-center gap-2">
            <Ruler className="w-4 h-4" />
            <span className="inline">Medidas</span>
          </TabsTrigger>
          <TabsTrigger value="anamneses" className="min-h-11 shrink-0 flex items-center gap-2">
            <ClipboardList className="w-4 h-4" />
            <span className="inline">Anamneses</span>
          </TabsTrigger>
          <TabsTrigger value="fotos" className="min-h-11 shrink-0 flex items-center gap-2">
            <Camera className="w-4 h-4" />
            <span className="inline">Fotos</span>
          </TabsTrigger>
          <TabsTrigger value="mensalidade" className="min-h-11 shrink-0 flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            <span className="inline">Mensalidade</span>
          </TabsTrigger>
          <TabsTrigger className="min-h-11 shrink-0" value="postura-pro">Postura Pro</TabsTrigger>
        </TabsList>

        <TabsContent value="dados-pessoais">
          <StudentPersonalData
            student={currentStudent}
            onStudentUpdate={handleStudentUpdate}
          />
        </TabsContent>

        <TabsContent value="treino">
          <StudentTraining
            student={currentStudent}
            onStudentUpdate={handleStudentUpdate}
          />
        </TabsContent>

        <TabsContent value="dieta">
          <StudentDiet student={currentStudent} />
        </TabsContent>

        <TabsContent value="historico">
          <StudentHistory studentId={currentStudent.id} />
        </TabsContent>

        <TabsContent value="medidas">
          <StudentMeasurements studentId={currentStudent.id} />
        </TabsContent>

        <TabsContent value="anamneses">
          <StudentAnamnesis studentId={currentStudent.id} />
        </TabsContent>

        <TabsContent value="postura-pro"><PosturaProPage studentId={currentStudent.id} /></TabsContent>
        <TabsContent value="fotos">
          <StudentPhotos studentId={currentStudent.id} />
        </TabsContent>

        <TabsContent value="mensalidade">
          <StudentPayments
            student={currentStudent}
            onStudentUpdate={handleStudentUpdate}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
