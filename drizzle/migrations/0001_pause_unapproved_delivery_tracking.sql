REVOKE ALL ON public.delivery_orders, public.courier_positions FROM anon, authenticated;
DROP POLICY "Anyone can view delivery orders" ON public.delivery_orders;
DROP POLICY "Anyone can create delivery orders" ON public.delivery_orders;
DROP POLICY "Signed-in couriers can update delivery orders" ON public.delivery_orders;
DROP POLICY "Anyone can view courier positions" ON public.courier_positions;
DROP POLICY "Signed-in couriers can post their position" ON public.courier_positions;
COMMENT ON TABLE public.delivery_orders IS 'DEPRECATED: tracking paused pending authorized private order access';
COMMENT ON TABLE public.courier_positions IS 'DEPRECATED: tracking paused pending authorized courier source and private access';