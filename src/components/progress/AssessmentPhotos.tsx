import { useState } from 'react';
import { PrivateStudentPhoto } from '@/components/PrivateStudentPhoto';
import type { AssessmentRow } from '@/services/assessmentHubService';
import { extra } from '@/services/assessmentMetrics';

export function assessmentPhotoPaths(row: AssessmentRow): string[] {
  const photos=extra(row).fotos;
  return Array.isArray(photos) ? [...new Set(photos.filter((p):p is string=>typeof p==='string' && p.startsWith(`${row.athlete_id}/`) && !p.includes('..') && p.length<300))] : [];
}
export function AssessmentPhotos({ row }: { row:AssessmentRow }) {
  const paths = assessmentPhotoPaths(row);
  const [selected, select] = useState<string>();
  if (!paths.length) return null;
  return <section className="aw-card">
    <h3>Fotos desta avaliação</h3>
    <p className="aw-note">As fotos exigem autorização a cada abertura.</p>
    <div className="grid grid-cols-2 gap-3">
      {paths.map((path,index) => <div key={path}>
        <PrivateStudentPhoto path={path} alt={`Foto da avaliação ${index+1}`} className="w-full rounded-xl" />
        <button type="button" className="aw-secondary aw-no-print" onClick={() => select(path)}>Ampliar foto {index+1}</button>
      </div>)}
    </div>
    {selected && paths.includes(selected) && <div>
      <button type="button" onClick={() => select(undefined)}>Fechar ampliação</button>
      <PrivateStudentPhoto path={selected} alt="Foto ampliada" className="w-full object-contain" />
    </div>}
  </section>;
}
