export const useProfessorWorkspace=()=>({selected:new URLSearchParams(location.search).get('screen')==='prescribe'?{id:'00000000-0000-4000-8000-000000000001',name:'Aluno QA'}:null,athleteId:null,students:[],loading:false,error:false,link:(path)=>path,retry:()=>{}});

export const ProfessorWorkspaceProvider=({children})=>children;
export const ProfessorScope=({children})=>children;
export const ProfessorStudentBar=()=>null;
