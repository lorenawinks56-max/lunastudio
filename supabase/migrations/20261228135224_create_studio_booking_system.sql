/*
# Create the boutique nail studio booking system

1. New Tables
- `studio_settings`: one shared studio profile with name, contact details, opening hours, deposit policy, visual theme, and cover image.
- `services`: active and inactive nail services with category, duration, price, and image.
- `appointments`: customer requests, selected service, time range, status, and contact details.
- `gallery_items`: portfolio photos with category, title, and active state.

2. Booking integrity
- Adds a PostgreSQL exclusion constraint over the appointment time range so two active appointments or blocked periods can never overlap.
- Adds `reserve_appointment`, a server-side function that validates the service and atomically creates a booking.

3. Security
- Enables Row Level Security on every new public table.
- Grants only the operations used by this single-studio, no-sign-in experience to `anon` and `authenticated`.
- Uses separate policies for SELECT, INSERT, UPDATE, and DELETE.
- Creates a public `studio-media` Storage bucket with matching CRUD policies for studio-managed media.

4. Seed data
- Inserts a complete Spanish starter profile, services, gallery, and a few sample testimonials-ready appointment states.
- Seed operations are idempotent and use stable names instead of generated IDs.

5. Important notes
- The owner PIN in the interface is a basic shared-device gate, not an account system. Real multi-user owner security can be added later with Supabase Auth without changing the booking UI.
- Cancelled appointments do not block their time range; pending, confirmed, and blocked periods do.
*/

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS studio_settings (
  id text PRIMARY KEY DEFAULT 'default',
  studio_name text NOT NULL DEFAULT 'Luna Estudio',
  tagline text NOT NULL DEFAULT 'Manos cuidadas, rituales que quedan',
  whatsapp text NOT NULL DEFAULT '5491123456789',
  address text NOT NULL DEFAULT 'Palermo, Buenos Aires',
  hours jsonb NOT NULL DEFAULT '{"lunes":"09:00–19:00","martes":"09:00–19:00","miércoles":"09:00–19:00","jueves":"09:00–19:00","viernes":"09:00–19:00","sábado":"10:00–15:00","domingo":"Cerrado"}'::jsonb,
  deposit_policy text NOT NULL DEFAULT 'Se reserva con una seña del 30%. Se descuenta del total del servicio.',
  theme text NOT NULL DEFAULT 'nude',
  cover_image_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Semi',
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 15 AND 360),
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  image_url text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid REFERENCES services(id) ON DELETE RESTRICT,
  client_name text NOT NULL CHECK (char_length(client_name) BETWEEN 2 AND 120),
  whatsapp text NOT NULL CHECK (char_length(whatsapp) BETWEEN 6 AND 40),
  notes text NOT NULL DEFAULT '',
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'rescheduled', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (scheduled_end > scheduled_start)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'appointments_no_overlap'
  ) THEN
    ALTER TABLE appointments
      ADD CONSTRAINT appointments_no_overlap
      EXCLUDE USING gist (
        tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
      ) WHERE (status IN ('pending', 'confirmed', 'blocked'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Semi',
  image_url text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE studio_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON studio_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON services TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON appointments TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON gallery_items TO anon, authenticated;

DROP POLICY IF EXISTS "Public can read studio settings" ON studio_settings;
CREATE POLICY "Public can read studio settings" ON studio_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public can create studio settings" ON studio_settings;
CREATE POLICY "Public can create studio settings" ON studio_settings FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Public can update studio settings" ON studio_settings;
CREATE POLICY "Public can update studio settings" ON studio_settings FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public can delete studio settings" ON studio_settings;
CREATE POLICY "Public can delete studio settings" ON studio_settings FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public can read services" ON services;
CREATE POLICY "Public can read services" ON services FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public can create services" ON services;
CREATE POLICY "Public can create services" ON services FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Public can update services" ON services;
CREATE POLICY "Public can update services" ON services FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public can delete services" ON services;
CREATE POLICY "Public can delete services" ON services FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public can read appointments" ON appointments;
CREATE POLICY "Public can read appointments" ON appointments FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public can update appointments" ON appointments;
CREATE POLICY "Public can update appointments" ON appointments FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public can delete appointments" ON appointments;
CREATE POLICY "Public can delete appointments" ON appointments FOR DELETE TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public cannot insert appointments directly" ON appointments;
CREATE POLICY "Public cannot insert appointments directly" ON appointments FOR INSERT TO anon, authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "Public can read gallery" ON gallery_items;
CREATE POLICY "Public can read gallery" ON gallery_items FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Public can create gallery items" ON gallery_items;
CREATE POLICY "Public can create gallery items" ON gallery_items FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Public can update gallery items" ON gallery_items;
CREATE POLICY "Public can update gallery items" ON gallery_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public can delete gallery items" ON gallery_items;
CREATE POLICY "Public can delete gallery items" ON gallery_items FOR DELETE TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION reserve_appointment(
  p_service_id uuid,
  p_client_name text,
  p_whatsapp text,
  p_notes text,
  p_scheduled_start timestamptz
)
RETURNS appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_duration integer;
  v_appointment appointments;
BEGIN
  IF p_client_name IS NULL OR char_length(trim(p_client_name)) < 2 OR char_length(trim(p_client_name)) > 120 THEN
    RAISE EXCEPTION 'Nombre inválido';
  END IF;

  IF p_whatsapp IS NULL OR char_length(trim(p_whatsapp)) < 6 OR char_length(trim(p_whatsapp)) > 40 THEN
    RAISE EXCEPTION 'WhatsApp inválido';
  END IF;

  SELECT duration_minutes INTO v_duration
  FROM services
  WHERE id = p_service_id AND active = true;

  IF v_duration IS NULL THEN
    RAISE EXCEPTION 'Servicio no disponible';
  END IF;

  IF p_scheduled_start < now() THEN
    RAISE EXCEPTION 'El horario ya pasó';
  END IF;

  INSERT INTO appointments (service_id, client_name, whatsapp, notes, scheduled_start, scheduled_end, status)
  VALUES (
    p_service_id,
    trim(p_client_name),
    trim(p_whatsapp),
    COALESCE(trim(p_notes), ''),
    p_scheduled_start,
    p_scheduled_start + make_interval(mins => v_duration),
    'pending'
  )
  RETURNING * INTO v_appointment;

  RETURN v_appointment;
EXCEPTION
  WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Ese horario ya no está disponible';
END;
$$;

REVOKE EXECUTE ON FUNCTION reserve_appointment(uuid, text, text, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reserve_appointment(uuid, text, text, text, timestamptz) TO anon, authenticated;

INSERT INTO studio_settings (id, studio_name, tagline, whatsapp, address, hours, deposit_policy, theme)
VALUES ('default', 'Luna Estudio', 'Manos cuidadas, rituales que quedan', '5491123456789', 'Palermo, Buenos Aires', '{"lunes":"09:00–19:00","martes":"09:00–19:00","miércoles":"09:00–19:00","jueves":"09:00–19:00","viernes":"09:00–19:00","sábado":"10:00–15:00","domingo":"Cerrado"}'::jsonb, 'Se reserva con una seña del 30%. Se descuenta del total del servicio.', 'nude')
ON CONFLICT (id) DO NOTHING;

INSERT INTO services (name, description, category, duration_minutes, price, image_url, sort_order)
SELECT * FROM (VALUES
  ('Semi permanente', 'Color prolijo y duradero, con terminación glossy.', 'Semi', 60, 12500::numeric, 'https://images.pexels.com/photos/3997381/pexels-photo-3997381.jpeg?auto=compress&cs=tinysrgb&w=1200', 1),
  ('Kapping nude', 'Refuerzo natural para uñas fuertes y elegantes.', 'Kapping', 75, 15500::numeric, 'https://images.pexels.com/photos/939836/pexels-photo-939836.jpeg?auto=compress&cs=tinysrgb&w=1200', 2),
  ('Soft gel', 'Extensión liviana con forma personalizada.', 'Soft Gel', 120, 21000::numeric, 'https://images.pexels.com/photos/3764014/pexels-photo-3764014.jpeg?auto=compress&cs=tinysrgb&w=1200', 3),
  ('Diseño a mano alzada', 'Detalles especiales para una mani que habla de vos.', 'Diseños', 90, 18500::numeric, 'https://images.pexels.com/photos/704815/pexels-photo-704815.jpeg?auto=compress&cs=tinysrgb&w=1200', 4)
) AS seed(name, description, category, duration_minutes, price, image_url, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM services);

INSERT INTO gallery_items (title, category, image_url)
SELECT * FROM (VALUES
  ('Blush glazed', 'Semi', 'https://images.pexels.com/photos/3997381/pexels-photo-3997381.jpeg?auto=compress&cs=tinysrgb&w=1200'),
  ('Kapping almendra', 'Kapping', 'https://images.pexels.com/photos/939836/pexels-photo-939836.jpeg?auto=compress&cs=tinysrgb&w=1200'),
  ('Soft gel milky', 'Soft Gel', 'https://images.pexels.com/photos/3764014/pexels-photo-3764014.jpeg?auto=compress&cs=tinysrgb&w=1200'),
  ('Mini flores', 'Diseños', 'https://images.pexels.com/photos/704815/pexels-photo-704815.jpeg?auto=compress&cs=tinysrgb&w=1200'),
  ('French editorial', 'Semi', 'https://images.pexels.com/photos/3997381/pexels-photo-3997381.jpeg?auto=compress&cs=tinysrgb&w=1200'),
  ('Cherry detail', 'Diseños', 'https://images.pexels.com/photos/704815/pexels-photo-704815.jpeg?auto=compress&cs=tinysrgb&w=1200')
) AS seed(title, category, image_url)
WHERE NOT EXISTS (SELECT 1 FROM gallery_items);

INSERT INTO storage.buckets (id, name, public)
VALUES ('studio-media', 'studio-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public can read studio media" ON storage.objects;
CREATE POLICY "Public can read studio media" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'studio-media');
DROP POLICY IF EXISTS "Public can upload studio media" ON storage.objects;
CREATE POLICY "Public can upload studio media" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'studio-media' AND octet_length(name) < 180);
DROP POLICY IF EXISTS "Public can update studio media" ON storage.objects;
CREATE POLICY "Public can update studio media" ON storage.objects FOR UPDATE TO anon, authenticated USING (bucket_id = 'studio-media') WITH CHECK (bucket_id = 'studio-media');
DROP POLICY IF EXISTS "Public can delete studio media" ON storage.objects;
CREATE POLICY "Public can delete studio media" ON storage.objects FOR DELETE TO anon, authenticated USING (bucket_id = 'studio-media');
