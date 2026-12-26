import { useEffect, useState } from "react";
import { Droplet, Utensils, Pill, Pizza } from "lucide-react";
import { toast } from "sonner";
import type { useNutritionToday } from "@/hooks/useNutritionToday";
import { saveNutritionLog } from "@/services/nutritionLog";
import { businessDate } from "@/services/dailyContextRules";

const levels = ["Baixa", "Média", "Alta"];
const defaults = ["Café da manhã","Lanche da manhã","Almoço","Lanche da tarde","Jantar","Ceia"];
const clock = () => new Date().toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const minutes = (s:string) => Number(s.split(":")[0])*60+Number(s.split(":")[1]);
function schedule(plan:unknown) {
  const p = plan as Record<string,unknown> | null;
  const rows = p?.meals ?? p?.refeicoes;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row=>{
    const name = row?.name ?? row?.nome ?? row?.meal_name;
    const time = row?.time ?? row?.horario;
    if(typeof name!=="string" || !name.trim() || typeof time!=="string" || !/^([01]?\d|2[0-3]):[0-5]\d(:00)?$/.test(time)) return [];
    return [{name:name.trim(),time:time.slice(0,5),row}];
  });
}
export function DietCycles({athleteId,date,data,water,savingWater}:{
  athleteId:string;date:string;data:ReturnType<typeof useNutritionToday>;water:()=>void;savingWater:boolean
}) {
  const [now,tick]=useState(clock);
  useEffect(()=>{const id=setInterval(()=>tick(clock()),15000);return ()=>clearInterval(id)},[]);
  const [panel,open]=useState("");
  const [level,setLevel]=useState(1);
  const [busy,setBusy]=useState(false);
  const key="ninefit:supplement:"+athleteId+":"+date;
  const [taken,setTaken]=useState(()=>{try{return localStorage.getItem(key)==="1"}catch{return false}});
  const slots=schedule(data.diet?.diet_data);
  const ordered=[...slots].sort((a,b)=>Math.abs(minutes(a.time)-minutes(now))-Math.abs(minutes(b.time)-minutes(now)));
  const hour=minutes(now)/60;
  const fallback=defaults[hour<5?5:hour<10?0:hour<12?1:hour<15?2:hour<18?3:hour<22?4:5];
  const chosen=ordered[0];
  const name=chosen?.name??fallback;
  const outside=data.meals.filter(m=>m.adherence_status==="off_plan").length;
  const done=(label:string)=>data.meals.some(m=>m.meal_name.toLowerCase()===label.toLowerCase());
  const label=(slot:typeof chosen)=>slots.filter(s=>s.name===slot.name).length>1?slot.name+" · "+slot.time:slot.name;
  const suggested=chosen?label(chosen):name;
  const ambiguous=ordered.length>1 && Math.abs(minutes(ordered[0].time)-minutes(now))===Math.abs(minutes(ordered[1].time)-minutes(now));
  const toggle=(id:string)=>open(panel===id?"":id);
  async function log(title:string,slot?:typeof chosen,off=false){
    if(busy || (!off && done(title)))return;
    setBusy(true);
    const value=(field:string)=>{const n=slot?.row[field];return typeof n==="number"&&Number.isFinite(n)&&n>=0?n:null};
    try{
      const result=await saveNutritionLog({athlete_id:athleteId,date,meal_name:title,adherence_status:off?"off_plan":slot?"on_plan":null,
        calories:value("calories"),protein:value("protein"),fat:value("fat"),carbs:value("carbs")});
      open("");setLevel(1);
      toast.success("queued" in result?"Salvo no aparelho para sincronizar":title+" · registrado");
      await data.refresh();
    }catch{toast.error("Não foi possível confirmar a refeição. Confira o diário antes de repetir.")}
    finally{setBusy(false)}
  }
  const items=[
    {title:"Água",hint:"+250 ml",icon:Droplet,color:"155 219 255",count:data.waterMl+" ml",act:water},
    {title:"Refeição",hint:done(suggested)?"Escolher":name,icon:Utensils,color:"255 136 72",count:String(data.meals.length-outside),act:()=>date!==businessDate()||ambiguous||done(suggested)?toggle("meal"):void log(suggested,chosen)},
    {title:"Suplemento",hint:taken?"Registrado":"Registrar",icon:Pill,color:"181 166 255",count:taken?"✓":"–",act:()=>toggle("pill")},
    {title:"Fora do plano",hint:"Estimar",icon:Pizza,color:"250 201 116",count:String(outside),act:()=>toggle("outside")}
  ];
  if(date>businessDate())return null;
  return <div className="space-y-3 rounded-2xl bg-white/[.04] py-4">
    <div className="grid grid-cols-4">
      {items.map(({title,hint,icon:Icon,color,count,act})=><button key={title} type="button" disabled={busy||savingWater} onClick={act} className="flex min-w-0 flex-col items-center gap-1 rounded-xl active:scale-95 disabled:opacity-60">
        <span className="grid size-12 place-items-center rounded-full border sm:size-14" style={{color:"rgb("+color+")",borderColor:"rgb("+color+" / .7)",background:"radial-gradient(circle at 50% 90%,rgb("+color+" / .2), transparent 85%)"}}><Icon size={20}/></span>
        <span className="text-[11px] font-semibold leading-tight [overflow-wrap:anywhere]">{title}</span>
        <span className="text-[10px] leading-tight text-muted-foreground [overflow-wrap:anywhere]">{hint}</span>
        <span className="mt-auto text-xs tabular-nums" style={{color:"rgb("+color+")"}}>{count}</span>
      </button>)}
    </div>
    <div className="border-t border-white/10 px-3 pt-2 text-xs">
      <button className="min-h-11 w-full text-left" onClick={()=>toggle("meal")}>{date!==businessDate()||ambiguous?"Escolha a refeição":(chosen?"Plano · "+chosen.time:"Sugestão pelo horário")+" · "+name} <span className="text-primary"> · Trocar</span></button>
      {panel==="meal" && <div className="grid gap-1">{(slots.length?slots:defaults.map(name=>({name,time:"",row:null}))).map((slot,i)=>{
        const text=label(slot);
        return <button key={i} disabled={busy||done(text)} className="min-h-11 rounded-lg bg-white/5 disabled:opacity-50" onClick={()=>void log(text,slot.row?slot:undefined)}>{slot.time} {slot.name} {done(text)?"✓":""}</button>
      })}</div>}
      {panel==="pill" && <button className="min-h-11 w-full rounded-xl bg-white/10" onClick={()=>{
        try{localStorage.setItem(key,taken?"0":"1");setTaken(!taken);open("");toast.success(taken?"Marcação removida":"Suplemento registrado neste aparelho")}catch{toast.error("Armazenamento indisponível")}
      }}>{taken?"Desfazer marcação":"Já tomei o suplemento"} · neste aparelho</button>}
      {panel==="outside" && <div className="space-y-2">
        <label htmlFor="extra-kcal">Estimativa de calorias · {levels[level]}</label>
        <input id="extra-kcal" className="block h-10 w-full accent-primary" type="range" min={0} max={2} step={1} value={level} aria-valuetext={levels[level]} onChange={e=>setLevel(Number(e.target.value))}/>
        <div className="flex justify-between">{levels.map(x=><span key={x}>{x}</span>)}</div>
        <button disabled={busy} className="min-h-11 w-full rounded-full bg-primary font-bold text-primary-foreground" onClick={()=>void log("Fora do plano · "+levels[level],undefined,true)}>Registrar fora do plano</button>
      </div>}
    </div>
  </div>
}
