import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { useAthleteId } from '@/hooks/useAthleteId';
import { useNutritionToday } from '@/hooks/useNutritionToday';
import { supabase } from '@/integrations/supabase/client';
import { NutritionLogForm } from './NutritionLogForm';
import { toast } from 'sonner';
import type { Tables } from '@/integrations/supabase/types';
import { businessDate } from '@/services/dailyContextRules';
import { DIET_PLAN_ANCHOR_ID, MISSING_GOAL_LINE, dietPlanAction, dietPlanSourceLine, nutritionHeadline, nutritionRead, nutritionReviewFacts } from './nutritionTodayCopy';

export function NutritionTodaySummary({ interactive = false, date }: {interactive?:boolean; date?:string}) {
  const {athleteId}=useAthleteId();const navigate=useNavigate();
  const data=useNutritionToday(athleteId, date);
  const [form,setForm]=useState(false),[editing,setEditing]=useState<Tables<'nutrition_logs'>|null>(null);
  const [waterAmount,setWaterAmount]=useState('250'),[savingWater,setSavingWater]=useState(false);
  const [waterEditing,setWaterEditing]=useState<string|null>(null);
  const [removingWater,setRemovingWater]=useState(false);
  useEffect(()=>{setForm(false);setEditing(null);setWaterEditing(null);setWaterAmount('250');},[athleteId]);
  async function saveWater(){
    const amount=Number(waterAmount);
    if(!athleteId || savingWater)return;
    if(!Number.isInteger(amount)||amount<=0||amount>5000)return toast.error('Informe entre 1 e 5000 ml.');
    setSavingWater(true);
    try{
      const query=waterEditing ? supabase.from('hydration_logs').update({amount_ml:amount}).eq('id',waterEditing).eq('athlete_id',athleteId) : supabase.from('hydration_logs').insert({athlete_id:athleteId,log_date:date || businessDate(),amount_ml:amount});
      const {error}=await query.select('id').single();if(error)throw error;
      setWaterEditing(null);setWaterAmount('250');window.dispatchEvent(new Event('9fit:hydration-updated'));window.dispatchEvent(new Event('9fit:water-updated'));window.dispatchEvent(new Event('9fit:sync_updated'));toast.success('Hidratação atualizada');
    }catch{toast.error('Não foi possível salvar a hidratação.');}finally{setSavingWater(false);}
  }
  async function removeWater(id?: string){
    if(!athleteId || removingWater)return;
    if(!window.confirm(id ? 'Excluir este registro de água?' : 'Zerar toda a água registrada neste dia?'))return;
    setRemovingWater(true);
    try{
      let query=supabase.from('hydration_logs').delete().eq('athlete_id',athleteId);
      query = id ? query.eq('id',id) : query.eq('log_date',date || businessDate());
      const {data:removed,error}=await query.select('id');
      if(error || !removed?.length)throw error ?? new Error('not_removed');
      if(waterEditing && (!id || waterEditing===id)){setWaterEditing(null);setWaterAmount('250');}
      window.dispatchEvent(new Event('9fit:hydration-updated'));window.dispatchEvent(new Event('9fit:water-updated'));window.dispatchEvent(new Event('9fit:sync_updated'));
      toast.success(id ? 'Registro de água excluído' : 'Água do dia zerada');
    }catch{toast.error('Não foi possível excluir o registro de água. Tente novamente.');}
    finally{setRemovingWater(false);}
  }
  const button='rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary';
  // Foods e o diálogo do Início reusam este resumo sem a seção do plano na
  // página: rolar para uma âncora ausente era o botão sem efeito. Sem âncora,
  // navega para a Dieta na seção do plano; com âncora, rola até ela.
  const openPlan=()=>{
    const action=dietPlanAction(document.getElementById(DIET_PLAN_ANCHOR_ID)!=null);
    if(action.kind==='scroll')document.getElementById(action.anchorId)?.scrollIntoView({behavior:'smooth',block:'start'});
    else navigate(action.to);
  };
  const read = nutritionRead(data.loading, data.error, data.updatedAt != null);
  const showNumbers = read === 'ready' || read === 'stale';
  if(!athleteId)return <p className="text-sm text-muted-foreground">Conecte seu perfil para acessar os registros nutricionais.</p>;
  return <section className="rounded-xl border border-white/10 p-4 space-y-4" aria-label="Sua alimentação hoje">
    <div><h3 className="text-base font-semibold">Sua alimentação hoje</h3><p className="text-xs text-muted-foreground mt-1">{nutritionHeadline(read, data.diet?.diet_name)}{read==='ready'&&data.updatedAt?` · atualizado às ${format(data.updatedAt,'HH:mm')}`:''}</p>{showNumbers&&<p className="text-xs text-muted-foreground mt-0.5">{dietPlanSourceLine(data.diet?.diet_name)}</p>}</div>
    {(read === 'unread' || read === 'stale') && <div role="alert"><p className="text-sm">{read === 'stale' ? 'A atualização não voltou. Os números abaixo são a última leitura confirmada.' : 'Não foi possível confirmar a alimentação de hoje.'}</p><button className={button} onClick={()=>void data.refresh()}>Tentar novamente</button></div>}
    {showNumbers && <>
      <div className="grid grid-cols-3 gap-3 text-sm">
        <div><p className="text-xs text-muted-foreground">Refeições</p><strong>{data.meals.length}</strong><p className="text-xs">{Math.round(data.totals.calories)} kcal{data.goals.calories?` / ${data.goals.calories}`:''}</p></div>
        <div><p className="text-xs text-muted-foreground">Proteína</p><strong>{Math.round(data.totals.protein)} g</strong><p className="text-xs">{data.goals.protein?`Meta ${data.goals.protein} g`:MISSING_GOAL_LINE}</p></div>
        <div><p className="text-xs text-muted-foreground">Água</p><strong>{data.waterMl} ml</strong><p className="text-xs">{data.goals.water?`Meta ${data.goals.water} ml`:MISSING_GOAL_LINE}</p></div>
      </div>
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><p className="text-xs text-muted-foreground">Carboidratos registrados</p><p className="text-sm font-semibold">{Math.round(data.totals.carbs)} g</p></div>
      <p className="text-sm text-neutral-300">{data.meals.length===0?'Comece registrando sua primeira refeição do dia.':'Confira seus registros ou adicione a próxima refeição.'}</p>
    </>}
    {read === 'loading' && <p className="text-sm text-muted-foreground">Lendo refeições, água e plano. Ausência de resposta não é dia vazio.</p>}
    <div className="flex flex-wrap gap-2">
      {interactive?<button className={button} onClick={()=>{setEditing(null);setForm(true);}}>Registrar refeição</button>:<button className={button} onClick={()=>navigate('/9fit/dieta?action=log')}>Registrar refeição</button>}
      {interactive?<button type="button" className={button} onClick={openPlan}>{data.diet?'Ver meu plano':'Ver plano e registros'}</button>:<button className={button} onClick={()=>navigate('/9fit/dieta')}>Abrir dieta</button>}
    </div>
    {interactive&&<>
      <fieldset id="hydration" className="space-y-2 rounded-lg border border-white/10 p-3" disabled={savingWater}>
        <legend className="text-sm">{waterEditing?'Corrigir registro de água':'Registrar água'}</legend>
        <div className="flex gap-2"><input aria-label="Quantidade de água em mililitros" type="number" min="1" max="5000" value={waterAmount} onChange={e=>setWaterAmount(e.target.value)} className="min-w-0 w-24 rounded-lg bg-card border border-border p-2 text-sm"/><span className="self-center text-sm">ml</span><button className={button} onClick={()=>void saveWater()}>{savingWater?'Salvando…':waterEditing?'Salvar':'Registrar'}</button></div>
        {waterEditing&&<button className="text-xs" onClick={()=>{setWaterEditing(null);setWaterAmount('250');}}>Cancelar edição</button>}
      </fieldset>
      {!data.loading && showNumbers && <div className="space-y-2"><h4 className="text-sm font-semibold">Registros de hoje</h4>{data.meals.length===0&&data.water.length===0&&<p className="text-xs text-muted-foreground">Nenhum registro ainda.</p>}{data.meals.map(m=><div key={m.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 p-3"><div><p className="text-sm">{m.meal_name}</p><p className="text-xs text-muted-foreground">{Math.round(Number(m.calories??0))} kcal · {Number(m.protein??0)} g proteína · {Number(m.carbs??0)} g carboidrato{m.adherence_status==='off_plan'?' · fora do plano':m.adherence_status==='on_plan'?' · dentro do plano':''}</p></div><button className="text-xs text-primary" onClick={()=>{setEditing(m);setForm(true);}}>Editar</button></div>)}{data.water.map(w=><div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/5 p-3 text-xs"><span>Água · {w.amount_ml} ml</span><span className="flex gap-3"><button className="min-h-8 text-primary" onClick={()=>{setWaterEditing(w.id);setWaterAmount(String(w.amount_ml));}}>Editar</button><button className="min-h-8 text-destructive" disabled={removingWater} onClick={()=>void removeWater(w.id)}>Excluir</button></span></div>)}{data.water.length>0&&<button className="min-h-9 text-xs font-semibold text-destructive underline" disabled={removingWater} onClick={()=>void removeWater()}>Zerar água do dia</button>}</div>}
      <div className="flex flex-wrap gap-2"><button className={button} onClick={()=>window.dispatchEvent(new CustomEvent('9fit:open-ron-concierge',{detail:{prompt:`Quero revisar minha alimentação e discutir um ajuste. ${nutritionReviewFacts(read,{dietName:data.diet?.diet_name,meals:data.meals.length,calories:data.totals.calories,protein:data.totals.protein,waterMl:data.waterMl,goals:data.goals})} Ajude a preparar a revisão, sem alterar a prescrição nem inventar metas.`}}))}>Revisar com RON</button><button className={button} onClick={()=>navigate('/9fit/staff?context=diet_review',{state:{nutritionReview:{dietName:showNumbers?(data.diet?.diet_name || 'Sem dieta ativa'):'Leitura não confirmada',summary:nutritionReviewFacts(read,{dietName:data.diet?.diet_name,meals:data.meals.length,calories:data.totals.calories,protein:data.totals.protein,waterMl:data.waterMl,goals:data.goals})}}})}>Buscar ajuste profissional</button></div>
      <p className="text-xs text-muted-foreground">A dieta completa contém as refeições prescritas. Mudanças na prescrição precisam de revisão profissional.</p>
      <NutritionLogForm open={form} onClose={()=>setForm(false)} athleteId={athleteId} meal={editing} onSaved={()=>void data.refresh()}/>
    </>}
  </section>;
}
