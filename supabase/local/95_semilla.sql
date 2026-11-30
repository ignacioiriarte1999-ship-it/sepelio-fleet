-- SOLO DESARROLLO LOCAL. Usuarios de prueba (uno por rol) y datos de muestra mínimos.
-- Contraseña de todos los usuarios de prueba: ver docs/LOCAL.md. NO usar nada de esto en producción.
do $$
declare r record; v_id uuid;
begin
  for r in select * from (values
    ('admin@sepelio.local','admin'), ('gerente@sepelio.local','gerente'), ('operador@sepelio.local','operador'),
    ('consulta@sepelio.local','consulta'), ('chofer@sepelio.local','chofer')) as t(email, rol)
  loop
    insert into auth.users (email, encrypted_password) values (r.email, extensions.crypt('Sepelio-Local-2026', extensions.gen_salt('bf')))
    returning id into v_id;
    update public.perfiles set rol = r.rol::rol_usuario, activo = true where id = v_id;
  end loop;
end $$;

-- En local no hay autenticador (TOTP): se desactiva la exigencia de segundo factor. En producción debe quedar en true.
update public.configuracion set valor = 'false' where clave = 'mfa_obligatorio';

insert into public.choferes (perfil_id, legajo, nombre, apellido, licencia_categoria, licencia_numero, licencia_vencimiento)
  select id, '101', 'Marcos', 'Pereyra', 'D1', 'LIC-0101', current_date + 200 from public.perfiles where email = 'chofer@sepelio.local';
insert into public.choferes (legajo, nombre, apellido, licencia_categoria, licencia_numero, licencia_vencimiento) values
  ('102', 'Lucía', 'Benítez', 'D1', 'LIC-0102', current_date + 20),
  ('103', 'Darío', 'Funes', 'B1', 'LIC-0103', current_date + 400);

insert into public.vehiculos (patente, tipo, marca, modelo, anio, combustible, capacidad_tanque_l) values
  ('AB123CD', 'funebre', 'Mercedes-Benz', 'Sprinter', 2021, 'gasoil', 75),
  ('AC456EF', 'funebre', 'Ford', 'Transit', 2019, 'gasoil', 80),
  ('AD789GH', 'traslado', 'Renault', 'Master', 2020, 'gasoil', 80),
  ('AE012IJ', 'camioneta', 'Toyota', 'Hilux', 2022, 'gasoil', 80),
  ('AF345KL', 'administrativo', 'Volkswagen', 'Voyage', 2018, 'nafta', 50);

-- Proveedores y plan de mantenimiento de ejemplo (para completar los desplegables de órdenes y gastos).
insert into public.proveedores (razon_social, cuit, tipo, contacto, telefono) values
  ('Taller Sur', '30700000011', 'taller', 'Recepción', '11 5555-0101'),
  ('Frenos del Oeste', '30700000028', 'taller', 'Ventas', '11 5555-0144'),
  ('Estación Central', '30700000035', 'estacion', null, '11 5555-0190'),
  ('Seguros del Plata', '30700000042', 'aseguradora', 'Cuentas', '11 5555-0177');
insert into public.planes_mantenimiento (tipo_vehiculo, tarea, intervalo_km, intervalo_dias) values
  ('funebre', 'Service general (aceite y filtros)', 10000, 180),
  ('funebre', 'Revisión de frenos', 20000, 365);
insert into public.planes_mantenimiento (vehiculo_id, tarea, intervalo_dias)
  select id, 'Verificación técnica (VTV)', 365 from public.vehiculos where patente = 'AB123CD';
