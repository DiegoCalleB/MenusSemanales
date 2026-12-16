-- guardar_estado_hogar: que un cliente desfasado no pueda quemar la CPU en bucle.
--
-- Hasta ahora, si la versión esperada no coincidía, la función lanzaba un error de
-- conflicto (40001) y un cliente atascado reintentaba cientos de veces por segundo
-- (799,8 millones de llamadas en diciembre de 2026, CPU del proyecto al ~98 %).
-- Ahora, en caso de conflicto, la función devuelve la versión actual del servidor
-- sin escribir nada: el cliente se resincroniza solo y deja de reintentar. Si el
-- estado que manda es idéntico al guardado, tampoco escribe (guardado sin efecto).
-- Esta migración recoge el arreglo que se aplicó en caliente el 2026-12-16.

create or replace function public.guardar_estado_hogar(p_hogar_id uuid, p_version_esperada bigint, p_estado jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_version bigint;
  v_estado_actual jsonb;
begin
  if v_user is null then raise exception 'Se requiere sesión' using errcode = '28000'; end if;
  if not privado.es_miembro(p_hogar_id) then raise exception 'No perteneces a este hogar' using errcode = '42501'; end if;
  if p_estado is null or jsonb_typeof(p_estado) <> 'object' then raise exception 'El estado debe ser un objeto' using errcode = '22023'; end if;
  if octet_length(p_estado::text) > 1500000 then raise exception 'El estado es demasiado grande' using errcode = '54000'; end if;
  if p_version_esperada = 0 then
    begin
      insert into public.hogar_estado (hogar_id, version, estado, actualizado_por)
      values (p_hogar_id, 1, p_estado, v_user) returning version into v_version;
    exception when unique_violation then
      select version into v_version from public.hogar_estado where hogar_id = p_hogar_id;
    end;
    return v_version;
  end if;
  select version, estado into v_version, v_estado_actual from public.hogar_estado where hogar_id = p_hogar_id;
  if v_version is null then return 0; end if;
  if v_estado_actual = p_estado then return v_version; end if;
  if v_version <> p_version_esperada then return v_version; end if;
  update public.hogar_estado
     set estado = p_estado, version = version + 1, actualizado_en = now(), actualizado_por = v_user
   where hogar_id = p_hogar_id and version = p_version_esperada
   returning version into v_version;
  if v_version is null then
    select version into v_version from public.hogar_estado where hogar_id = p_hogar_id;
  end if;
  return v_version;
end; $$;
