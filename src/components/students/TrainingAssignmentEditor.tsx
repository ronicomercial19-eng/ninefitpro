import {useCallback,useRef,useState,type FormEvent} from 'react';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {supabase} from '@/integrations/supabase/client';
import {CreateWorkoutForm} from './CreateWorkoutForm';
import {toast} from 'sonner';
type Assignment={id:string;training_name:string;training_description?:string;training_type?:string;training_data:Record<string,any>;start_date:string;end_date?:string;updated_at?:string|null};
export function TrainingAssignmentEditor({assignment,studentId,studentName,onClose,onSaved,onEditHtml}:{assignment:Assignment;studentId:string;studentName:string;onClose:()=>void;onSaved:()=>void;onEditHtml?:()=>void}){
 const [busy,setBusy]=useState(false),lock=useRef(false);
 const changeBusy=useCallback((value:boolean)=>{lock.current=value;setBusy(value);},[]);
 const structured=assignment.training_type==='structured';
 async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(lock.current)return;
  const form=new FormData(event.currentTarget),name=String(form.get('name')||'').trim(),start=String(form.get('start')||''),end=String(form.get('end')||'');
  if(!name||!start||(end&&end<start)){toast.error('Confira o nome e as datas do protocolo.');return;}
  lock.current=true;setBusy(true);
  try{
   let query=supabase.from('student_training_assignments').update({training_name:name,training_description:String(form.get('description')||'').trim()||null,start_date:start,end_date:end||null,updated_at:new Date().toISOString()}).eq('id',assignment.id).eq('student_id',studentId);
   query=assignment.updated_at?query.eq('updated_at',assignment.updated_at):query.is('updated_at',null);
   const result=await query.select('id').single();if(result.error)throw result.error;toast.success('Informações da atribuição atualizadas.');window.dispatchEvent(new Event('9fit:workout-updated'));onSaved();
  }catch{toast.error('Não foi possível atualizar. Recarregue a ficha para conferir se o treino foi alterado em outra tela.');}finally{lock.current=false;setBusy(false);}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!lock.current)onClose();}}><DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto" onEscapeKeyDown={event=>{if(lock.current)event.preventDefault();}} onPointerDownOutside={event=>{if(lock.current)event.preventDefault();}}><DialogHeader><DialogTitle>{structured?'Editar treino atribuído':'Editar informações do protocolo'}</DialogTitle><DialogDescription>{studentName} · Revise antes de salvar as alterações.</DialogDescription></DialogHeader>{structured?<CreateWorkoutForm key={assignment.id} studentId={studentId} studentName={studentName} initialAssignment={assignment} onBusyChange={changeBusy} onSuccess={onSaved} onCancel={()=>{if(!lock.current)onClose();}}/>:<form onSubmit={save} className="space-y-4"><fieldset disabled={busy} className="space-y-4">
  <label className="block text-sm">Nome do treino<input name="name" defaultValue={assignment.training_name} required maxLength={160} className="mt-1 block w-full rounded border bg-background p-3"/></label>
  <label className="block text-sm">Descrição<textarea name="description" defaultValue={assignment.training_description} maxLength={3000} className="mt-1 block w-full rounded border bg-background p-3"/></label>
  <div className="grid grid-cols-2 gap-3"><label className="text-sm">Início<input name="start" type="date" required defaultValue={assignment.start_date} className="mt-1 block w-full rounded border bg-background p-2"/></label><label className="text-sm">Fim (opcional)<input name="end" type="date" defaultValue={assignment.end_date} className="mt-1 block w-full rounded border bg-background p-2"/></label></div>
  <Button type="submit">{busy?'Salvando…':'Salvar alterações da atribuição'}</Button>{onEditHtml&&assignment.training_type==='html'&&<Button type="button" variant="outline" onClick={onEditHtml}>Editar conteúdo HTML</Button>}</fieldset></form>}</DialogContent></Dialog>;
}
