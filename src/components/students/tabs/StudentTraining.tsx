import { withAthlete } from "@/lib/professorWorkspace";
import { AssignedTrainingViewer } from "@/components/9fit/AssignedTrainingViewer";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { PeriodizationWorkoutDialog } from "@/components/students/PeriodizationWorkoutDialog";
import { periodizationPhases } from "@/lib/periodizationWorkout";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Dumbbell,
  Plus,
  Eye,
  Edit,
  Trash2,
  Calendar,
  Upload,
  FileText,
  Sparkles,
  Globe,
  Code2,
  Wrench,
  Target,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { TrainingContentUpload } from "@/components/students/TrainingContentUpload";
import { HTMLTemplateManager } from "@/components/students/HTMLTemplateManager";
import { CreateWorkoutForm } from "@/components/students/CreateWorkoutForm";
import { PeriodizationAssignDialog } from "@/components/students/PeriodizationAssignDialog";
import { SovereignOverridePanel } from "@/components/students/SovereignOverridePanel";
import {TrainingAssignmentEditor} from '../TrainingAssignmentEditor';
interface Student {
  id: string;
  nome: string;
}

interface TrainingAssignment {
  id: string;
  training_name: string;
  training_data: any;
  start_date: string;
  end_date?: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string|null;
  training_type?: string;
  training_description?: string;
  html_file_url?: string;
  html_file_path?: string;
}

interface StudentTrainingProps {
  student: Student;
  onStudentUpdate: (updatedData: any) => void;
}

export function StudentTraining({
  student,
  onStudentUpdate,
}: StudentTrainingProps) {
  const [trainings, setTrainings] = useState<TrainingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAssignProtocol, setShowAssignProtocol] = useState(false);
  const [showHTMLUpload, setShowHTMLUpload] = useState(false);
  const [baseAssignmentBusy, setBaseAssignmentBusy] = useState(false);
  const [showCreateWorkout, setShowCreateWorkout] = useState(false);
  const [editingTraining,setEditingTraining]=useState<TrainingAssignment|null>(null);
  const [libraryEditId,setLibraryEditId]=useState<string|null>(null);
  const [showPeriodization, setShowPeriodization] = useState(false);
  const [showPhaseWorkout, setShowPhaseWorkout] = useState(false);
  const { user } = useAuth();
  const activePlan = useQuery({
    queryKey: ["student-workout-periodization", user?.id, student.id],
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("periodization_annual_plans")
        .select("id,annual_goal,mesocycles,updated_at").eq("athlete_id", student.id).eq("status", "active")
        .order("updated_at", { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => { setShowPhaseWorkout(false);setEditingTraining(null); }, [student.id]);
  const [selectedHTMLTraining, setSelectedHTMLTraining] =
    useState<TrainingAssignment | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchTrainings();
  }, [student.id]);

  const fetchTrainings = async () => {
    try {
      const { data, error } = await supabase
        .from("student_training_assignments")
        .select("*")
        .eq("student_id", student.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setTrainings(data || []);
    } catch (error) {
      console.error("Erro ao buscar treinos:", error);
      toast.error("Erro ao carregar treinos");
    } finally {
      setLoading(false);
    }
  };

  const toggleTrainingStatus = async (
    trainingId: string,
    currentStatus: boolean,
  ) => {
    try {
      const { error } = await supabase
        .from("student_training_assignments")
        .update({ is_active: !currentStatus })
        .eq("id", trainingId).eq('student_id',student.id).select('id').single();

      if (error) throw error;

      setTrainings(
        trainings.map((training) =>
          training.id === trainingId
            ? { ...training, is_active: !currentStatus }
            : training,
        ),
      );

      toast.success(
        `Treino ${!currentStatus ? "ativado" : "desativado"} com sucesso`,
      );
      window.dispatchEvent(new Event('9fit:workout-updated'));
    } catch (error) {
      console.error("Erro ao alterar status:", error);
      toast.error("Erro ao alterar status do treino");
    }
  };

  const handleViewTraining = (training: TrainingAssignment) => {
    setSelectedHTMLTraining(training);
  };

  const handleDeleteTraining = async (training: TrainingAssignment) => {
    if (
      !confirm(
        `Tem certeza que deseja excluir o treino "${training.training_name}"?`,
      )
    ) {
      return;
    }

    try {
      // Assignment files may also be referenced by other students/templates.
      // Removing this assignment must not remove their shared source file.
      const { error } = await supabase
        .from("student_training_assignments")
        .delete()
        .eq("id", training.id).eq('student_id',student.id).select('id').single();

      if (error) throw error;

      setTrainings(trainings.filter((t) => t.id !== training.id));
      toast.success("Treino excluído com sucesso");
      window.dispatchEvent(new Event('9fit:workout-updated'));
    } catch (error) {
      console.error("Erro ao excluir treino:", error);
      toast.error("Erro ao excluir treino");
    }
  };

  const getTrainingTypeBadge = (training: TrainingAssignment) => {
    if (training.training_type === "link") {
      return (
        <Badge
          variant="outline"
          className="bg-green-50 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-700"
        >
          <Globe className="w-3 h-3 mr-1" />
          Link
        </Badge>
      );
    }
    if (training.training_type === "html") {
      const source = training.training_data?.source;
      const isCodePaste = source === "html_code_paste";
      return (
        <Badge
          variant="outline"
          className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-700"
        >
          {isCodePaste ? (
            <Code2 className="w-3 h-3 mr-1" />
          ) : (
            <FileText className="w-3 h-3 mr-1" />
          )}
          {isCodePaste ? "Código" : "HTML"}
        </Badge>
      );
    }
    return (
      <Badge
        variant="outline"
        className="bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-700"
      >
        <Sparkles className="w-3 h-3 mr-1" />
        IA
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        <span className="ml-3">Carregando treinos...</span>
      </div>
    );
  }

  const activeTrainings = trainings.filter((t) => t.is_active);
  const inactiveTrainings = trainings.filter((t) => !t.is_active);

  return (
    <div className="space-y-6">
      <Button
        variant="outline"
        onClick={() => navigate(withAthlete("/app/treino-ia", student.id))}
      >
        Revisar e publicar sessão no Train do aluno
      </Button>
      <Button onClick={() => setShowAssignProtocol(true)}>
        <Plus className="w-4 h-4 mr-2" />
        Atribuir protocolo
      </Button>
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-5 h-5" />
          <h2 className="text-xl font-semibold">Treino do Aluno</h2>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => setShowCreateWorkout(true)} variant="outline">
            <Wrench className="w-4 h-4 mr-2" />
            Criar Treino
          </Button>
          <Button onClick={() => setShowPeriodization(true)} variant="outline">
            <Target className="w-4 h-4 mr-2" />
            Atribuir Periodização
          </Button>
          <Button
            onClick={() => setShowHTMLUpload(true)}
            className="bg-primary hover:bg-primary/90"
          >
            <Plus className="w-4 h-4 mr-2" />
            Atribuir Treino
          </Button>
          {activePlan.data && !activePlan.isError && periodizationPhases(activePlan.data.mesocycles).length > 0 && (
            <Button onClick={() => setShowPhaseWorkout(true)} disabled={activePlan.isFetching}>
              <Sparkles className="w-4 h-4 mr-2" />
              Atribuir treino por periodização
            </Button>
          )}
        </div>
      </div>
      {activePlan.isError && <p role="alert" className="text-sm text-destructive">Não foi possível verificar a periodização. <button className="underline" onClick={() => void activePlan.refetch()}>Tentar novamente</button></p>}

      {/* Status do Aluno */}
      <Card>
        <CardHeader>
          <CardTitle>Status do Treinamento</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {activeTrainings.length}
              </div>
              <div className="text-sm text-muted-foreground">Ativos</div>
            </div>

            <div className="text-center p-4 bg-green-50 dark:bg-green-950/30 rounded-lg">
              <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                {trainings.filter((t) => t.training_type === "link").length}
              </div>
              <div className="text-sm text-muted-foreground">Links</div>
            </div>

            <div className="text-center p-4 bg-cyan-50 dark:bg-cyan-950/30 rounded-lg">
              <div className="text-2xl font-bold text-cyan-600 dark:text-cyan-400">
                {trainings.filter((t) => t.training_type === "html").length}
              </div>
              <div className="text-sm text-muted-foreground">HTML</div>
            </div>

            <div className="text-center p-4 bg-purple-50 dark:bg-purple-950/30 rounded-lg">
              <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {trainings.filter((t) => t.training_type !== "html").length}
              </div>
              <div className="text-sm text-muted-foreground">Treinos IA</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Treinos Ativos */}
      <Card>
        <CardHeader>
          <CardTitle>Séries de Treino</CardTitle>
        </CardHeader>
        <CardContent>
          {trainings.length === 0 ? (
            <div className="text-center py-12">
              <Dumbbell className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">
                Nenhum Treino Atribuído
              </h3>
              <p className="text-muted-foreground mb-6">
                Comece criando um treino personalizado para este aluno
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center">
                <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate(withAthlete('/app/assistente-ia', student.id))}>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Criar com IA
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setShowHTMLUpload(true)}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Upload HTML
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {trainings.map((training) => (
                <div
                  key={training.id}
                  className={`flex items-center justify-between p-4 border rounded-lg transition-colors ${
                    training.is_active
                      ? "bg-card hover:bg-muted/50"
                      : "bg-muted/30 opacity-75"
                  }`}
                >
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        training.training_type === "html"
                          ? "bg-blue-100 dark:bg-blue-950"
                          : "bg-purple-100 dark:bg-purple-950"
                      }`}
                    >
                      {training.training_type === "html" ? (
                        <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Dumbbell className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-medium truncate">
                          {training.training_name}
                        </h3>
                        {getTrainingTypeBadge(training)}
                        {training.training_data?.model_delivery_id && <details className="w-full text-xs text-muted-foreground"><summary className="cursor-pointer">Origem do modelo e atribuição</summary><p>Modelo: {training.training_data.template_name}</p><p>Aluno: {training.training_data.athlete_name}</p><p>Versão do modelo: {training.training_data.template_updated_at}</p><p className="break-all">Atribuição: {training.training_data.model_delivery_id}</p></details>}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                        <Calendar className="w-4 h-4 flex-shrink-0" />
                        <span className="truncate">
                          Início:{" "}
                          {new Date(training.start_date).toLocaleDateString(
                            "pt-BR",
                          )}
                          {training.end_date && (
                            <>
                              {" "}
                              - Fim:{" "}
                              {new Date(training.end_date).toLocaleDateString(
                                "pt-BR",
                              )}
                            </>
                          )}
                        </span>
                      </div>
                      {training.training_description && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {training.training_description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0 ml-4">
                    <Badge
                      variant={training.is_active ? "default" : "secondary"}
                      className={
                        training.is_active
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : ""
                      }
                    >
                      {training.is_active ? "Ativo" : "Inativo"}
                    </Badge>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleViewTraining(training)}
                      title="Ver treino"
                    >
                      <Eye className="w-4 h-4" />
                    </Button>

                    <Button size="sm" variant="outline" title="Editar treino" aria-label={`Editar treino ${training.training_name}`} onClick={()=>setEditingTraining(training)}>
                      <Edit className="w-4 h-4" />
                    </Button>

                    <Button
                      size="sm"
                      variant={training.is_active ? "destructive" : "default"}
                      onClick={() =>
                        training.is_active
                          ? toggleTrainingStatus(
                              training.id,
                              training.is_active,
                            )
                          : toggleTrainingStatus(
                              training.id,
                              training.is_active,
                            )
                      }
                      title={training.is_active ? "Desativar" : "Ativar"}
                    >
                      {training.is_active ? (
                        <Trash2 className="w-4 h-4" />
                      ) : (
                        "Ativar"
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inactive trainings section stays */}
      {inactiveTrainings.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-muted-foreground">
              Treinos Inativos ({inactiveTrainings.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              Estes treinos não estão visíveis para o aluno
            </p>
            <div className="space-y-3">
              {inactiveTrainings.map((training) => (
                <div
                  key={training.id}
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    {getTrainingTypeBadge(training)}
                    <span className="font-medium">
                      {training.training_name}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleViewTraining(training)}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        toggleTrainingStatus(training.id, training.is_active)
                      }
                    >
                      Ativar
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDeleteTraining(training)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={showAssignProtocol} onOpenChange={setShowAssignProtocol}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Atribuir protocolo — {student.nome}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Escolha o conteúdo. Após enviar e ativar, o aluno acessa em Seu
            Protocolo e Train.
          </p>
          <Button
            onClick={() => {
              setShowAssignProtocol(false);
              setShowHTMLUpload(true);
            }}
          >
            Arquivo HTML, código ou link
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setShowAssignProtocol(false);
              setShowPeriodization(true);
            }}
          >
            Modelos de periodização, HTML ou PDF
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setShowAssignProtocol(false);
              setShowCreateWorkout(true);
            }}
          >
            Criar treino com exercícios
          </Button>
        </DialogContent>
      </Dialog>

      {/* Sovereign Override Panel */}
      <SovereignOverridePanel studentId={student.id} />

      {/* HTML Template Manager */}
      <HTMLTemplateManager studentId={student.id} editTemplateId={libraryEditId} onEditConsumed={()=>setLibraryEditId(null)}/>

      {/* Periodization Dialog */}
      <PeriodizationAssignDialog
        open={showPeriodization}
        onOpenChange={setShowPeriodization}
        studentId={student.id}
        studentName={student.nome}
        onSuccess={() => { void fetchTrainings(); void activePlan.refetch(); }}
      />
      {showPhaseWorkout && activePlan.data && <PeriodizationWorkoutDialog
        key={student.id + activePlan.data.id + activePlan.data.updated_at}
        studentId={student.id} studentName={student.nome} plan={activePlan.data}
        onClose={() => setShowPhaseWorkout(false)} onSuccess={() => { void fetchTrainings(); }}
      />}

      {/* Training Content Upload Dialog */}
      <Dialog open={showHTMLUpload} onOpenChange={open => { if (!baseAssignmentBusy) setShowHTMLUpload(open); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto"
          onEscapeKeyDown={event => { if (baseAssignmentBusy) event.preventDefault(); }}
          onPointerDownOutside={event => { if (baseAssignmentBusy) event.preventDefault(); }}>
          <TrainingContentUpload
            studentId={student.id}
            studentName={student.nome}
            onBusyChange={setBaseAssignmentBusy}
            onUploadSuccess={() => {
              setShowHTMLUpload(false);
              fetchTrainings();
            }}
            onCancel={() => setShowHTMLUpload(false)}
          />
        </DialogContent>
      </Dialog>

      {editingTraining&&<TrainingAssignmentEditor key={editingTraining.id} assignment={editingTraining} studentId={student.id} studentName={student.nome} onClose={()=>setEditingTraining(null)} onEditHtml={()=>{setLibraryEditId(editingTraining.id);setEditingTraining(null);}} onSaved={()=>{setEditingTraining(null);void fetchTrainings();}}/>}
      {/* Create Structured Workout Dialog */}
      <Dialog open={showCreateWorkout} onOpenChange={setShowCreateWorkout}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <CreateWorkoutForm
            studentId={student.id}
            studentName={student.nome}
            onSuccess={() => {
              setShowCreateWorkout(false);
              fetchTrainings();
            }}
            onCancel={() => setShowCreateWorkout(false)}
          />
        </DialogContent>
      </Dialog>

      {/* HTML Training Viewer Dialog */}
      <Dialog
        open={!!selectedHTMLTraining}
        onOpenChange={() => setSelectedHTMLTraining(null)}
      >
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden">
          <DialogHeader>
            <DialogTitle>{selectedHTMLTraining?.training_name}</DialogTitle>
          </DialogHeader>
          <div className="overflow-auto max-h-[70vh] border rounded-lg bg-white">
            {selectedHTMLTraining && (
              <AssignedTrainingViewer
                training={{ ...selectedHTMLTraining, student_id: student.id }}
                onBack={() => setSelectedHTMLTraining(null)}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
