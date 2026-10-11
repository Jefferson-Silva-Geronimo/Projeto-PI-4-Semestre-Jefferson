CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Dois agendamentos ativos nunca se sobrepõem no mesmo box (vale sob concorrência)
ALTER TABLE appointments ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    "bayId" WITH =,
    tsrange("startsAt", "endsAt", '[)') WITH &&
  ) WHERE (status NOT IN ('CANCELLED', 'NO_SHOW'));

ALTER TABLE products ADD CONSTRAINT products_stock_nonneg CHECK (stock >= 0);
ALTER TABLE products ADD CONSTRAINT products_price_pos CHECK ("priceInCents" > 0);
ALTER TABLE service_prices ADD CONSTRAINT service_prices_pos CHECK ("priceInCents" > 0 AND "durationMinutes" > 0);
ALTER TABLE vehicles ADD CONSTRAINT vehicles_plate_fmt CHECK (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$');
ALTER TABLE payments ADD CONSTRAINT payments_one_target CHECK (("orderId" IS NULL) <> ("workOrderId" IS NULL));
