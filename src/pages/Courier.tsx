import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bike, LogIn, MapPin, PackageCheck, RefreshCw, Satellite } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  STATUS_LABEL,
  listOpenOrders,
  postCourierPosition,
  setOrderStatus,
  type DeliveryOrder,
} from "@/lib/deliveryTracking";

const SEND_EVERY_MS = 8000;

export default function Courier() {
  const { user, loading } = useAuth();
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const watchRef = useRef<number | null>(null);
  const lastSend = useRef(0);

  const carregar = useCallback(async () => {
    setOrders(await listOpenOrders());
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const parar = useCallback(() => {
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    setSharing(false);
  }, []);

  useEffect(() => () => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
  }, []);

  const iniciar = async (orderId: string) => {
    if (!user) return;
    setError(null);
    setNotice(null);
    setSelected(orderId);
    try {
      await setOrderStatus(orderId, "a_caminho");
      await carregar();
      setNotice("Situação atualizada: a caminho.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao atualizar a situação.");
      return;
    }

    if (!navigator.geolocation) {
      setError("Este navegador não oferece localização.");
      return;
    }
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    lastSend.current = 0;
    watchRef.current = navigator.geolocation.watchPosition(async (pos) => {
      const now = Date.now();
      if (now - lastSend.current < SEND_EVERY_MS) return;
      lastSend.current = now;
      try {
        await postCourierPosition(orderId, user.id, pos.coords.latitude, pos.coords.longitude);
        setNotice("Localização enviada ao cliente.");
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Falha ao enviar a localização.");
      }
    }, (err) => {
      setError(err.code === 1
        ? "Permita o acesso à localização no navegador para compartilhar sua posição."
        : "Não foi possível obter sua localização. Tente novamente.");
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 });
    setSharing(true);
  };

  const entregar = async (orderId: string) => {
    setError(null);
    setNotice(null);
    try {
      await setOrderStatus(orderId, "entregue");
      parar();
      setSelected(null);
      await carregar();
      setNotice("Pedido marcado como entregue.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao atualizar a situação.");
    }
  };

  return (
    <div className="theme-delivery min-h-screen pb-20">
      <header className="sticky top-0 z-20 bg-card border-b">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <Bike className="h-6 w-6 text-primary" />
          <span className="text-xl font-black text-primary tracking-tight">Painel do entregador</span>
          <Link to="/" className="ml-auto text-sm text-muted-foreground hover:text-foreground">Voltar à loja</Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        {loading && <p className="text-muted-foreground">Carregando…</p>}

        {!loading && !user && (
          <div className="bg-card border rounded-xl p-6 flex flex-col items-start gap-3">
            <LogIn className="h-6 w-6 text-primary" />
            <p className="font-semibold">Entre com sua conta para entregar</p>
            <p className="text-sm text-muted-foreground">
              A localização enviada ao cliente vem do seu celular, e só sai da sua conta depois que você autoriza.
            </p>
            <Button asChild><Link to="/auth">Entrar</Link></Button>
          </div>
        )}

        {user && (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {orders.length} pedido(s) em aberto · entregando como {user.email}
              </p>
              <Button variant="outline" size="sm" onClick={() => void carregar()}>
                <RefreshCw className="h-4 w-4 mr-2" />Atualizar
              </Button>
            </div>

            {error && <p role="alert" className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg p-3">{error}</p>}
            {notice && <p className="text-sm text-primary bg-primary/10 border border-primary/30 rounded-lg p-3">{notice}</p>}

            {orders.length === 0 && (
              <p className="text-muted-foreground bg-card border rounded-xl p-6">Nenhum pedido em aberto no momento.</p>
            )}

            <div className="space-y-3">
              {orders.map((o) => {
                const ativo = selected === o.id;
                return (
                  <div key={o.id} className={`bg-card border rounded-xl p-4 space-y-3 ${ativo ? "ring-2 ring-primary" : ""}`}>
                    <div className="flex items-start gap-3">
                      <MapPin className="h-5 w-5 text-primary shrink-0 mt-1" />
                      <div className="flex-1">
                        <p className="font-semibold">{o.loja}</p>
                        <p className="text-sm text-muted-foreground break-words">{o.endereco}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {STATUS_LABEL[o.status] ?? o.status} · {new Date(o.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                    {ativo ? (
                      <div className="flex flex-wrap gap-2">
                        <Button variant={sharing ? "secondary" : "outline"} onClick={() => (sharing ? parar() : void iniciar(o.id))}>
                          <Satellite className="h-4 w-4 mr-2" />{sharing ? "Parar de compartilhar" : "Voltar a compartilhar"}
                        </Button>
                        <Button onClick={() => void entregar(o.id)}>
                          <PackageCheck className="h-4 w-4 mr-2" />Marcar como entregue
                        </Button>
                      </div>
                    ) : (
                      <Button onClick={() => void iniciar(o.id)}>
                        <Satellite className="h-4 w-4 mr-2" />Iniciar entrega e compartilhar localização
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-muted-foreground">
              Sua posição é enviada a cada 8 segundos enquanto você compartilha, e para quando você para.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
