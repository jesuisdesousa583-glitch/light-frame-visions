import { useEffect, useRef, useState } from "react";
import { Bike, LocateFixed, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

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

export function TrackingMap({ loja, endereco }: { loja: string; endereco: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let map: MapInstance | undefined;
    let marker: MarkerInstance | undefined;
    if (!navigator.geolocation) {
      setError("Este navegador não oferece localização.");
      return;
    }
    const watch = navigator.geolocation.watchPosition(async (position) => {
      const point = { lat: position.coords.latitude, lng: position.coords.longitude };
      try {
        const maps = await loadMaps();
        if (!active || !container.current) return;
        if (!map) {
          map = new maps.Map(container.current, { center: point, zoom: 15, clickableIcons: false,
            mapTypeControl: false, streetViewControl: false,
            styles: [{ featureType: "poi", stylers: [{ visibility: "off" }] }] });
          marker = new maps.Marker({ position: point, map, title: "Sua localização atual" });
        } else {
          marker?.setPosition(point);
          map.setCenter(point);
        }
        setReady(true);
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Mapa indisponível.");
      }
    }, (err) => {
      if (active) setError(err.code === 1 ? "Localização não autorizada. Permita o acesso no navegador para ver sua posição." : "Não foi possível obter sua localização. Tente novamente.");
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
    return () => { active = false; navigator.geolocation.clearWatch(watch); marker?.setMap(null); setReady(false); };
  }, [enabled]);

  return (
    <div className="flex flex-col gap-4 min-h-0">
      <div className="border-b pb-4">
        <p className="font-semibold">{loja}</p>
        <p className="text-sm text-muted-foreground break-words">{endereco}</p>
      </div>
      <div className="flex items-center gap-3 bg-secondary p-4 rounded-lg">
        <Bike className="h-6 w-6 shrink-0 text-primary" />
        <div><p className="font-semibold">Aguardando entregador</p><p className="text-sm text-muted-foreground">Previsão de chegada indisponível</p></div>
      </div>
      <p className="text-sm text-muted-foreground">Pedido de demonstração: não enviado à loja. Nenhum entregador está compartilhando localização.</p>
      <div className="relative h-72 w-full bg-muted rounded-lg overflow-hidden">
        <div ref={container} className="h-full w-full" aria-label="Mapa da sua localização" />
        {!ready && <div className="absolute inset-0 flex flex-col items-center justify-center p-5 gap-2 text-center text-muted-foreground"><MapPin className="h-6 w-6" /><p>{enabled ? "Obtendo sua localização…" : "Sua localização está desativada"}</p></div>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button variant="outline" onClick={() => { setError(null); setEnabled((current) => !current); }}><LocateFixed className="h-4 w-4 mr-2" />{enabled ? "Parar localização" : "Ver minha localização no Google Maps"}</Button>
      <p className="text-xs text-muted-foreground">Ao ativar, sua posição será exibida no Google Maps. Ela não representa a localização do entregador.</p>
    </div>
  );
}
