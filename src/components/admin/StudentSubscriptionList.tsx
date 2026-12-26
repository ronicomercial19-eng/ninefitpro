import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { loadBillingSubscriptions, subscriptionActive } from "@/services/billingService";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
export function StudentSubscriptionList() {
  const {user}=useAuth();
  const query=useQuery({queryKey:["student-billing-subscriptions",user?.id],enabled:!!user,retry:false,queryFn:loadBillingSubscriptions});
  if(query.isPending)return <p role="status">Consultando assinaturas confirmadas…</p>;
  if(query.isError)return <div role="alert"><p>Não foi possível confirmar as assinaturas. Falha de leitura não significa que não há assinaturas.</p><Button onClick={()=>void query.refetch()}>Tentar novamente</Button></div>;
  const rows=(query.data??[]).filter(row=>row.plan_id!=="ninecore");
  const active=rows.filter(row=>subscriptionActive(row)).length;
  return <section className="space-y-5"><h1 className="text-2xl font-semibold">Assinaturas dos alunos</h1>
    <p className="text-sm text-muted-foreground">Fonte: assinaturas e pagamentos registrados. Estes são contratos, não o total de cadastros da carteira. Acesso administrativo ou legado não comprova pagamento.</p>
    <Link className="inline-flex min-h-11 items-center text-primary underline" to="/app/alunos">Ver carteira de alunos</Link>
    <div className="flex flex-wrap gap-5"><p><b>{rows.length}</b> contratos registrados</p><p><b>{active}</b> contratos vigentes</p><p><b>{rows.length-active}</b> sem vigência</p></div>
    {!rows.length?<p>Nenhuma assinatura de aluno foi confirmada nesta leitura.</p>:<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th>Conta</th><th>Plano</th><th>Situação</th><th>Validade</th></tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-t"><td className="py-3">{row.full_name||"Conta sem nome"}</td><td>{row.plan_id||"Plano não informado"}</td><td>{subscriptionActive(row)?"Vigente":"Sem vigência"}</td><td>{row.expires_at?new Date(row.expires_at).toLocaleDateString("pt-BR"):"Sem prazo registrado"}</td></tr>)}</tbody></table></div>}
  </section>;
}
