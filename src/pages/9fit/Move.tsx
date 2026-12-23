import { MoveRoutePreview } from '@/components/9fit/MoveRoutePreview';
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
import { useQuery } from "@tanstack/react-query";
import { buildRunPlan, runReadiness, RunGuide, formatPace, segmentAt, type RunDistance, type RunPlan, type GuideSample } from "@/lib/runGuidance";
import { speak, primeVoice, stopSpeaking, voiceSupported } from "@/lib/runVoice";
import { parseRunGoal, guidedHistoryMetrics, crossedRunSplits, type GuidedHistoryRow, type RunSplit } from "@/lib/moveGuidedSession";
import { withTimeout } from "@/lib/withTimeout";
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
import { RunShareSheet } from "@/components/9fit/RunShareCard";
import { StudentSectionHeader } from "@/components/9fit/StudentSectionHeader";

import { moveElapsedSeconds, moveDistanceMeters, moveCoordinateDelta, createRunSpeedFilter, movePace, isSuspectMove } from "@/lib/moveMetrics";

type LatLng = { lat: number; lng: number };

// Fixes worse than this are dropped; the distance threshold already scales with accuracy.
const MAX_FIX_ACCURACY_M = 35;
// A pause in GPS fixes longer than this (screen sleep, tunnel) must not feed speed calculations.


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
  const [runMode, setRunMode] = useState<'free' | 'guided'>('free');
  const [guideDistance, setGuideDistance] = useState<RunDistance>(10);
  const [guideGoal, setGuideGoal] = useState<'finish' | 'time'>('finish');
  const [goalInput, setGoalInput] = useState('55:00');
  const [activePlan, setActivePlan] = useState<RunPlan | null>(null);
  const [lastCue, setLastCue] = useState('Aguardando a primeira leitura válida do GPS.');
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const guideRef = useRef<RunGuide | null>(null);
  const activePlanRef = useRef<RunPlan | null>(null);
  const splitsRef = useRef<RunSplit[]>([]);
  const splitSampleRef = useRef({ distanceKm: 0, elapsedSec: 0 });
  const splitBoundaryRef = useRef(0);
  const [splits, setSplits] = useState<RunSplit[]>([]);
  const [guidedFinished, setGuidedFinished] = useState(false);
  const [finishMessage, setFinishMessage] = useState('');
  const [wakeNotice, setWakeNotice] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const [touchLocked, setTouchLocked] = useState(false);
  const unlockTimerRef = useRef<number | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const pausedMsRef = useRef(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const isPausedRef = useRef(false);
  const distanceKmRef = useRef(0);
  const speedFilter = useRef(createRunSpeedFilter());
  const previousFixRef = useRef<{ coordinate: LatLng; timestamp: number } | null>(null);
  const frozenSecondsRef = useRef<number | null>(null);
  const simProgressRef = useRef(0);
  const speedKmhRef = useRef<number | null>(null);
  const lastAcceptedFixAtRef = useRef<number | null>(null);
  useEffect(() => { isPausedRef.current = isPaused; }, [isPaused]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number | null>(null);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState<number | null>(null);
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
  const [savedAsSuspect, setSavedAsSuspect] = useState(false);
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

  const guidanceHistory = useQuery({
    queryKey: ['move-guidance-history', user?.id, activitySaved],
    enabled: !!user?.id && runMode === 'guided',
    queryFn: async () => {
      const now = Date.now();
      const { data, error } = await withTimeout<{ data: GuidedHistoryRow[] | null; error: unknown }>((supabase as any).from('bio_activity_logs')
        .select('distance_m,duration_seconds,recorded_at').eq('user_id', user!.id).eq('source', 'move_gps')
        .gte('recorded_at', new Date(now - 30 * 86400000).toISOString()).lte('recorded_at', new Date(now).toISOString()), 8000);
      if (error) throw error;
      return guidedHistoryMetrics((data ?? []) as GuidedHistoryRow[], now);
    },
    retry: 1,
  });
  const goalSeconds = guideGoal === 'time' ? parseRunGoal(goalInput) : null;
  const proposedPlan = useMemo(() => buildRunPlan({ distanceKm: guideDistance, goalSeconds,
    comfortablePaceSecPerKm: guideGoal === 'finish' ? guidanceHistory.data?.comfortablePaceSecPerKm : null }),
    [guideDistance, goalSeconds, guideGoal, guidanceHistory.data]);
  const readiness = runReadiness(guideDistance, guidanceHistory.isSuccess ? guidanceHistory.data.weeklyKm : null);
  const canStartGuided = !!proposedPlan && readiness.ok && (guideGoal !== 'time' || goalSeconds !== null)
    && (guideDistance === 10 && guideGoal === 'time' || guidanceHistory.isSuccess);

  const releaseWakeLock = useCallback(() => {
    const lock = wakeLockRef.current;
    wakeLockRef.current = null;
    void lock?.release().catch(() => {});
  }, []);

  // Keep the screen on during any run (free or guided): web GPS stops when the screen sleeps.
  // A long pause (one minute) releases the screen; resuming reacquires it.
  useEffect(() => {
    if (!running) { releaseWakeLock(); return; }
    if (isPaused) {
      const timer = window.setTimeout(releaseWakeLock, 60000);
      return () => window.clearTimeout(timer);
    }
    let cancelled = false;
    const request = async () => {
      if (document.visibilityState !== 'visible' || wakeLockRef.current) return;
      const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener: (name: string, cb: () => void) => void }> } }).wakeLock;
      if (!wakeLock) { setWakeNotice(true); return; }
      try {
        const lock = await wakeLock.request('screen');
        if (cancelled) { await lock.release(); return; }
        wakeLockRef.current = lock;
        setWakeNotice(false);
        lock.addEventListener('release', () => {
          if (wakeLockRef.current === lock) { wakeLockRef.current = null; setWakeNotice(true); }
        });
      } catch { if (!cancelled) setWakeNotice(true); }
    };
    void request();
    document.addEventListener('visibilitychange', request);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', request); };
  }, [running, isPaused, releaseWakeLock]);
  useEffect(() => () => { stopSpeaking(); releaseWakeLock(); }, [releaseWakeLock]);

  // The touch lock only makes sense while a run is active.
  useEffect(() => { if (!running) setTouchLocked(false); }, [running]);
  const startUnlockHold = () => {
    if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = window.setTimeout(() => { unlockTimerRef.current = null; setTouchLocked(false); }, 2000);
  };
  const cancelUnlockHold = () => {
    if (unlockTimerRef.current !== null) { window.clearTimeout(unlockTimerRef.current); unlockTimerRef.current = null; }
  };

  const prepareGuidance = () => {
    if (runMode === 'guided' && !canStartGuided) return false;
    const plan = runMode === 'guided' ? proposedPlan : null;
    stopSpeaking();
    activePlanRef.current = plan;
    guideRef.current = plan ? new RunGuide(plan) : null;
    setActivePlan(plan);
    splitsRef.current = []; setSplits([]);
    splitSampleRef.current = { distanceKm: 0, elapsedSec: 0 }; splitBoundaryRef.current = 0;
    setGuidedFinished(false); setFinishMessage(''); setWakeNotice(false);
    setLastCue('Aguardando a primeira leitura válida do GPS.');
    if (plan) {
      primeVoice();
      if (!voiceSupported()) toast.info('Seu navegador não suporta voz; a corrida guiada continua só com o corredor na tela');
    }
    return true;
  };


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
      stopSpeaking(); releaseWakeLock(); guideRef.current = null; activePlanRef.current = null;
      setActivePlan(null); setGuidedFinished(false); splitsRef.current = []; setSplits([]);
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
          strokeColor: "#ff6b2c", // exceção: Google Maps não resolve var()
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

  // Without an accepted GPS fix for 10s the last speed is stale; show zero instead of a frozen value.
  useEffect(() => {
    if (!running || isPaused) return;
    const interval = window.setInterval(() => {
      const lastFix = lastAcceptedFixAtRef.current;
      if (lastFix !== null && Date.now() - lastFix > 10000 && speedKmhRef.current !== null) {
        speedKmhRef.current = null;
        setCurrentSpeedKmh(null);
      }
    }, 2000);
    return () => window.clearInterval(interval);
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
    (lat: number, lng: number, speedMps?: number | null, accuracy?: number | null, timestamp = Date.now()) => {
      if (accuracy != null && Number.isFinite(accuracy) && accuracy > MAX_FIX_ACCURACY_M) {
        setGpsAccuracy(Math.round(accuracy));
        setGpsError(`Sinal fraco (±${Math.round(accuracy)} m). Vá para área aberta, longe de prédios.`);
        return;
      }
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
        || (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > MAX_FIX_ACCURACY_M))) return;

      let deltaMeters = 0;
      const previousFix = previousFixRef.current;
      if (previousFix && moveCoordinateDelta(previousFix.coordinate, currentLatLng, previousFix.timestamp, timestamp, accuracy ?? 0) === null) return;
      if (lastCoordRef.current && lastCoordinateAtRef.current !== null) {
        const delta = moveCoordinateDelta(lastCoordRef.current, currentLatLng, lastCoordinateAtRef.current, timestamp, accuracy ?? 0);
        if (delta === null) return;
        deltaMeters = delta;
      }
      previousFixRef.current = { coordinate: currentLatLng, timestamp };
      lastAcceptedFixAtRef.current = Date.now();
      distanceKmRef.current += deltaMeters / 1000;
      setDistanceKm(distanceKmRef.current);
      const measured = speedFilter.current(currentLatLng, timestamp, accuracy, speedMps);
      const smoothedSpeed = measured ?? 0;
      speedKmhRef.current = measured;
      setCurrentSpeedKmh(measured);
      if (measured !== null && startedAtRef.current !== null
        && moveElapsedSeconds(Date.now(), startedAtRef.current, pausedMsRef.current, pauseStartedAtRef.current) >= 5) {
        setMaxSpeedKmh(previous => Math.max(previous ?? 0, smoothedSpeed));
      }

      // Guidance consumes the accepted GPS series; never changes its distance or clock.
      if (guideRef.current && activePlanRef.current && startedAtRef.current !== null) {
        const sample: GuideSample = {
          elapsedSec: moveElapsedSeconds(Date.now(), startedAtRef.current, pausedMsRef.current, pauseStartedAtRef.current),
          distanceKm: distanceKmRef.current,
          livePaceSecPerKm: smoothedSpeed >= 4 ? 3600 / smoothedSpeed : null,
        };
        const result = crossedRunSplits(activePlanRef.current, splitSampleRef.current, sample, splitsRef.current, splitBoundaryRef.current);
        splitSampleRef.current = sample;
        splitBoundaryRef.current = result.boundarySec;
        if (result.added.length) { splitsRef.current.push(...result.added); setSplits([...splitsRef.current]); }
        const cue = guideRef.current.update(sample);
        if (cue) { speak(cue.text, { muted: mutedRef.current }); setLastCue(cue.text); }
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
            fillColor: "#22c55e", // exceção: Google Maps não resolve var()
            fillOpacity: 1,
            strokeWeight: 3,
            strokeColor: "#ffffff", // exceção: Google Maps não resolve var()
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
            fillColor: "#ff6b2c", // exceção: Google Maps não resolve var()
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: "#ffffff", // exceção: Google Maps não resolve var()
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

    if (watchIdRef.current !== null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null; }
    if (!prepareGuidance()) return;
    startedAtRef.current = Date.now();
    pausedMsRef.current = 0;
    pauseStartedAtRef.current = null;
    frozenSecondsRef.current = null;
    isPausedRef.current = false;
    distanceKmRef.current = 0;
    speedFilter.current = createRunSpeedFilter();
    speedKmhRef.current = null;
    lastAcceptedFixAtRef.current = Date.now();
    previousFixRef.current = null;
    lastCoordinateAtRef.current = null;
    setActivitySaved(false);
    setSavedAsSuspect(false);
    setDistanceKm(0);
    setSeconds(0);
    setCurrentSpeedKmh(null);
    setMaxSpeedKmh(null);
    setStaticMapUrl(null);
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
    // Sem confirmar sucesso antes da permissão/primeira leitura: evita "GPS ligado" + "permissão negada" juntos.

    const options: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 30000,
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
        let msg = "Aguardando sinal GPS… continue em área aberta.";
        if (err.code === err.PERMISSION_DENIED) msg = "Permissão de localização negada. Libere a localização nas configurações do navegador/app e toque em iniciar novamente.";
        if (err.code === err.POSITION_UNAVAILABLE) msg = "Sem sinal de GPS. Vá para área aberta e toque em iniciar novamente.";
        setGpsError(msg);
        setCurrentStreet(msg);
        if (err.code === err.PERMISSION_DENIED) {
          setRunning(false);
          if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        // A timeout only means no new fix arrived yet; the watch keeps running, so do not spam toasts.
        // Mensagem única na tela (gpsError/currentStreet), sem toast duplicado.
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

    if (!prepareGuidance()) return;
    startedAtRef.current = Date.now();
    pausedMsRef.current = 0;
    pauseStartedAtRef.current = null;
    frozenSecondsRef.current = null;
    isPausedRef.current = false;
    distanceKmRef.current = 0;
    speedFilter.current = createRunSpeedFilter();
    speedKmhRef.current = null;
    lastAcceptedFixAtRef.current = Date.now();
    previousFixRef.current = null;
    lastCoordinateAtRef.current = null;
    setActivitySaved(false);
    setSavedAsSuspect(false);
    setDistanceKm(0);
    setSeconds(0);
    setCurrentSpeedKmh(null);
    setMaxSpeedKmh(null);
    setStaticMapUrl(null);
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
      if (activePlanRef.current) stopSpeaking();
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
    speedFilter.current = createRunSpeedFilter();
    speedKmhRef.current = null;
    lastAcceptedFixAtRef.current = now;
    setCurrentSpeedKmh(null);
    previousFixRef.current = null;
    isPausedRef.current = next;
    setIsPaused(next);
  };

  const stopAndSave = async () => {
    if(savingRef.current || activitySaved)return;
    const durationSeconds = frozenSecondsRef.current ?? (startedAtRef.current === null ? seconds
      : moveElapsedSeconds(Date.now(), startedAtRef.current, pausedMsRef.current, pauseStartedAtRef.current));
    if (activePlanRef.current) {
      stopSpeaking(); releaseWakeLock(); setGuidedFinished(true);
    }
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
    setSavedAsSuspect(suspect);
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
      if(currentUserRef.current===session.userId && sessionRef.current?.id===session.id)setStaticMapUrl(map);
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
    return distanceKm >= 0.05 && seconds > 0 ? movePace(distanceKm / (seconds / 3600)) : '—';
  }, [distanceKm, seconds]);

  const livePace = currentSpeedKmh !== null && currentSpeedKmh >= 4 ? movePace(currentSpeedKmh) : formattedPace;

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

  const currentSegment = activePlan ? segmentAt(activePlan, distanceKm) : null;
  const targetPace = currentSegment?.paceSecPerKm;
  const livePaceSeconds = currentSpeedKmh !== null && currentSpeedKmh >= 4 ? 3600 / currentSpeedKmh : null;
  const paceMarker = targetPace != null && livePaceSeconds != null
    ? Math.max(0, Math.min(100, (livePaceSeconds - targetPace + 40) / 80 * 100)) : null;
  const guidedButtonClass = 'min-h-11 rounded-full border border-white/15 px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8571A] disabled:opacity-40 disabled:cursor-not-allowed';
  const durationLabel = (value: number) => `${Math.floor(value / 3600).toString().padStart(2, '0')}:${Math.floor(value % 3600 / 60).toString().padStart(2, '0')}:${Math.floor(value % 60).toString().padStart(2, '0')}`;

  const share = async () => {
    const text = `🔥 Minha corrida no 9FIT MOVE:\n📍 ${currentStreet}\n📏 ${distanceKm.toFixed(2)} km em ${formattedTime}\n⚡ Ritmo médio: ${formattedPace} /km\n🔥 ${estimatedCalories} kcal gastas!`;
    try {
      const canvas = captureCardRef.current
        ? await html2canvas(captureCardRef.current, { backgroundColor: "#0c0d12" }) // exceção: html2canvas não resolve var()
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
    <div className="min-h-screen bg-background pb-28 text-foreground selection:bg-primary/30">
      {running && touchLocked && <div
        role="button"
        aria-label="Tela travada. Segure por 2 segundos para destravar"
        className="fixed inset-0 z-[200] flex select-none flex-col items-center justify-center bg-black px-6 text-center"
        style={{ touchAction: 'none' }}
        onPointerDown={startUnlockHold}
        onPointerUp={cancelUnlockHold}
        onPointerCancel={cancelUnlockHold}
        onPointerLeave={cancelUnlockHold}
        onContextMenu={event => event.preventDefault()}
      >
        <p className="font-mono text-6xl font-bold tabular-nums text-white">{formattedTime}</p>
        <p className="mt-3 font-mono text-3xl font-bold tabular-nums text-primary">{distanceKm.toFixed(2)} km</p>
        <p className="mt-2 font-mono text-xl tabular-nums text-neutral-300">{livePace} /km</p>
        <p className="mt-10 text-sm text-neutral-500">{isPaused ? 'Pausado · ' : ''}Segure 2 s para destravar</p>
      </div>}
      <StudentSectionHeader kicker="9FIT // MOVE · GPS" title="Move" description="Rastreamento de corrida e caminhada em tempo real com Google Maps." actions={<div className="flex items-center gap-2"><span className="hidden rounded-md border border-primary/30 bg-primary/15 px-2 py-1 text-[9px] font-data uppercase tracking-wider text-primary sm:inline">Google Maps</span><button type="button" onClick={() => setVoiceAudio(!voiceAudio)} className="rounded-lg border border-white/10 bg-white/[0.03] p-2 text-muted-foreground transition hover:border-primary/40 hover:text-primary" title={voiceAudio ? "Áudio ativo" : "Áudio silenciado"}>{voiceAudio ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4" />}</button></div>} />

      {gpsError && <p role="alert" className="mx-5 mb-4 rounded-2xl border border-[#C9A86A]/30 p-4 text-sm">{gpsError}</p>}

      <div className="mx-5 mb-4 flex items-end gap-4" aria-label="Estado da corrida">
        <span className="[font-family:Georgia,'Times_New_Roman',serif] text-5xl leading-none text-[#C9A86A]">{String(Math.floor(distanceKm) + 1).padStart(2, "0")}</span>
        <p className="pb-0.5 text-sm text-[#F2F0EC]/60">
          <span className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#E8571A]">NINE / MOVE</span>
          <span className="mt-1 block">{running ? (isPaused ? "Pausado." : "Correndo.") : runMode === "guided" ? "Guiada, pronta." : "Livre, pronta."} Km {Math.floor(distanceKm) + 1}.</span>
        </p>
      </div>

      {!running && !savingActivity && !saveFailed && <section className="mx-5 mb-4 rounded-[22px] border border-primary/20 bg-card p-4" aria-label="Modo de corrida">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Livre ou Guiada">
          {(['free', 'guided'] as const).map(mode => <button key={mode} type="button" aria-pressed={runMode === mode} aria-label={mode === 'free' ? 'Livre' : 'Guiada'} onClick={() => setRunMode(mode)} className={`${guidedButtonClass} ${runMode === mode ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{mode === 'free' ? 'Livre' : 'Guiada'}</button>)}
        </div>
        {runMode === 'guided' && <div className="mt-4 space-y-4">
          <div className="flex gap-2" role="group" aria-label="Distância da corrida guiada">{([10, 21, 42] as const).map(km => <button key={km} type="button" aria-label={`${km} km`} aria-pressed={guideDistance === km} onClick={() => setGuideDistance(km)} className={`${guidedButtonClass} flex-1 ${guideDistance === km ? 'bg-primary/20 text-primary' : 'text-muted-foreground'}`}>{km} km</button>)}</div>
          <div className="flex gap-2" role="group" aria-label="Meta da corrida">{(['finish', 'time'] as const).map(goal => <button key={goal} type="button" aria-pressed={guideGoal === goal} onClick={() => setGuideGoal(goal)} className={`${guidedButtonClass} flex-1 ${guideGoal === goal ? 'bg-primary/20 text-primary' : 'text-muted-foreground'}`}>{goal === 'finish' ? 'Terminar' : 'Tempo alvo'}</button>)}</div>
          {guideGoal === 'time' && <label className="block text-sm text-muted-foreground">Tempo alvo (hh:mm:ss ou mm:ss)<input aria-label="Tempo alvo da corrida" type="text" inputMode="text" placeholder="00:55:00" value={goalInput} onChange={event => setGoalInput(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-primary/30 bg-background px-4 py-3 font-mono text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />{goalSeconds === null && <span className="mt-1 block text-xs">Informe um tempo válido, como 55:00 ou 01:30:00.</span>}</label>}
          {guidanceHistory.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando histórico para o plano…</p>}
          {guidanceHistory.isError && <div role="alert" className="text-sm text-muted-foreground"><p>Não foi possível confirmar seu histórico recente.</p><button type="button" className={guidedButtonClass} onClick={() => void guidanceHistory.refetch()}>Tentar de novo</button></div>}
          {!readiness.ok && <p className="text-sm text-muted-foreground">{readiness.message}</p>}
          {guideGoal === 'finish' && guidanceHistory.isSuccess && !proposedPlan && <p className="text-sm text-muted-foreground">Informe um tempo alvo para criar o plano</p>}
          {proposedPlan && <div aria-label="Plano de ritmo" className="rounded-xl border border-primary/20 bg-primary/5 p-4"><h2 className="text-xs font-mono uppercase tracking-widest text-primary">PLANO DE RITMO</h2><ul className="mt-3 space-y-2 text-sm">{proposedPlan.segments.map(segment => <li key={segment.fromKm} className="flex flex-wrap justify-between gap-2"><span>km {segment.fromKm + 1} a {segment.toKm} · {segment.label}</span><span className="font-mono">{segment.paceSecPerKm === null ? 'Livre' : `${formatPace(segment.paceSecPerKm)} /km`}</span></li>)}</ul>{proposedPlan.hydrationNote !== null && <p className="mt-3 text-xs text-muted-foreground">{proposedPlan.hydrationNote}</p>}</div>}
          <button type="button" aria-label="Testar voz" className={`${guidedButtonClass} text-primary`} onClick={() => { primeVoice(); if (!voiceSupported()) toast.info('Seu navegador não suporta voz; a corrida guiada continua só com o corredor na tela'); }}>Testar voz</button>
          <button type="button" aria-label="Iniciar corrida guiada" disabled={!canStartGuided} onClick={startRealGps} className={`${guidedButtonClass} w-full bg-primary text-primary-foreground`}>Iniciar corrida guiada</button>
        </div>}
      </section>}

      {running && activePlan && <section aria-label="Corrida guiada em andamento" className="mx-5 mb-4 rounded-[22px] border border-primary/25 bg-card p-4 sm:p-6">
        <p className="text-center text-xs font-mono tracking-widest text-muted-foreground">{isPaused ? 'PAUSADO' : 'TEMPO'}</p><p className="text-center font-mono text-4xl font-bold tabular-nums">{formattedTime}</p>
        <div className="mt-5 grid grid-cols-1 gap-5 text-center sm:grid-cols-2"><div><p className="text-xs font-mono text-primary">RITMO · MIN/KM</p><p className="font-black leading-tight tabular-nums text-[clamp(72px,8vw,96px)]">{livePaceSeconds === null ? '—' : formatPace(livePaceSeconds)}</p></div><div><p className="text-xs font-mono text-primary">DISTÂNCIA · KM</p><p className="font-black leading-tight tabular-nums text-[clamp(72px,8vw,96px)]">{distanceKm.toFixed(2)}</p></div></div>
        <div aria-label="Corredor de ritmo" className="mt-5"><p className="mb-2 text-xs font-mono uppercase tracking-widest text-primary">CORREDOR DE RITMO</p>{targetPace == null ? <p className="text-sm text-muted-foreground">Trecho livre</p> : <><div className="relative h-6 overflow-hidden rounded-full bg-muted"><div className="absolute inset-y-0 bg-primary/30" style={{ left: `${50 - activePlan.toleranceSecPerKm / 80 * 100}%`, width: `${activePlan.toleranceSecPerKm / 80 * 200}%` }} />{paceMarker !== null && <div className="absolute inset-y-0 w-1 rounded-full bg-primary" style={{ left: `calc(${paceMarker}% - 2px)` }} />}</div><p className="mt-2 text-sm tabular-nums">Alvo {formatPace(targetPace - activePlan.toleranceSecPerKm)} a {formatPace(targetPace + activePlan.toleranceSecPerKm)} · agora {livePaceSeconds === null ? '—' : formatPace(livePaceSeconds)}</p></>}</div>
        <div className="mt-5 rounded-xl border border-primary/20 p-4" role="status" aria-live="polite"><p className="text-xs font-mono text-primary">RON · KM {Math.floor(distanceKm) + 1}</p><p className="mt-2 text-sm">{lastCue}</p></div>
        {wakeNotice && <p role="status" className="mt-3 text-sm text-muted-foreground">Mantenha a tela acesa durante a corrida guiada</p>}
        <div className="mt-4 grid grid-cols-2 gap-3"><button type="button" aria-label={muted ? 'Ativar voz' : 'Silenciar'} aria-pressed={muted} className={`${guidedButtonClass} flex items-center justify-center gap-2`} onClick={() => { const next = !mutedRef.current; mutedRef.current = next; setMuted(next); if (next) stopSpeaking(); }}>{muted ? <VolumeX aria-hidden="true" className="h-5 w-5" /> : <Volume2 aria-hidden="true" className="h-5 w-5" />}{muted ? 'Ativar voz' : 'Silenciar'}</button><button type="button" aria-label={isPaused ? 'Retomar' : 'Pausar'} onClick={togglePause} className={`${guidedButtonClass} min-h-16 bg-primary text-primary-foreground`}>{isPaused ? 'Retomar' : 'Pausar'}</button></div>
        <button type="button" aria-label="Dor / Parar" className={`${guidedButtonClass} mt-3 min-h-16 w-full text-primary`} onClick={() => { stopSpeaking(); setFinishMessage('Corrida encerrada. Se sentiu dor, procure um profissional.'); void stopAndSave(); }}>Dor / Parar</button>
      </section>}

      {running && !activePlan && <section aria-label="Corrida livre em andamento" className="mx-5 mb-4 rounded-[22px] border border-primary/25 bg-card p-4 text-center">
        <p className="text-xs font-mono tracking-widest text-muted-foreground">{isPaused ? 'PAUSADO' : 'TEMPO'}</p>
        <p className="font-mono text-[40px] font-bold leading-tight tabular-nums">{formattedTime}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div><p className="text-xs font-mono text-primary">RITMO · MIN/KM</p><p className="font-black leading-tight tabular-nums text-[clamp(56px,14vw,88px)]">{livePace}</p></div>
          <div><p className="text-xs font-mono text-primary">DISTÂNCIA · KM</p><p className="font-black leading-tight tabular-nums text-[clamp(56px,14vw,88px)]">{distanceKm.toFixed(2)}</p></div>
        </div>
      </section>}

      {guidedFinished && activePlan && <section aria-label="Resumo da corrida guiada" className="mx-5 mb-4 rounded-[22px] border border-primary/25 bg-card p-4"><h2 className="font-bold">Resumo da corrida guiada</h2>{finishMessage && <p role="status" className="mt-2 text-sm">{finishMessage}</p>}<p className="mt-3 font-mono text-sm">Tempo {durationLabel(seconds)} · meta {durationLabel(activePlan.goalSeconds)}</p><p className="mt-1 text-xs text-muted-foreground">{seconds <= activePlan.goalSeconds ? 'Antes da meta' : 'Acima da meta'} · {durationLabel(Math.abs(seconds - activePlan.goalSeconds))}</p><p className="mt-3 text-xs text-muted-foreground">Laranja: dentro do alvo. Cinza: fora do alvo ou trecho livre. Apenas quilômetros completos.</p>{splits.length ? <ul className="mt-3 space-y-2">{splits.map(split => <li key={split.km} className="flex items-center gap-3 text-xs"><span className="w-12 shrink-0">km {split.km}</span><div className="h-4 flex-1 rounded-full bg-muted"><div className={`h-full rounded-full ${split.inTarget ? 'bg-primary' : 'bg-muted-foreground/50'}`} style={{ width: `${Math.min(100, split.paceSecPerKm / Math.max(...splits.map(item => item.paceSecPerKm)) * 100)}%` }} /></div><span className="w-16 text-right font-mono">{formatPace(split.paceSecPerKm)}/km</span></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">Nenhum quilômetro completo registrado.</p>}</section>}

      {!running && <section className="mx-5 mb-4 rounded-2xl border border-primary/25 bg-primary/[0.06] p-4" aria-label="Sugestão da próxima corrida">
        <p className="text-[10px] font-mono uppercase tracking-widest text-primary">SUA PRÓXIMA SESSÃO</p>
        {recentRuns.length ? <><p className="mt-1 text-sm font-semibold text-white">Repita uma distância confortável.</p><p className="mt-1 text-xs text-neutral-400">Último: {recentRuns[0].distanceKm.toFixed(2)} km · {recentRuns[0].date ? new Date(recentRuns[0].date).toLocaleDateString('pt-BR') : 'sem data'}.</p></> : <><p className="mt-1 text-sm font-semibold text-white">Comece com uma caminhada confortável.</p><p className="mt-1 text-xs text-neutral-400">A primeira atividade vira sua referência.</p></>}
      </section>}

      {/* RUA ATUAL DETECTADA EM TEMPO REAL PELO GOOGLE GEOCODER */}
      <div className="mx-5 mb-3 rounded-2xl bg-gradient-to-r from-primary/15 via-dark-900 to-black border border-primary/30 p-3.5 shadow-lg flex items-center justify-between gap-3">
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
          <span className="text-xs font-mono font-bold text-primary">
            {isSimulationMode ? 'Simulação' : gpsError ? 'Sem sinal' : gpsAccuracy !== null ? `±${gpsAccuracy} m` : 'Aguardando sinal'}
          </span>
        </div>
      </div>

      {/* PAINEL CENTRAL DO GOOGLE MAPS EM TEMPO REAL */}
      <div ref={captureCardRef} className="mx-5 relative rounded-2xl overflow-hidden border border-white/15 bg-dark-900 shadow-2xl h-[330px]">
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
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-dark-900 px-6 text-center" role="status" aria-live="polite">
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
              running && !gpsError ? "bg-primary animate-ping" : "bg-neutral-500"
            }`}
          />
          <span className="font-mono text-[11px] font-bold text-neutral-200">
            {running
              ? isPaused
                ? "PAUSADO"
                : gpsError
                ? "SEM SINAL DE GPS"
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
                {currentSpeedKmh?.toFixed(1) ?? '—'} <span className="text-[10px] text-primary">km/h</span>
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
            {maxSpeedKmh?.toFixed(1) ?? '—'}
            <span className="text-[10px] text-neutral-400 ml-0.5">km/h</span>
          </p>
        </div>
      </div>

      {/* BOTÕES DE CONTROLE DA CORRIDA */}
      <div className="mx-5 mt-4 space-y-2.5">
        {saveFailed && <button type="button" disabled={savingActivity} onClick={()=>void stopAndSave()} className="w-full rounded-full bg-[#E8571A] p-4 text-xs font-bold uppercase tracking-[0.2em] text-black disabled:opacity-40">{savingActivity?'Salvando…':'Tentar salvar atividade novamente'}</button>}
        {running && <button type="button" onClick={() => setTouchLocked(true)} className="w-full rounded-full border border-white/20 py-3.5 text-sm font-semibold text-[#F2F0EC] active:scale-[0.98]">Travar toque (celular no bolso)</button>}
        {!running ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {runMode === 'free' && <button
              type="button"
              onClick={startRealGps} disabled={savingActivity || saveFailed}
              className="w-full py-4 rounded-xl font-bold bg-primary text-primary-foreground hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/25 text-sm cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              LIGAR O GPS & INICIAR
            </button>}
            {showSimulationControls && (
              <button
                type="button"
                onClick={startSimulation} disabled={savingActivity || saveFailed || (runMode === 'guided' && !canStartGuided)}
                className="w-full py-4 rounded-full font-semibold border border-white/20 text-[#F2F0EC]/80 hover:border-white/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Simulação local
              </button>
            )}
          </div>
        ) : !activePlan ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={togglePause}
              className="py-3.5 rounded-full font-semibold border border-white/20 text-[#F2F0EC] hover:border-white/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
              {isPaused ? "Retomar" : "Pausar"}
            </button>
            <button
              type="button"
              onClick={stopAndSave}
              className="py-3.5 rounded-full font-bold bg-[#E8571A] text-black uppercase tracking-[0.15em] hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              Finalizar Corrida
            </button>
          </div>
        ) : null}

        {activitySaved && (
          <div className="pt-2 flex flex-col gap-2">
            <MoveRoutePreview path={pathCoordinatesRef.current} url={staticMapUrl}
              totals={`${distanceKm.toFixed(2)} km · ${formattedTime}`} />
            <ProgressGraph />
            {!savedAsSuspect && distanceKm >= 0.05 && (
              <RunShareSheet path={pathCoordinatesRef.current} distanceKm={distanceKm} seconds={seconds} recordedAt={sessionRef.current?.recordedAt} />
            )}
            <button
              type="button"
              onClick={share}
              className="w-full py-3 rounded-full border border-white/20 text-[#F2F0EC] hover:border-white/40 font-semibold flex items-center justify-center gap-2 text-xs transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Compartilhar rota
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
              className="w-full py-3 rounded-full border border-[#C9A86A]/40 text-[#F2F0EC] hover:border-[#C9A86A] font-semibold flex items-center justify-between px-4 text-xs transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C9A86A]" />
                Análise pós-corrida · RON
              </span>
              <ChevronRight className="w-4 h-4 text-[#C9A86A]" />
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
          Cadência 165–175/min. Respiração 3:3.
        </p>
      </div>

      <BottomNavigation />
    </div>
  );
}
