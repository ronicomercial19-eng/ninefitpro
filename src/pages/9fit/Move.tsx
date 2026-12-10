/// <reference types="google.maps" />
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  MapPin,
  Play,
  Square,
  Pause,
  Share2,
  Timer,
  Zap,
  Gauge,
  Compass,
  Navigation,
  Sparkles,
  Flame,
  Award,
  ChevronRight,
  Volume2,
  VolumeX,
} from "lucide-react";
import html2canvas from "html2canvas";
import { BottomNavigation } from "@/components/9fit/BottomNavigation";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { emitNexus } from "@/services/nexus/nexusBus";
import {
  loadGoogleMaps,
  NINE_FIT_MAP_STYLES,
  getStreetNameFromCoords,
  SOLUTION_ATTRIBUTION_ID,
  getGoogleMapsApiKey,
} from "@/services/googleMapsLoader";
import { useAuth } from "@/contexts/AuthContext";
import { ProgressGraph } from "@/components/9fit/ProgressGraph";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";

import { moveElapsedSeconds, moveDistanceMeters, moveCoordinateDelta, moveWindowSpeed, movePace, isSuspectMove, type MoveSample } from "@/lib/moveMetrics";

type LatLng = { lat: number; lng: number };

const LOCAL_SIMULATION_WAYPOINTS: LatLng[] = [
  { lat: -23.56149, lng: -46.65588 }, 
  { lat: -23.56214, lng: -46.65492 },
  { lat: -23.56298, lng: -46.65365 },
  { lat: -23.56382, lng: -46.65237 },
  { lat: -23.56468, lng: -46.65108 },
  { lat: -23.56554, lng: -46.64979 },
  { lat: -23.56639, lng: -46.64851 },
  { lat: -23.56725, lng: -46.64722 },
  { lat: -23.56811, lng: -46.64593 },
  { lat: -23.56897, lng: -46.64464 },
  { lat: -23.56983, lng: -46.64335 },
  { lat: -23.57069, lng: -46.64206 },
  { lat: -23.57155, lng: -46.64077 },
];

export default function NineFitMove() {
  const showSimulationControls = import.meta.env.DEV;
  const { user } = useAuth();
  const [recentRuns, setRecentRuns] = useState<Array<{ distanceKm: number; durationSeconds: number; date: string }>>([]);
  const [running, setRunning] = useState(false);

  const [isPaused, setIsPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const pausedMsRef = useRef(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const isPausedRef = useRef(false);
  const distanceKmRef = useRef(0);
  const speedSamplesRef = useRef<MoveSample[]>([]);
  const previousFixRef = useRef<{ coordinate: LatLng; timestamp: number } | null>(null);
  const frozenSecondsRef = useRef<number | null>(null);
  const simProgressRef = useRef(0);
  useEffect(() => { isPausedRef.current = isPaused; }, [isPaused]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [currentStreet, setCurrentStreet] = useState("Aguardando sinal GPS...");
  const [currentNeighborhood, setCurrentNeighborhood] = useState("");
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [fallbackCenter, setFallbackCenter] = useState<LatLng | null>(null);
  const [lastFixAt, setLastFixAt] = useState<number | null>(null);
  const lastCoordinateAtRef = useRef<number | null>(null);
  useEffect(() => {
    if (!lastFixAt) return;
    const timer = window.setTimeout(() => { setGpsAccuracy(null); setCurrentStreet('Aguardando sinal GPS…'); }, 20000);
    return () => clearTimeout(timer);
  }, [lastFixAt]);
  const [activitySaved, setActivitySaved] = useState(false);
  const [isSimulationMode, setIsSimulationMode] = useState(false);
  const [saveFailed,setSaveFailed]=useState(false);
  const [savingActivity,setSavingActivity]=useState(false);
  const savingRef=useRef(false);
  const sessionRef=useRef<{id:string;userId:string;recordedAt?:string}|null>(null);
  const currentUserRef=useRef(user?.id);currentUserRef.current=user?.id;
  const [voiceAudio, setVoiceAudio] = useState(true);
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "error">("loading");
  const [mapAttempt, setMapAttempt] = useState(0);
  const [staticMapUrl, setStaticMapUrl] = useState<string | null>(null);

  useEffect(() => {
    console.log("[NineFitMove] Verificando VITE_GOOGLE_MAPS_API_KEY:", import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? "Definida" : "VAZIA ou INDEFINIDA");
  }, []);

  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const currentMarkerRef = useRef<google.maps.Marker | null>(null);
  const startMarkerRef = useRef<google.maps.Marker | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const simIntervalRef = useRef<number | null>(null);
  const simIndexRef = useRef(0);
  const pathCoordinatesRef = useRef<LatLng[]>([]);
  const lastCoordRef = useRef<LatLng | null>(null);
  const lastGeocodeTimeRef = useRef(0);
  const lastGeocodedCoordRef = useRef<LatLng | null>(null);
  const captureCardRef = useRef<HTMLDivElement>(null);

  useEffect(()=>{
    if(sessionRef.current && sessionRef.current.userId!==user?.id){
      if(watchIdRef.current!==null)navigator.geolocation.clearWatch(watchIdRef.current);
      if(simIntervalRef.current!==null)window.clearInterval(simIntervalRef.current);
      watchIdRef.current=null;simIntervalRef.current=null;sessionRef.current=null;
      setRunning(false);setActivitySaved(false);setSaveFailed(false);setSeconds(0);setDistanceKm(0);
    }
  },[user?.id]);

  const generateStaticMapUrl = async (path: LatLng[]) => {
    try {
      const apiKey = await getGoogleMapsApiKey();
      const maxPoints = 50;
      const sampled = path.length <= maxPoints 
        ? path 
        : path.filter((_, i) => i % Math.floor(path.length / maxPoints) === 0);
      
      const pathStr = `path=color:0xff6b2c|weight:5|${sampled.map(p => `${p.lat},${p.lng}`).join('|')}`;
      return `https://maps.googleapis.com/maps/api/staticmap?size=600x300&${pathStr}&key=${apiKey}`;
    } catch (e) {
      console.error("[NineFitMove] Erro ao gerar mapa estático:", e);
      return null;
    }
  };

  useEffect(() => {
    if (!user?.id) { setRecentRuns([]); return; }
    let active = true;
    setRecentRuns([]);
    void (supabase as any).from('bio_activity_logs').select('id,distance_m,recorded_at,duration_seconds').eq('user_id',user.id).eq('source','move_gps').gte('distance_m',200).gte('duration_seconds',120).order('recorded_at',{ascending:false}).limit(10).then(({data,error}:any)=>{
      if(!active)return;
      if(error){toast.error('Não foi possível carregar seu histórico de corridas.');return;}
      const rows=(data||[]).map((row:any)=>({distanceKm:Number(row.distance_m||0)/1000,durationSeconds:row.duration_seconds,date:row.recorded_at})).filter((row:any)=>row.distanceKm>0);
      setRecentRuns(rows);
    });
    return () => { active = false; };
  }, [user?.id, activitySaved]);

  useEffect(() => {
    let mounted = true;

    async function initMap() {
      setMapStatus("loading");
      try {
        console.log("[NineFitMove] Iniciando carregamento do mapa...");
        
        const g = await loadGoogleMaps();
        console.log("[NineFitMove] Bibliotecas do Google Maps carregadas.");

        if (!mounted || !mapElementRef.current) {
          console.log("[NineFitMove] Componente desmontado ou ref nulo.");
          return;
        }

        const defaultCenter = { lat: -23.56149, lng: -46.65588 };
        
        console.log("[NineFitMove] Criando instância de g.maps.Map...");
        const map = new g.maps.Map(mapElementRef.current, {
          center: defaultCenter,
          zoom: 17,
          styles: NINE_FIT_MAP_STYLES,
          disableDefaultUI: true,
          zoomControl: false,
          gestureHandling: "greedy",
          mapId: undefined,
          internalUsageAttributionIds: [SOLUTION_ATTRIBUTION_ID],
        } as any);

        mapInstanceRef.current = map;
        console.log("[NineFitMove] Instância do mapa criada com sucesso.");
        setMapStatus("ready");
        
        polylineRef.current = new g.maps.Polyline({
          map,
          path: [],
          strokeColor: "#ff6b2c",
          strokeOpacity: 0.95,
          strokeWeight: 6,
        });

        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (!mounted || !mapInstanceRef.current) return;
              const posLatLng = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              };
              mapInstanceRef.current.setCenter(posLatLng);
              updateStreetName(posLatLng.lat, posLatLng.lng, true);
            },
            (err) => {
              console.error("[NineFitMove] Erro ao obter posição inicial:", err);
            },
            { enableHighAccuracy: true, timeout: 5000 }
          );
        }
      } catch (err) {
        if (!mounted) return;
        setMapStatus("error");
        console.error("[NineFitMove] Falha crítica ao inicializar mapa:", err);
        toast.error("Não foi possível carregar o Google Maps. Verifique sua conexão.");
      }
    }

    initMap();

    return () => {
      mounted = false;
      polylineRef.current?.setMap(null);
      currentMarkerRef.current?.setMap(null);
      startMarkerRef.current?.setMap(null);
      if (mapInstanceRef.current) window.google?.maps.event.clearInstanceListeners(mapInstanceRef.current);
      mapInstanceRef.current = null;
      polylineRef.current = null;
      currentMarkerRef.current = null;
      startMarkerRef.current = null;
    };
  }, [mapAttempt]);

  useEffect(() => () => {
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    if (simIntervalRef.current !== null) window.clearInterval(simIntervalRef.current);
  }, []);

  useEffect(() => {
    if (!running || isPaused) return;
    const repaintClock = () => {
      if (startedAtRef.current === null) return;
      setSeconds(moveElapsedSeconds(Date.now(), startedAtRef.current, pausedMsRef.current, pauseStartedAtRef.current));
    };
    repaintClock();
    const interval = window.setInterval(repaintClock, 1000);
    document.addEventListener('visibilitychange', repaintClock);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', repaintClock); };
  }, [running, isPaused]);

  const updateStreetName = useCallback(
    async (lat: number, lng: number, force = false) => {
      const now = Date.now();
      if (!force && now - lastGeocodeTimeRef.current < 8000) return;

      if (lastGeocodedCoordRef.current && !force) {
        const dLat = Math.abs(lat - lastGeocodedCoordRef.current.lat);
        const dLng = Math.abs(lng - lastGeocodedCoordRef.current.lng);
        if (dLat < 0.00025 && dLng < 0.00025) return;
      }

      lastGeocodeTimeRef.current = now;
      lastGeocodedCoordRef.current = { lat, lng };

      const res = await getStreetNameFromCoords(lat, lng);
      setCurrentStreet(res.street);
      setCurrentNeighborhood(res.neighborhood);
    },
    []
  );

  const handleNewCoordinate = useCallback(
    (lat: number, lng: number, _speedMps?: number | null, accuracy?: number | null, timestamp = Date.now()) => {
      setLastFixAt(Date.now());
      setGpsError(null);
      const center = { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
      setFallbackCenter(previous => previous?.lat === center.lat && previous?.lng === center.lng ? previous : center);
      const currentLatLng = { lat, lng };

      if (accuracy !== undefined && accuracy !== null) {
        setGpsAccuracy(Math.round(accuracy));
      }

      // Paused fixes move only the marker; the next active fix establishes a new baseline.
      if (isPausedRef.current) {
        currentMarkerRef.current?.setPosition(currentLatLng);
        lastCoordRef.current = null;
        lastCoordinateAtRef.current = null;
        previousFixRef.current = null;
        return;
      }
      if (frozenSecondsRef.current !== null) return;
      if (!Number.isFinite(timestamp) || !Number.isFinite(lat) || !Number.isFinite(lng)
        || (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 25))) return;

      let deltaMeters = 0;
      const previousFix = previousFixRef.current;
      if (previousFix && moveCoordinateDelta(previousFix.coordinate, currentLatLng, previousFix.timestamp, timestamp, accuracy ?? 0) === null) return;
      if (lastCoordRef.current && lastCoordinateAtRef.current !== null) {
        const delta = moveCoordinateDelta(lastCoordRef.current, currentLatLng, lastCoordinateAtRef.current, timestamp, accuracy ?? 0);
        if (delta === null) return;
        deltaMeters = delta;
      }
      const samples = speedSamplesRef.current;
      if (samples.length && timestamp <= samples[samples.length - 1].timestamp) return;
      previousFixRef.current = { coordinate: currentLatLng, timestamp };
      distanceKmRef.current += deltaMeters / 1000;
      setDistanceKm(distanceKmRef.current);
      samples.push({ timestamp, distanceMeters: distanceKmRef.current * 1000 });
      const smoothedSpeed = moveWindowSpeed(samples, timestamp);
      setCurrentSpeedKmh(smoothedSpeed);
      if (startedAtRef.current !== null
        && moveElapsedSeconds(Date.now(), startedAtRef.current, pausedMsRef.current, pauseStartedAtRef.current) >= 5) {
        setMaxSpeedKmh(previous => Math.max(previous, smoothedSpeed));
      }

      // Keep the distance anchor until meaningful movement exceeds GPS jitter.
      const appendToRoute = lastCoordRef.current === null || deltaMeters > 0;
      if (appendToRoute) {
        pathCoordinatesRef.current.push(currentLatLng);
        lastCoordRef.current = currentLatLng;
        lastCoordinateAtRef.current = timestamp;
      }

      // GPS tracking is independent of the Google Maps renderer.
      const g = window.google;
      if (!g?.maps || !mapInstanceRef.current) { setCurrentStreet('GPS ativo · mapa alternativo'); return; }
      const currentGoogleLatLng = new g.maps.LatLng(lat, lng);

      if (appendToRoute && polylineRef.current) {
        polylineRef.current.getPath().push(currentGoogleLatLng);
      }

      if (!startMarkerRef.current) {
        startMarkerRef.current = new g.maps.Marker({
          position: currentLatLng,
          map: mapInstanceRef.current,
          title: "Largada 9FIT",
          icon: {
            path: g.maps.SymbolPath.CIRCLE,
            fillColor: "#22c55e",
            fillOpacity: 1,
            strokeWeight: 3,
            strokeColor: "#ffffff",
            scale: 7,
          },
        });
      }

      if (!currentMarkerRef.current) {
        currentMarkerRef.current = new g.maps.Marker({
          position: currentLatLng,
          map: mapInstanceRef.current,
          title: "Sua Posição Atual",
          zIndex: 999,
          icon: {
            path: g.maps.SymbolPath.FORWARD_CLOSED_ARROW,
            fillColor: "#ff6b2c",
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: "#ffffff",
            scale: 6,
          },
        });
      } else {
        currentMarkerRef.current.setPosition(currentLatLng);
      }

      mapInstanceRef.current.panTo(currentLatLng);

      updateStreetName(lat, lng);
    },
    [updateStreetName]
  );

  const startRealGps = () => {
    if(!user)return toast.error('Entre para iniciar uma atividade.');
    if(saveFailed)return toast.error('Salve a atividade pendente antes de iniciar outra.');
    sessionRef.current={id:crypto.randomUUID(),userId:user.id};setSaveFailed(false);
    if (!("geolocation" in navigator)) {
      toast.error("Geolocalização não suportada neste navegador.");
      return;
    }

    startedAtRef.current = Date.now();
    pausedMsRef.current = 0;
    pauseStartedAtRef.current = null;
    frozenSecondsRef.current = null;
    isPausedRef.current = false;
    distanceKmRef.current = 0;
    speedSamplesRef.current = [];
    previousFixRef.current = null;
    lastCoordinateAtRef.current = null;
    setActivitySaved(false);
    setDistanceKm(0);
    setSeconds(0);
    setCurrentSpeedKmh(0);
    setMaxSpeedKmh(0);
    pathCoordinatesRef.current = [];
    lastCoordRef.current = null;
    lastCoordinateAtRef.current = null;
    setGpsAccuracy(null); setGpsError(null); setLastFixAt(null);

    if (polylineRef.current) {
      polylineRef.current.setPath([]);
    }
    if (startMarkerRef.current) {
      startMarkerRef.current.setMap(null);
      startMarkerRef.current = null;
    }
    if (currentMarkerRef.current) {
      currentMarkerRef.current.setMap(null);
      currentMarkerRef.current = null;
    }

    setIsSimulationMode(false);
    setRunning(true);
    setIsPaused(false);
    toast.success("GPS ligado! Rastreamento em tempo real ativado.");

    const options: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000,
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        console.log("[NineFitMove] GPS Success:", {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          timestamp: pos.timestamp
        });
        handleNewCoordinate(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.speed,
          pos.coords.accuracy,
          pos.timestamp
        );
      },
      (err) => {
        console.error("[NineFitMove] GPS Error:", {
          code: err.code,
          message: err.message,
          timestamp: Date.now()
        });
        setGpsAccuracy(null);
        let msg = "Aguardando sinal GPS.";
        if (err.code === err.PERMISSION_DENIED) msg = "Permissão de localização negada.";
        if (err.code === err.POSITION_UNAVAILABLE) msg = "Sinal de GPS indisponível.";
        setGpsError(msg);
        setCurrentStreet(msg);
        if (err.code === err.PERMISSION_DENIED) {
          setRunning(false);
          if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        toast.warning(msg);
      },
      options
    );
  };

  const startSimulation = () => {
    if(!user)return toast.error('Entre para iniciar uma atividade.');
    if(saveFailed)return toast.error('Salve a atividade pendente antes de iniciar outra.');
    sessionRef.current={id:crypto.randomUUID(),userId:user.id};setSaveFailed(false);
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    startedAtRef.current = Date.now();
    pausedMsRef.current = 0;
    pauseStartedAtRef.current = null;
    frozenSecondsRef.current = null;
    isPausedRef.current = false;
    distanceKmRef.current = 0;
    speedSamplesRef.current = [];
    previousFixRef.current = null;
    lastCoordinateAtRef.current = null;
    setActivitySaved(false);
    setDistanceKm(0);
    setSeconds(0);
    setCurrentSpeedKmh(0);
    setMaxSpeedKmh(0);
    setIsSimulationMode(true);
    setRunning(true);
    setIsPaused(false);
    pathCoordinatesRef.current = [];
    lastCoordRef.current = null;

    if (polylineRef.current) {
      polylineRef.current.setPath([]);
    }
    if (startMarkerRef.current) {
      startMarkerRef.current.setMap(null);
      startMarkerRef.current = null;
    }
    if (currentMarkerRef.current) {
      currentMarkerRef.current.setMap(null);
      currentMarkerRef.current = null;
    }

    toast.info("Simulação local ativada.");

    simIndexRef.current = 0;
    simProgressRef.current = 0;
    const firstPoint = LOCAL_SIMULATION_WAYPOINTS[0];
    handleNewCoordinate(firstPoint.lat, firstPoint.lng, 3.2, 5, Date.now());

    simIntervalRef.current = window.setInterval(() => {
      if (isPausedRef.current) return;
      const from = LOCAL_SIMULATION_WAYPOINTS[simIndexRef.current];
      const to = LOCAL_SIMULATION_WAYPOINTS[(simIndexRef.current + 1) % LOCAL_SIMULATION_WAYPOINTS.length];
      const simulatedSpeedMps = 2.9 + Math.sin(simIndexRef.current) * 0.4;
      simProgressRef.current = Math.min(1, simProgressRef.current + simulatedSpeedMps * 2.5 / moveDistanceMeters(from, to));
      const fraction = simProgressRef.current;
      handleNewCoordinate(from.lat + (to.lat - from.lat) * fraction, from.lng + (to.lng - from.lng) * fraction, simulatedSpeedMps, 4, Date.now());
      if (fraction >= 1) { simIndexRef.current = (simIndexRef.current + 1) % LOCAL_SIMULATION_WAYPOINTS.length; simProgressRef.current = 0; }
    }, 2500);
  };

  const togglePause = () => {
    const now = Date.now();
    const next = !isPausedRef.current;
    if (next) {
      pauseStartedAtRef.current = now;
      if (startedAtRef.current !== null) setSeconds(moveElapsedSeconds(now, startedAtRef.current, pausedMsRef.current, now));
      toast.info("Corrida pausada.");
    } else {
      if (pauseStartedAtRef.current !== null) pausedMsRef.current += now - pauseStartedAtRef.current;
      pauseStartedAtRef.current = null;
      toast.success("Corrida retomada!");
    }
    lastCoordRef.current = null;
    lastCoordinateAtRef.current = null;
    speedSamplesRef.current = [];
    previousFixRef.current = null;
    isPausedRef.current = next;
    setIsPaused(next);
  };

  const stopAndSave = async () => {
    if(savingRef.current || activitySaved)return;
    const durationSeconds = frozenSecondsRef.current ?? (startedAtRef.current === null ? seconds
      : moveElapsedSeconds(Date.now(), startedAtRef.current, pausedMsRef.current, pauseStartedAtRef.current));
    frozenSecondsRef.current = durationSeconds;
    const savedDistanceKm = distanceKmRef.current;
    setSeconds(durationSeconds);
    setRunning(false);setIsPaused(false);isPausedRef.current=false;
    if(watchIdRef.current!==null){navigator.geolocation.clearWatch(watchIdRef.current);watchIdRef.current=null;}
    if(simIntervalRef.current!==null){window.clearInterval(simIntervalRef.current);simIntervalRef.current=null;}
    if(isSimulationMode){toast.info('Simulação encerrada. Nenhuma atividade real ou recompensa foi registrada.');return;}
    const session=sessionRef.current;
    if(!session || session.userId!==currentUserRef.current)return toast.error('A conta da atividade mudou. Entre na conta original.');
    if(!Number.isFinite(savedDistanceKm) || !Number.isFinite(durationSeconds))return toast.error('Ainda não há distância válida para salvar.');
    const suspect = isSuspectMove(savedDistanceKm, durationSeconds);
    savingRef.current=true;setSavingActivity(true);setSaveFailed(false);
    try{
      const {data:auth,error:authError}=await supabase.auth.getUser();
      if(authError || auth.user?.id!==session.userId)throw new Error('session_changed');
      session.recordedAt ||= new Date().toISOString();
      const row={id:session.id,user_id:session.userId,distance_m:Math.round(savedDistanceKm*1000),duration_seconds:durationSeconds,calories:Math.round(savedDistanceKm*65),source:suspect?'move_gps_suspect':'move_gps',recorded_at:session.recordedAt};
      const {error}=await (supabase as any).from('bio_activity_logs').insert(row).select('id').single();
      if(error){
        if(error.code!=='23505')throw error;
        const {data:receipt,error:readError}=await supabase.from('bio_activity_logs').select('id').eq('id',session.id).eq('user_id',session.userId).single();
        if(readError || !receipt)throw readError || new Error('receipt_missing');
      }
      if(currentUserRef.current!==session.userId)return;
      // Server history is authoritative; an old anonymous cache is never imported.
      if (!suspect) try{localStorage.setItem(`9fit_move_history:${session.userId}`,JSON.stringify([row]));}catch{/* Optional cache. */}
      setActivitySaved(true);
      if (!suspect) emitNexus('9fit:run:finished',{distanceKm:savedDistanceKm,durationMinutes:Math.round(durationSeconds/60)});
      window.dispatchEvent(new Event('9fit:user-state-invalidated'));
      if (suspect) toast.warning('Atividade fora do padrão: salva como suspeita e fora do seu histórico.');
      else toast.success('Atividade registrada no seu histórico. Calorias são uma estimativa.');
      const map=await generateStaticMapUrl(pathCoordinatesRef.current);
      if(currentUserRef.current===session.userId)setStaticMapUrl(map);
    }catch(error){
      if(currentUserRef.current===session.userId){setSaveFailed(true);toast.error('Não foi possível confirmar a gravação. Sua atividade continua nesta tela para tentar novamente.');}
    }finally{savingRef.current=false;setSavingActivity(false);}
  };

  const recenterMap = () => {
    if (lastCoordRef.current && mapInstanceRef.current) {
      mapInstanceRef.current.panTo(lastCoordRef.current);
      mapInstanceRef.current.setZoom(17);
      toast.info("Câmera centralizada na sua posição.");
    }
  };

  const formattedPace = useMemo(() => {
    return distanceKm > 0 && seconds > 0 ? movePace(distanceKm / (seconds / 3600), 0) : '—';
  }, [distanceKm, seconds]);

  const livePace = movePace(currentSpeedKmh);

  const formattedTime = useMemo(() => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [seconds]);

  const estimatedCalories = Math.round(distanceKm * 65);

  const share = async () => {
    const text = `🔥 Minha corrida no 9FIT MOVE:\n📍 ${currentStreet}\n📏 ${distanceKm.toFixed(2)} km em ${formattedTime}\n⚡ Ritmo médio: ${formattedPace} /km\n🔥 ${estimatedCalories} kcal gastas!`;
    try {
      const canvas = captureCardRef.current
        ? await html2canvas(captureCardRef.current, { backgroundColor: "#0c0d12" })
        : null;
      const blob = canvas
        ? await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
        : null;

      if (navigator.share && blob && typeof File !== "undefined") {
        await navigator.share({
          title: "9FIT MOVE · Corrida GPS",
          text,
          files: [new File([blob], "9fit-corrida.png", { type: "image/png" })],
        });
      } else if (navigator.share) {
        await navigator.share({ title: "9FIT MOVE · Corrida GPS", text });
      } else {
        await navigator.clipboard?.writeText(text);
        toast.success("Resumo da corrida copiado para a área de transferência!");
      }
    } catch {
      toast.info("Compartilhamento finalizado.");
    }
  };

  return (
    <div className="min-h-screen bg-[#07080b] pb-28 text-foreground selection:bg-primary/30">
      <StudentSectionHeader kicker="9FIT // MOVE · GPS" title="Move" description="Rastreamento de corrida e caminhada em tempo real com Google Maps." actions={<div className="flex items-center gap-2"><span className="hidden rounded-md border border-[#5BC8E8]/30 bg-[#5BC8E8]/15 px-2 py-1 text-[9px] font-data uppercase tracking-wider text-[#5BC8E8] sm:inline">Google Maps</span><button type="button" onClick={() => setVoiceAudio(!voiceAudio)} className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-muted-foreground transition hover:border-primary/40 hover:text-primary" title={voiceAudio ? "Áudio ativo" : "Áudio silenciado"}>{voiceAudio ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4" />}</button></div>} />

      {!running && <section className="mx-5 mb-4 rounded-2xl border border-primary/25 bg-primary/[0.06] p-4" aria-label="Sugestão da próxima corrida">
        <p className="text-[10px] font-mono uppercase tracking-widest text-primary">SUA PRÓXIMA SESSÃO</p>
        {recentRuns.length ? <><p className="mt-1 text-sm font-semibold text-white">Use seu histórico como referência, sem aumentar a carga automaticamente.</p><p className="mt-1 text-xs text-neutral-400">Último registro: {recentRuns[0].distanceKm.toFixed(2)} km · {recentRuns[0].date ? new Date(recentRuns[0].date).toLocaleDateString('pt-BR') : 'data indisponível'}. Repita uma distância confortável ou escolha uma caminhada leve.</p></> : <><p className="mt-1 text-sm font-semibold text-white">Comece com uma caminhada confortável.</p><p className="mt-1 text-xs text-neutral-400">Seu histórico ainda não tem corridas registradas. A primeira atividade cria uma referência para suas próximas sessões.</p></>}
      </section>}

      {/* RUA ATUAL DETECTADA EM TEMPO REAL PELO GOOGLE GEOCODER */}
      <div className="mx-5 mb-3 rounded-2xl bg-gradient-to-r from-primary/15 via-[#0e1017] to-black border border-primary/30 p-3.5 shadow-lg flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary/20 border border-primary/40 flex items-center justify-center text-primary shrink-0 shadow-inner">
            <MapPin className="w-5 h-5 animate-bounce" />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-mono uppercase tracking-wider text-primary font-bold block">
              RUA EM TEMPO REAL (GEOCODER)
            </span>
            <p className="text-sm font-bold text-white truncate">{currentStreet}</p>
            {currentNeighborhood && (
              <p className="text-[11px] text-neutral-400 truncate">{currentNeighborhood}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0">
          <span className="text-[9px] font-mono text-neutral-400 uppercase">PRECISÃO</span>
          <span className="text-xs font-mono font-bold text-[#5BC8E8]">
            {isSimulationMode ? 'Simulação' : gpsError ? 'Sem sinal' : gpsAccuracy !== null ? `±${gpsAccuracy} m` : 'Aguardando sinal'}
          </span>
        </div>
      </div>

      {/* PAINEL CENTRAL DO GOOGLE MAPS EM TEMPO REAL */}
      <div ref={captureCardRef} className="mx-5 relative rounded-2xl overflow-hidden border border-white/15 bg-[#0b0d13] shadow-2xl h-[330px]">
        {/* Container do Mapa */}
        <div ref={mapElementRef} className="w-full h-full" />
        {mapStatus === "error" && <iframe
          title="Mapa alternativo OpenStreetMap"
          className="absolute inset-0 h-full w-full border-0"
          src={fallbackCenter
            ? `https://www.openstreetmap.org/export/embed.html?bbox=${fallbackCenter.lng-0.008},${fallbackCenter.lat-0.006},${fallbackCenter.lng+0.008},${fallbackCenter.lat+0.006}&layer=mapnik&marker=${fallbackCenter.lat},${fallbackCenter.lng}`
            : 'https://www.openstreetmap.org/export/embed.html?bbox=-180,-80,180,80&layer=mapnik'}
        />}
        {mapStatus === "loading" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#0b0d13] px-6 text-center" role="status" aria-live="polite">
            <MapPin className="h-7 w-7 text-primary" aria-hidden="true" />
            <p className="text-sm text-neutral-300">
              Carregando mapa…
            </p>
          </div>
        )}
        {mapStatus === 'error' && <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/85 p-3 text-xs text-white">
          <p>Mapa alternativo · © OpenStreetMap. O GPS continua registrando sua atividade.</p>
          {!fallbackCenter && <p>Inicie o GPS para centralizar o mapa.</p>}
          <button className="mt-2 min-h-10 text-primary" onClick={() => setMapAttempt(attempt => attempt+1)}>Tentar Google Maps novamente</button>
        </div>}

        {/* Overlay Superior Esquerdo: Status do GPS */}
        <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/75 backdrop-blur-md px-3 py-1.5 border border-white/10 text-xs shadow-md">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              running ? "bg-[#5BC8E8] animate-ping" : "bg-neutral-500"
            }`}
          />
          <span className="font-mono text-[11px] font-bold text-neutral-200">
            {running
              ? isPaused
                ? "PAUSADO"
                : isSimulationMode
                ? "SIMULAÇÃO GPS ATIVA"
                : gpsAccuracy === null ? "AGUARDANDO SINAL" : "GPS REAL ATIVO"
              : "GPS EM ESPERA"}
          </span>
        </div>

        {/* Botão Flutuante de Recentralizar Mapa */}
        <button
          type="button"
          onClick={recenterMap}
          className="absolute right-3 top-3 w-9 h-9 rounded-full bg-black/75 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:text-primary transition-colors shadow-md"
          title="Recentralizar na minha localização"
        >
          <Navigation className="w-4 h-4 text-primary" />
        </button>

        {/* Overlay Inferior: Velocímetro HUD sobre o Mapa */}
        <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/85 backdrop-blur-md border border-white/10 p-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-primary" />
            <div>
              <span className="text-[9px] font-mono text-muted-foreground uppercase block">VELOCIDADE</span>
              <span className="text-base font-bold font-mono text-white">
                {currentSpeedKmh.toFixed(1)} <span className="text-[10px] text-primary">km/h</span>
              </span>
            </div>
          </div>

          <div className="h-6 w-px bg-white/10" />

          <div>
            <span className="text-[9px] font-mono text-muted-foreground uppercase block">RITMO</span>
            <span className="text-base font-bold font-mono text-white">
              {livePace} <span className="text-[10px] text-neutral-400">/km</span>
            </span>
          </div>

          <div className="h-6 w-px bg-white/10" />

          <div>
            <span className="text-[9px] font-mono text-muted-foreground uppercase block">CALORIAS</span>
            <span className="text-base font-bold font-mono text-primary flex items-center gap-1">
              <Flame className="w-3 h-3 text-orange-500" />
              {estimatedCalories}
            </span>
          </div>
        </div>
      </div>

      {/* MÉTRICAS PRINCIPAIS (STAT CARDS) */}
      <div className="mx-5 mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center shadow-md">
          <div className="flex justify-center text-primary mb-1">
            <Compass className="w-4 h-4" />
          </div>
          <p className="text-[9px] font-mono tracking-widest text-muted-foreground uppercase">DISTÂNCIA</p>
          <p className="mt-0.5 text-xl font-extrabold font-mono text-white">
            {distanceKm.toFixed(2)}
            <span className="text-xs text-primary ml-0.5">km</span>
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center shadow-md">
          <div className="flex justify-center text-primary mb-1">
            <Timer className="w-4 h-4" />
          </div>
          <p className="text-[9px] font-mono tracking-widest text-muted-foreground uppercase">TEMPO</p>
          <p className="mt-0.5 text-xl font-extrabold font-mono text-white">{formattedTime}</p>
          <p className="mt-1 text-[9px] font-mono text-muted-foreground"><span className="block">RITMO MÉDIO</span>médio {formattedPace}/km</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center shadow-md">
          <div className="flex justify-center text-primary mb-1">
            <Zap className="w-4 h-4" />
          </div>
          <p className="text-[9px] font-mono tracking-widest text-muted-foreground uppercase">VELOC. MÁX</p>
          <p className="mt-0.5 text-xl font-extrabold font-mono text-white">
            {maxSpeedKmh.toFixed(1)}
            <span className="text-[10px] text-neutral-400 ml-0.5">km/h</span>
          </p>
        </div>
      </div>

      {/* BOTÕES DE CONTROLE DA CORRIDA */}
      <div className="mx-5 mt-4 space-y-2.5">
        {saveFailed && <button type="button" disabled={savingActivity} onClick={()=>void stopAndSave()} className="w-full rounded-xl border border-primary p-4 text-primary">{savingActivity?'Salvando…':'Tentar salvar atividade novamente'}</button>}
        {!running ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={startRealGps} disabled={savingActivity || saveFailed}
              className="w-full py-4 rounded-xl font-bold bg-primary text-primary-foreground hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/25 text-sm cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              LIGAR O GPS & INICIAR
            </button>
            {showSimulationControls && (
              <button
                type="button"
                onClick={startSimulation} disabled={savingActivity || saveFailed}
                className="w-full py-4 rounded-xl font-semibold border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Simulação local
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={togglePause}
              className="py-3.5 rounded-xl font-semibold border border-white/20 bg-white/10 text-white hover:bg-white/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
              {isPaused ? "Retomar" : "Pausar"}
            </button>
            <button
              type="button"
              onClick={stopAndSave}
              className="py-3.5 rounded-xl font-bold bg-red-600 hover:bg-red-500 text-white active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm shadow-lg shadow-red-600/30 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              Finalizar Corrida
            </button>
          </div>
        )}

        {activitySaved && (
          <div className="pt-2 flex flex-col gap-2">
            {staticMapUrl && (
              <div className="rounded-xl overflow-hidden border border-white/10 mb-2">
                <img src={staticMapUrl} alt="Mapa da rota" className="w-full h-auto" />
              </div>
            )}
            <ProgressGraph />
            <button
              type="button"
              onClick={share}
              className="w-full py-3 rounded-xl border border-primary/40 text-primary hover:bg-primary/10 font-semibold flex items-center justify-center gap-2 text-xs transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Compartilhar Resumo da Rota
            </button>
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("9fit:open-ron-concierge", {
                    detail: {
                      prompt: `Acabei de completar uma corrida no MOVE: ${distanceKm.toFixed(
                        2
                      )}km em ${formattedTime} na rua ${currentStreet}. Qual o melhor protocolo de descompressão e nutrição agora?`,
                    },
                  })
                );
              }}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-primary/20 via-primary/10 to-transparent border border-primary/30 text-white hover:border-primary font-bold flex items-center justify-between px-4 text-xs transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                Pedir Análise Pós-Corrida ao RON IA
              </span>
              <ChevronRight className="w-4 h-4 text-primary" />
            </button>
          </div>
        )}
      </div>

      <div className="mx-5 mt-5 p-3.5 rounded-xl bg-white/[0.02] border border-white/10 text-xs text-neutral-400">
        <div className="flex items-center gap-2 text-white font-semibold mb-1">
          <Award className="w-4 h-4 text-primary" />
          <span>Diretriz Biomecânica 9FIT</span>
        </div>
        <p className="leading-relaxed">
          Mantenha a cadência entre 165 e 175 passos por minuto para diminuir a força de impacto
          nas articulações dos joelhos e quadril. A respiração ritmada 3:3 otimiza a oxigenação.
        </p>
      </div>

      <BottomNavigation />
    </div>
  );
}
