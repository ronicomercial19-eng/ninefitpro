/** Fluxo Staff externo completo: a entrada Staff usa sempre a rota do provedor. */
export const STAFF_FLOW_ROUTE = "/9fit/staff/fluxo";
export const SMART_TREINO_ROUTE = "/9fit/ajuste-treino";
const routes: Record<string,string> = { train:"/9fit/train", smarttreino:SMART_TREINO_ROUTE, smart_treino:SMART_TREINO_ROUTE, hub:"/9fit/hub", staff:STAFF_FLOW_ROUTE, protocols:"/9fit/protocols", protocolos:"/9fit/protocols", foods:"/9fit/dieta", kitchen:"/9fit/dieta", nutri:"/9fit/dieta", primepass:"/9fit/planos", prime_pass:"/9fit/planos", social:"/9fit/community#ranking", healthflix:"/9fit/healthflix", planejamento:"/9fit/planejamento", smart_periodizer:"/9fit/planejamento", ajuste_treino:SMART_TREINO_ROUTE, biblioteca:"/9fit/biblioteca", ron:"/9fit/ron", progress:"/9fit/progresso", progresso:"/9fit/progresso", move:"/9fit/move", store:"/9fit/native-system?app=store", postura_pro:"/9fit/postura-pro", habitflow:"/9fit/habitflow", zap:"/9fit/mensagens", '9zap':"/9fit/mensagens", events:"/9fit/events", community:"/9fit/community", academia:"/9fit/academy", academy:"/9fit/academy", eventos:"/9fit/events", comunidade:"/9fit/community", nexus:"/9fit/nexus" };
export function moduleRoute(module: {key: string; cta_route?: string | null}) {
  if (routes[module.key.toLowerCase()]) return routes[module.key.toLowerCase()];
  const route = module.cta_route;
  return route?.startsWith("/9fit/") && !route.includes("\\") ? route : null;
}
