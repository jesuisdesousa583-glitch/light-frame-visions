import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type DeliveryOrder = {
  id: string;
  loja: string;
  endereco: string;
  status: string;
  created_at: string;
};

export type CourierPosition = { lat: number; lng: number; created_at: string };

export const STATUS_LABEL: Record<string, string> = {
  recebido: "Pedido recebido pela loja",
  a_caminho: "Entregador a caminho",
  entregue: "Entregue",
};

export async function createDeliveryOrder(loja: string, endereco: string): Promise<DeliveryOrder> {
  const { data, error } = await supabase
    .from("delivery_orders")
    .insert({ loja, endereco })
    .select("id, loja, endereco, status, created_at")
    .single();
  if (error) throw new Error("Não foi possível registrar o pedido. Tente novamente.");
  return data;
}

export async function fetchDeliveryOrder(orderId: string): Promise<DeliveryOrder | null> {
  const { data, error } = await supabase
    .from("delivery_orders")
    .select("id, loja, endereco, status, created_at")
    .eq("id", orderId)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function fetchLatestPosition(orderId: string): Promise<CourierPosition | null> {
  const { data, error } = await supabase
    .from("courier_positions")
    .select("lat, lng, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function listOpenOrders(): Promise<DeliveryOrder[]> {
  const { data, error } = await supabase
    .from("delivery_orders")
    .select("id, loja, endereco, status, created_at")
    .neq("status", "entregue")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return [];
  return data ?? [];
}

export async function setOrderStatus(orderId: string, status: string) {
  const { error } = await supabase.from("delivery_orders").update({ status }).eq("id", orderId);
  if (error) throw new Error("Não foi possível atualizar a situação do pedido.");
}

export async function postCourierPosition(orderId: string, courierId: string, lat: number, lng: number) {
  const { error } = await supabase
    .from("courier_positions")
    .insert({ order_id: orderId, courier_id: courierId, lat, lng });
  if (error) throw new Error("Não foi possível enviar sua localização.");
}

/** Reads the real order status and the real positions the courier's phone sent. */
export function useOrderTracking(orderId: string | null) {
  const [status, setStatus] = useState<string | null>(null);
  const [position, setPosition] = useState<CourierPosition | null>(null);

  useEffect(() => {
    setStatus(null);
    setPosition(null);
    if (!orderId) return;

    let active = true;

    void (async () => {
      const [order, latest] = await Promise.all([fetchDeliveryOrder(orderId), fetchLatestPosition(orderId)]);
      if (!active) return;
      if (order) setStatus(order.status);
      if (latest) setPosition(latest);
    })();

    const channel = supabase
      .channel(`delivery-tracking-${orderId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "courier_positions", filter: `order_id=eq.${orderId}` },
        (payload) => {
          const row = payload.new as { lat: number; lng: number; created_at: string };
          if (active) setPosition({ lat: row.lat, lng: row.lng, created_at: row.created_at });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "delivery_orders", filter: `id=eq.${orderId}` },
        (payload) => {
          const row = payload.new as { status: string };
          if (active) setStatus(row.status);
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [orderId]);

  return { status, position };
}
