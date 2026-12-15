import { useEffect, useRef, useState } from "react";
import { Bike, LocateFixed, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STATUS_LABEL, useOrderTracking } from "@/lib/deliveryTracking";

type Position = { lat: number; lng: number };
type MapInstance = { setCenter: (position: Position) => void };
type MarkerInstance = { setPosition: (position: Position) => void; setMap: (map: MapInstance | null) => void };
type MapsApi = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => MapInstance;
  Marker: new (options: Record<string, unknown>) => MarkerInstance;
};
declare global {
  interface Window { google?: { maps?: MapsApi }; __initDeliveryMap?: () => void }
}

let loader: Promise<MapsApi> | null = null;
function loadMaps(): Promise<MapsApi> {
  const maps = window.google?.maps;
  if (maps?.Map) return Promise.resolve(maps);
  if (loader) return loader;
  const key = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"];
  const channel = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID"];
  if (!key) return Promise.reject(new Error("Mapa ainda não configurado."));
  loader = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = window.setTimeout(() => fail(), 15000);
    const fail = () => {
      window.clearTimeout(timeout);
      loader = null;
      script.remove();
      reject(new Error("Não foi possível carregar o mapa. Tente novamente."));
    };
    window.__initDeliveryMap = () => {
      window.clearTimeout(timeout);
      const api = window.google?.maps;
      if (api?.Map) resolve(api); else fail();
    };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=__initDeliveryMap&channel=${encodeURIComponent(channel || "")}&language=pt-BR&region=BR`;
    script.async = true;
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loader;
}

const hour = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function TrackingMap({ orderId, loja, endereco }: { orderId: string | null; loja: string; endereco: string }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const courierMarker = useRef<MarkerInstance | null>(null);
  const meMarker = useRef<MarkerInstance | null>(null);
  const mapPromise = useRef<Promise<MapsApi> | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const { status, position } = useOrderTracking(orderId);

  const ensureMap = (center: Position): Promise<MapsApi> => {
    if (!mapPromise.current) {
      mapPromise.current = (async () => {
        const maps = await loadMaps();
        if (!container.current) throw new Error("Mapa indisponível.");
        mapRef.current = new maps.Map(container.current, {
          center,
          zoom: 15,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }],
        });
        setReady(true);
        return maps;
      })().catch((err) => {
        mapPromise.current = null;
        throw err;
      });
    }
    return mapPromise.current;
  };

  useEffect(() => {
    if (!position) return;
    let active = true;
    void (async () => {
      try {
        const maps = await ensureMap(position);
        if (!active || !mapRef.current) return;
        mapRef.current.setCenter(position);
        if (!courierMarker.current) {
          courierMarker.current = new maps.Marker({ position, map: mapRef.current, title: "Entregador" });
        } else {
          courierMarker.current.setPosition(position);
        }
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Mapa indisponível.");
      }
    })();
    return () => { active = false; };
  }, [position]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    if (!navigator.geolocation) {
      setError("Este navegador não oferece localização.");
      return;
    }
    const watch = navigator.geolocation.watchPosition(async (pos) => {
      const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      try {
        const maps = await ensureMap(point);
        if (!active || !mapRef.current) return;
        if (!meMarker.current) {
          meMarker.current = new maps.Marker({ position: point, map: mapRef.current, title: "Sua localização atual" });
        } else {
          meMarker.current.setPosition(point);
        }
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Mapa indisponível.");
      }
    }, (err) => {
      if (active) setError(err.code === 1
        ? "Localização não autorizada. Permita o acesso no navegador para ver sua posição."
        : "Não foi possível obter sua localização. Tente novamente.");
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
      meMarker.current?.setMap(null);
      meMarker.current = null;
    };
  }, [enabled]);

  useEffect(() => () => {
    courierMarker.current?.setMap(null);
    courierMarker.current = null;
  }, []);

  const statusLabel = status ? (STATUS_LABEL[status] ?? status) : "Consultando o pedido…";

  return (
    <div className="flex flex-col gap-4 min-h-0">
      <div className="border-b pb-4">
        <p className="font-semibold">{loja}</p>
        <p className="text-sm text-muted-foreground break-words">{endereco}</p>
      </div>
      <div className="flex items-center gap-3 bg-secondary p-4 rounded-lg">
        <Bike className="h-6 w-6 shrink-0 text-primary" />
        <div>
          <p className="font-semibold">{statusLabel}</p>
          <p className="text-sm text-muted-foreground">
            {position
              ? `Última posição do entregador às ${hour(position.created_at)}`
              : "Nenhum entregador enviou localização ainda"}
          </p>
        </div>
      </div>
      <div className="relative h-72 w-full bg-muted rounded-lg overflow-hidden">
        <div ref={container} className="h-full w-full" aria-label="Mapa da entrega" />
        {!ready && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-5 gap-2 text-center text-muted-foreground">
            <MapPin className="h-6 w-6" />
            <p>{position ? "Abrindo o mapa…" : "Aguardando a localização real do entregador"}</p>
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button variant="outline" onClick={() => { setError(null); setEnabled((current) => !current); }}>
        <LocateFixed className="h-4 w-4 mr-2" />{enabled ? "Parar minha localização" : "Ver minha localização no mapa"}
      </Button>
      <p className="text-xs text-muted-foreground">
        A posição do entregador vem do celular de quem está entregando. Nada aqui é estimado por tempo.
      </p>
    </div>
  );
}
