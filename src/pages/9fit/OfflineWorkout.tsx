import {useAuth} from '@/contexts/AuthContext';
import {resumableWorkout} from '@/lib/workoutOffline';
import {WorkoutExecution} from '@/components/9fit/WorkoutExecution';
import {Button} from '@/components/ui/button';
import {Navigate,useNavigate} from 'react-router-dom';
export default function OfflineWorkout(){
 const {user,loading}=useAuth();const navigate=useNavigate();
 const snapshot=user?resumableWorkout(user.id):undefined;
 const available=snapshot?.userId===user?.id?snapshot:undefined;
 if(loading&&!user)return <p role="status">Abrindo seu treino salvo…</p>;
 if(!loading && (!user || user.is_anonymous))return <Navigate to="/login" replace />;
 if(!available)return <main className="p-6 space-y-4"><h1 className="font-bold">Treino sem sinal</h1><p>Abra e inicie o treino com internet antes de sair. A sessão ficará salva neste aparelho para retomar sem sinal.</p><Button onClick={()=>navigate('/9fit/train')}>Voltar ao treino</Button></main>;
 return <WorkoutExecution training={available.training as unknown as Parameters<typeof WorkoutExecution>[0]['training']} athleteId={available.athleteId} onBack={()=>navigate('/9fit/train')} onFinish={()=>navigate('/9fit/train')}/>;
}
