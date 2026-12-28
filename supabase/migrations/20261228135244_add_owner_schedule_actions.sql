/*
# Add safe owner schedule actions

1. New server-side action
- `block_appointment`: creates a blocked time range without exposing direct appointment inserts to the browser.

2. Validation
- Rejects empty or inverted ranges.
- Uses the existing exclusion constraint so a blocked period cannot overlap a pending or confirmed booking.

3. Security
- Revokes the function from the default PUBLIC role and grants it to the same no-sign-in roles used by this single-studio app.
- No table columns or existing records are removed or changed.
*/

CREATE OR REPLACE FUNCTION block_appointment(
  p_scheduled_start timestamptz,
  p_scheduled_end timestamptz,
  p_notes text
)
RETURNS appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_appointment appointments;
BEGIN
  IF p_scheduled_start IS NULL OR p_scheduled_end IS NULL OR p_scheduled_end <= p_scheduled_start THEN
    RAISE EXCEPTION 'Rango horario inválido';
  END IF;

  INSERT INTO appointments (service_id, client_name, whatsapp, notes, scheduled_start, scheduled_end, status)
  VALUES (NULL, 'Bloqueo de agenda', '—', COALESCE(trim(p_notes), 'Horario bloqueado'), p_scheduled_start, p_scheduled_end, 'blocked')
  RETURNING * INTO v_appointment;

  RETURN v_appointment;
EXCEPTION
  WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Ese horario ya está ocupado';
END;
$$;

REVOKE EXECUTE ON FUNCTION block_appointment(timestamptz, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION block_appointment(timestamptz, timestamptz, text) TO anon, authenticated;
