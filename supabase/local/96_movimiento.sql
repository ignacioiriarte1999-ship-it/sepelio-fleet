-- SOLO DESARROLLO LOCAL. Movimiento de muestra: tres meses de operación inventada.
-- NO usar nada de esto en producción.
--
-- 95_semilla.sql deja los maestros (usuarios, choferes, vehículos, proveedores, planes). Sin esto,
-- todas las pantallas operativas se ven vacías y no hay con qué probar: ni rendimiento de combustible,
-- ni costos, ni avisos, ni el tablero.
--
-- Todo va relativo a `current_date`, así que después de cada `./scripts/local.sh reiniciar-datos`
-- los datos vuelven a quedar recientes: lo que vence en 5 días sigue venciendo en 5 días.
--
-- Las fechas de los hechos (fecha_hora, inicio, fecha_ingreso) son las de abajo; `creado_at` no, porque
-- lo pone el trigger de sello con la hora real del reinicio. El autor sí es de verdad: se fija
-- `request.jwt.claims`, que es de donde `auth.uid()` lee, así cada registro queda a nombre de quien
-- lo habría cargado. Sin eso los gastos no se podrían aprobar (la base exige un aprobador con rol).
--
-- Los kilómetros de cada vehículo forman una sola línea de tiempo creciente: la base rechaza una
-- lectura que sea menor que la anterior o mayor que una posterior, y cargas, asignaciones, órdenes
-- y novedades generan lecturas solas. Si tocás los números, respetá el orden cronológico.

-- ---------------------------------------------------------------------------------------------
-- Ayudantes. Viven en pg_temp: se borran solos al terminar la sesión, no quedan en el esquema.
-- ---------------------------------------------------------------------------------------------
create function pg_temp.veh(p text) returns uuid language sql stable as
  $$ select id from public.vehiculos where patente = p $$;
create function pg_temp.cho(p text) returns uuid language sql stable as
  $$ select id from public.choferes where legajo = p $$;
create function pg_temp.prov(p text) returns uuid language sql stable as
  $$ select id from public.proveedores where razon_social = p $$;
create function pg_temp.cat(p text) returns uuid language sql stable as
  $$ select id from public.categorias_gasto where nombre = p $$;
create function pg_temp.serv(p text) returns uuid language sql stable as
  $$ select id from public.servicios_funebres where numero = p $$;

-- Un momento, en hora argentina: pg_temp.t(-14, '08:30') = las 8:30 de hace catorce días.
create function pg_temp.t(p_dias int, p_hora text) returns timestamptz language sql stable as
  $$ select (((current_date + p_dias)::timestamp + p_hora::time) at time zone 'America/Argentina/Buenos_Aires') $$;

-- Actúa como el usuario indicado: `auth.uid()` lo lee de acá, igual que con una sesión de verdad.
create function pg_temp.como(p_email text) returns void language plpgsql as $$
declare v_id uuid;
begin
  select id into strict v_id from public.perfiles where email = p_email;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_id, 'role', 'authenticated', 'aal', 'aal2')::text, false);
end $$;

-- Una carga de combustible. El importe sale de litros × precio (la base lo controla con 1% de tolerancia)
-- y la lectura de odómetro la genera el trigger.
create function pg_temp.carga(p_patente text, p_dias int, p_hora text, p_km int,
                              p_litros numeric, p_precio numeric, p_comb tipo_combustible,
                              p_lleno boolean default true, p_medio text default 'cuenta_corriente',
                              p_legajo text default null) returns void language sql as $$
  insert into public.cargas_combustible
    (vehiculo_id, chofer_id, fecha_hora, litros, precio_litro, importe_total, km,
     tanque_lleno, combustible, proveedor_id, medio_pago, nro_comprobante)
  values (pg_temp.veh(p_patente), pg_temp.cho(p_legajo), pg_temp.t(p_dias, p_hora),
          p_litros, p_precio, round(p_litros * p_precio, 2), p_km,
          p_lleno, p_comb, pg_temp.prov('Estación Central'), p_medio,
          'FC-' || to_char(current_date + p_dias, 'YYYYMMDD') || '-' || p_patente);
$$;

-- Una asignación cerrada. Nace en curso (eso registra el km de salida) y después se cierra
-- (eso registra el de llegada), igual que haría la aplicación.
create function pg_temp.asignacion(p_patente text, p_legajo text, p_tipo tipo_asignacion,
                                   p_servicio text, p_dias int, p_desde text, p_km_ini int,
                                   p_hasta text, p_km_fin int, p_obs text default null)
returns void language plpgsql as $$
declare v_id uuid;
begin
  insert into public.asignaciones (vehiculo_id, chofer_id, tipo, servicio_id, inicio, km_inicio, estado, observaciones)
  values (pg_temp.veh(p_patente), pg_temp.cho(p_legajo), p_tipo,
          case when p_servicio is null then null else pg_temp.serv(p_servicio) end,
          pg_temp.t(p_dias, p_desde), p_km_ini, 'en_curso', p_obs)
  returning id into v_id;
  update public.asignaciones
     set estado = 'cerrada', fin = pg_temp.t(p_dias, p_hasta), km_fin = p_km_fin
   where id = v_id;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Antigüedad. La semilla da de alta a vehículos y choferes con fecha de hoy; con tres meses de
-- historia atrás eso no cierra: para la aplicación no existían cuando salieron a trabajar, y el
-- reparto de los gastos generales se queda sin vehículos a los que imputar el período.
--
-- Las altas son de hace unos meses, no de hace años, y eso importa: el vencimiento de cada plan de
-- mantenimiento se cuenta desde el alta del vehículo. Con un alta vieja los planes aparecen vencidos
-- desde 2021 y la pantalla se llena de avisos de algo que nunca pasó. Así, en cambio, el service de
-- los 180 días de cada coche fúnebre cae dentro del próximo mes: justo lo que conviene ver.
-- La fecha de ingreso de los choferes es aparte: son empleados desde antes que existiera el sistema.
-- ---------------------------------------------------------------------------------------------
select pg_temp.como('admin@sepelio.local');

update public.vehiculos v set fecha_alta = current_date - a.dias
  from (values ('AB123CD', 170), ('AC456EF', 150), ('AD789GH', 160),
               ('AE012IJ', 140), ('AF345KL', 175)) as a(patente, dias)
 where v.patente = a.patente;

update public.choferes c set fecha_ingreso = current_date - a.dias
  from (values ('101', 1500), ('102', 800), ('103', 2400)) as a(legajo, dias)
 where c.legajo = a.legajo;

-- ---------------------------------------------------------------------------------------------
-- Punto de partida del odómetro. Sin esto los cinco vehículos arrancan en cero y los informes
-- de costo por kilómetro no dicen nada.
-- ---------------------------------------------------------------------------------------------

insert into public.lecturas_odometro (vehiculo_id, km, fecha_hora, origen) values
  (pg_temp.veh('AB123CD'), 184300, pg_temp.t(-90, '09:00'), 'manual'),
  (pg_temp.veh('AC456EF'), 263900, pg_temp.t(-90, '09:05'), 'manual'),
  (pg_temp.veh('AD789GH'), 121450, pg_temp.t(-90, '09:10'), 'manual'),
  (pg_temp.veh('AE012IJ'),  68200, pg_temp.t(-90, '09:15'), 'manual'),
  (pg_temp.veh('AF345KL'),  95700, pg_temp.t(-90, '09:20'), 'manual');

-- ---------------------------------------------------------------------------------------------
-- Documentación. Los vencimientos están escalonados a propósito: uno ya vencido, dos en la próxima
-- semana y el resto lejos, para que el tablero y los recordatorios tengan algo que avisar.
-- ---------------------------------------------------------------------------------------------
insert into public.documentos (vehiculo_id, tipo, numero, emision, vencimiento) values
  (pg_temp.veh('AB123CD'), 'seguro',       'POL-110482', current_date - 356, current_date + 9),
  (pg_temp.veh('AB123CD'), 'rto',          'RTO-44120',  current_date - 245, current_date + 120),
  (pg_temp.veh('AB123CD'), 'cedula_verde', 'CV-AB123CD', current_date - 1400, null),
  (pg_temp.veh('AC456EF'), 'seguro',       'POL-110483', current_date - 320, current_date + 45),
  (pg_temp.veh('AC456EF'), 'rto',          'RTO-44121',  current_date - 360, current_date + 5),
  (pg_temp.veh('AC456EF'), 'cedula_verde', 'CV-AC456EF', current_date - 2100, null),
  (pg_temp.veh('AD789GH'), 'seguro',       'POL-110484', current_date - 368, current_date - 3),
  (pg_temp.veh('AD789GH'), 'rto',          'RTO-44122',  current_date - 165, current_date + 200),
  (pg_temp.veh('AE012IJ'), 'seguro',       'POL-110485', current_date - 185, current_date + 180),
  (pg_temp.veh('AE012IJ'), 'rto',          'RTO-44123',  current_date - 305, current_date + 60),
  (pg_temp.veh('AF345KL'), 'seguro',       'POL-110486', current_date - 340, current_date + 25),
  (pg_temp.veh('AF345KL'), 'rto',          'RTO-44124',  current_date - 55,  current_date + 310);

-- ---------------------------------------------------------------------------------------------
-- Servicios fúnebres. Siete cerrados, uno en curso, uno programado para mañana y uno cancelado:
-- así se ven los cuatro estados sin tener que tocar nada.
-- ---------------------------------------------------------------------------------------------
select pg_temp.como('operador@sepelio.local');

insert into public.servicios_funebres (numero, tipo, inicio, fin, origen, destino, observaciones) values
  ('SF-2026-0101', 'inhumacion', pg_temp.t(-40, '08:00'), pg_temp.t(-40, '14:00'), 'Sala velatoria Central', 'Cementerio Municipal', null),
  ('SF-2026-0102', 'cremacion',  pg_temp.t(-33, '08:30'), pg_temp.t(-33, '16:00'), 'Sanatorio del Norte', 'Crematorio Parque Sur', null),
  ('SF-2026-0103', 'traslado',   pg_temp.t(-27, '07:00'), pg_temp.t(-27, '17:00'), 'Hospital Regional', 'Chivilcoy', 'Traslado interurbano, 230 km ida'),
  ('SF-2026-0104', 'velatorio',  pg_temp.t(-21, '09:00'), pg_temp.t(-21, '15:00'), 'Domicilio particular', 'Sala velatoria Central', null),
  ('SF-2026-0105', 'inhumacion', pg_temp.t(-14, '07:00'), pg_temp.t(-14, '18:00'), 'Sala velatoria Oeste', 'Cementerio Parque', null),
  ('SF-2026-0106', 'traslado',   pg_temp.t(-9,  '07:00'), pg_temp.t(-9,  '19:00'), 'Clínica San Martín', 'Mercedes', null),
  ('SF-2026-0107', 'inhumacion', pg_temp.t(-4,  '08:00'), pg_temp.t(-4,  '13:00'), 'Sala velatoria Central', 'Cementerio Municipal', null),
  ('SF-2026-0108', 'cremacion',  pg_temp.t(0,   '07:30'), null,                    'Sanatorio del Norte', 'Crematorio Parque Sur', 'En curso'),
  ('SF-2026-0109', 'inhumacion', pg_temp.t(1,   '09:00'), null,                    'Sala velatoria Oeste', 'Cementerio Parque', 'Confirmado por la familia'),
  ('SF-2026-0110', 'traslado',   pg_temp.t(-6,  '10:00'), null,                    'Hospital Regional', 'Luján', null);

-- Nacen todos programados (lo fuerza la base); acá se los lleva al estado que corresponde.
update public.servicios_funebres set estado = 'en_curso'
 where numero in ('SF-2026-0101','SF-2026-0102','SF-2026-0103','SF-2026-0104',
                  'SF-2026-0105','SF-2026-0106','SF-2026-0107','SF-2026-0108');
-- Se finalizan más abajo, recién después de asignarles la unidad: un servicio finalizado ya no
-- admite asignaciones nuevas.

-- ---------------------------------------------------------------------------------------------
-- Asignaciones. Cada servicio cerrado tiene la suya; además una permanente abierta (la camioneta
-- a cargo de una chofer) y una administrativa cerrada.
--
-- Van en orden cronológico y no por vehículo, y eso no es un capricho: mientras una asignación está
-- abierta su rango de tiempo no tiene fin, y la base no deja que dos asignaciones del mismo vehículo
-- (ni del mismo chofer, salvo las permanentes) se pisen. Insertar una vieja después de una nueva
-- choca contra esa regla.
-- ---------------------------------------------------------------------------------------------
select pg_temp.asignacion('AB123CD', '101', 'servicio', 'SF-2026-0101', -40, '08:00', 185420, '14:00', 185510);
select pg_temp.asignacion('AC456EF', '102', 'servicio', 'SF-2026-0102', -33, '08:30', 265100, '16:00', 265210);

-- La camioneta queda a cargo de Lucía: asignación permanente, sin fecha de fin. Ocupa el vehículo,
-- pero no al chofer: Lucía puede manejar otra unidad, y más abajo lo hace.
insert into public.asignaciones (vehiculo_id, chofer_id, tipo, inicio, km_inicio, estado, observaciones)
values (pg_temp.veh('AE012IJ'), pg_temp.cho('102'), 'permanente', pg_temp.t(-30, '08:00'), 69050, 'en_curso',
        'Custodia permanente de la camioneta.');

select pg_temp.asignacion('AD789GH', '103', 'servicio', 'SF-2026-0103', -27, '07:00', 122900, '17:00', 123360, 'Traslado a Chivilcoy');
select pg_temp.asignacion('AB123CD', '101', 'servicio', 'SF-2026-0104', -21, '09:00', 185900, '15:00', 185970);
select pg_temp.asignacion('AF345KL', '103', 'administrativo', null,     -17, '09:00',  96280, '18:00',  96360, 'Trámites en el registro');
select pg_temp.asignacion('AC456EF', '103', 'servicio', 'SF-2026-0105', -14, '07:00', 265700, '18:00', 265860);
select pg_temp.asignacion('AD789GH', '102', 'servicio', 'SF-2026-0106', -9,  '07:00', 123700, '19:00', 124060, 'Traslado a Mercedes');

-- El servicio cancelado: tenía unidad asignada y, al cancelarlo, la base cancela la asignación sola.
-- Es el caso que conviene mirar para entender la regla.
insert into public.asignaciones (vehiculo_id, chofer_id, tipo, servicio_id, inicio, estado)
values (pg_temp.veh('AD789GH'), pg_temp.cho('103'), 'servicio', pg_temp.serv('SF-2026-0110'),
        pg_temp.t(-6, '10:00'), 'programada');
update public.servicios_funebres set estado = 'cancelado' where numero = 'SF-2026-0110';

select pg_temp.asignacion('AB123CD', '101', 'servicio', 'SF-2026-0107', -4,  '08:00', 186450, '13:00', 186550);

-- El servicio de hoy, con su asignación todavía abierta.
insert into public.asignaciones (vehiculo_id, chofer_id, tipo, servicio_id, inicio, km_inicio, estado)
values (pg_temp.veh('AC456EF'), pg_temp.cho('101'), 'servicio', pg_temp.serv('SF-2026-0108'),
        pg_temp.t(0, '07:30'), 266700, 'en_curso');

-- El de mañana, todavía programado.
insert into public.asignaciones (vehiculo_id, chofer_id, tipo, servicio_id, inicio, estado)
values (pg_temp.veh('AB123CD'), pg_temp.cho('103'), 'servicio', pg_temp.serv('SF-2026-0109'),
        pg_temp.t(1, '09:00'), 'programada');

-- Ahora sí: con las asignaciones cerradas, los servicios ya pasados se finalizan.
update public.servicios_funebres set estado = 'finalizado'
 where numero in ('SF-2026-0101','SF-2026-0102','SF-2026-0103','SF-2026-0104',
                  'SF-2026-0105','SF-2026-0106','SF-2026-0107');

-- ---------------------------------------------------------------------------------------------
-- Combustible. Siempre tanque lleno y al menos dos cargas por vehículo: es lo que necesita la
-- vista de rendimiento para poder calcular km/l entre una carga y la siguiente.
-- ---------------------------------------------------------------------------------------------
select pg_temp.como('chofer@sepelio.local');

select pg_temp.carga('AB123CD', -60, '10:00', 185050, 68, 1420, 'gasoil', true, 'cuenta_corriente', '101');
select pg_temp.carga('AB123CD', -30, '11:00', 185650, 66, 1490, 'gasoil', true, 'cuenta_corriente', '101');
select pg_temp.carga('AB123CD', -12, '10:30', 186230, 64, 1535, 'gasoil', true, 'cuenta_corriente', '101');
select pg_temp.carga('AB123CD', -2,  '09:00', 186830, 67, 1565, 'gasoil', true, 'cuenta_corriente', '101');

select pg_temp.carga('AC456EF', -55, '10:00', 264800, 74, 1430, 'gasoil', true, 'cuenta_corriente', '102');
select pg_temp.carga('AC456EF', -25, '11:00', 265430, 72, 1505, 'gasoil', true, 'cuenta_corriente', '103');
select pg_temp.carga('AC456EF', -11, '09:30', 266010, 70, 1540, 'gasoil', true, 'cuenta_corriente', '103');
select pg_temp.carga('AC456EF', -1,  '09:00', 266600, 69, 1570, 'gasoil', true, 'tarjeta',          '101');

select pg_temp.carga('AD789GH', -50, '10:00', 122300, 60, 1440, 'gasoil', true, 'cuenta_corriente', '103');
select pg_temp.carga('AD789GH', -30, '09:00', 122790, 55, 1490, 'gasoil', true, 'cuenta_corriente', '103');
select pg_temp.carga('AD789GH', -20, '11:00', 123420, 70, 1515, 'gasoil', true, 'cuenta_corriente', '103');
select pg_temp.carga('AD789GH', -3,  '10:00', 124070, 72, 1560, 'gasoil', true, 'efectivo',         '102');

select pg_temp.carga('AE012IJ', -45, '10:00',  68900, 55, 1450, 'gasoil', true, 'cuenta_corriente', '102');
select pg_temp.carga('AE012IJ', -18, '11:00',  69540, 58, 1520, 'gasoil', true, 'cuenta_corriente', '102');
select pg_temp.carga('AE012IJ', -6,  '10:00',  70090, 50, 1555, 'gasoil', true, 'cuenta_corriente', '102');

select pg_temp.carga('AF345KL', -40, '10:00',  96150, 44, 1460, 'nafta',  true, 'tarjeta', '103');
select pg_temp.carga('AF345KL', -12, '11:00',  96630, 40, 1535, 'nafta',  true, 'tarjeta', '103');

-- ---------------------------------------------------------------------------------------------
-- Novedades. Una de cada tipo que importa, en estados distintos. Las que llevan km generan su
-- propia lectura de odómetro.
-- ---------------------------------------------------------------------------------------------
select pg_temp.como('operador@sepelio.local');

insert into public.novedades (vehiculo_id, chofer_id, tipo, severidad, fecha_hora, km, descripcion) values
  (pg_temp.veh('AC456EF'), pg_temp.cho('103'), 'falla', 'alta', pg_temp.t(-8, '12:00'), 266090,
   'Ruido metálico al frenar en descenso. Se pidió revisión de pastillas y discos delanteros.'),
  (pg_temp.veh('AD789GH'), pg_temp.cho('102'), 'multa', 'media', pg_temp.t(-2, '11:00'), 124120,
   'Infracción por exceso de velocidad en Ruta 5, km 92. Acta 2026-884210.'),
  (pg_temp.veh('AE012IJ'), pg_temp.cho('102'), 'siniestro', 'critica', pg_temp.t(-1, '14:00'), 70180,
   'Choque leve en playa de estacionamiento: paragolpes trasero y portón hundidos. Sin lesionados.'),
  (pg_temp.veh('AB123CD'), pg_temp.cho('101'), 'observacion', 'baja', pg_temp.t(-1, '16:00'), 186880,
   'Luz de posición trasera izquierda quemada.');

update public.novedades set monto = 85000, vencimiento_pago = current_date + 12 where tipo = 'multa';
update public.novedades set estado = 'en_proceso' where tipo = 'falla';
update public.novedades set estado = 'resuelta', resolucion = 'Se reemplazó la lámpara en el taller propio.'
 where tipo = 'observacion';

-- ---------------------------------------------------------------------------------------------
-- Mantenimiento. Dos órdenes cerradas con sus repuestos y una abierta: esa última deja al Voyage
-- en taller, que es el estado que la base maneja sola a partir de la orden.
-- ---------------------------------------------------------------------------------------------
insert into public.ordenes_mantenimiento
  (vehiculo_id, plan_id, tipo, estado, proveedor_id, fecha_ingreso, fecha_egreso, km, descripcion,
   costo_mano_obra, costo_repuestos)
values
  (pg_temp.veh('AB123CD'),
   (select id from public.planes_mantenimiento where tarea = 'Service general (aceite y filtros)' limit 1),
   'preventivo', 'cerrada', pg_temp.prov('Taller Sur'),
   current_date - 8, current_date - 7, 186320,
   'Service de 10.000 km: aceite, filtros de aceite, aire y combustible.', 85000, 142000),
  (pg_temp.veh('AC456EF'), null, 'correctivo', 'cerrada', pg_temp.prov('Frenos del Oeste'),
   current_date - 5, current_date - 3, 266150,
   'Cambio de pastillas y rectificado de discos delanteros (por novedad de ruido al frenar).',
   120000, 265000),
  (pg_temp.veh('AF345KL'), null, 'preventivo', 'en_taller', pg_temp.prov('Taller Sur'),
   current_date - 6, null, 96700,
   'Service general y revisión de tren delantero. Esperando repuestos.', 0, 0);

insert into public.orden_items (orden_id, concepto, cantidad, precio_unitario)
select o.id, i.concepto, i.cantidad, i.precio
  from public.ordenes_mantenimiento o
  join public.vehiculos v on v.id = o.vehiculo_id
  join (values
    ('AB123CD', 'Aceite sintético 5W-30 (litro)',      8, 11500),
    ('AB123CD', 'Filtro de aceite',                    1, 18000),
    ('AB123CD', 'Filtro de aire',                      1, 16000),
    ('AB123CD', 'Filtro de combustible',               1, 16000),
    ('AC456EF', 'Juego de pastillas delanteras',       1, 145000),
    ('AC456EF', 'Disco de freno delantero',            2, 60000)
  ) as i(patente, concepto, cantidad, precio) on i.patente = v.patente
 where o.estado = 'cerrada';

-- ---------------------------------------------------------------------------------------------
-- Gastos. Mezcla de directos (con vehículo o servicio) y generales, que es lo que después reparte
-- la distribución de costos. Se cargan como operador y los aprueba el gerente: la base no deja
-- que el mismo usuario haga las dos cosas.
-- ---------------------------------------------------------------------------------------------
insert into public.gastos (tipo_gasto, categoria_id, fecha, importe, descripcion, proveedor_id, vehiculo_id, servicio_id, nro_comprobante) values
  ('directo', pg_temp.cat('Seguro'), current_date - 35, 196000, 'Cuota mensual de seguro — Sprinter', pg_temp.prov('Seguros del Plata'), pg_temp.veh('AB123CD'), null, 'A-0004-00012841'),
  ('directo', pg_temp.cat('Seguro'), current_date - 35, 188000, 'Cuota mensual de seguro — Transit',  pg_temp.prov('Seguros del Plata'), pg_temp.veh('AC456EF'), null, 'A-0004-00012842'),
  ('directo', pg_temp.cat('Seguro'), current_date - 5,  196000, 'Cuota mensual de seguro — Sprinter', pg_temp.prov('Seguros del Plata'), pg_temp.veh('AB123CD'), null, 'A-0004-00013107'),
  ('directo', pg_temp.cat('Patente y tasas'), current_date - 28, 142500, 'Patente bimestral — Sprinter', null, pg_temp.veh('AB123CD'), null, null),
  ('directo', pg_temp.cat('Lavado'), current_date - 13, 32000, 'Lavado completo antes del servicio', null, pg_temp.veh('AC456EF'), null, null),
  ('directo', pg_temp.cat('Peaje'),  current_date - 27, 18400, 'Peajes Ruta 5 ida y vuelta', null, null, pg_temp.serv('SF-2026-0103'), null),
  ('directo', pg_temp.cat('Peaje'),  current_date - 9,  16900, 'Peajes Ruta 5 — traslado a Mercedes', null, null, pg_temp.serv('SF-2026-0106'), null),
  ('directo', pg_temp.cat('Multa'),  current_date - 2,  85000, 'Multa por exceso de velocidad. Acta 2026-884210.', null, pg_temp.veh('AD789GH'), null, null),
  ('general', pg_temp.cat('Alquiler y servicios del predio'), current_date - 30, 620000, 'Alquiler del galpón y cochera — mes anterior', null, null, null, 'B-0002-00000911'),
  ('general', pg_temp.cat('Alquiler y servicios del predio'), current_date - 1,  645000, 'Alquiler del galpón y cochera — mes en curso', null, null, null, 'B-0002-00001004'),
  ('general', pg_temp.cat('Administración'), current_date - 20, 310000, 'Honorarios del estudio contable', null, null, null, 'C-0001-00004477'),
  ('general', pg_temp.cat('Otros'), current_date - 16, 74500, 'Insumos de limpieza y desinfección', null, null, null, null);

-- Lo de más de una semana ya pasó por aprobación; lo reciente sigue pendiente, para que la bandeja
-- de aprobaciones no quede vacía.
select pg_temp.como('gerente@sepelio.local');
update public.gastos set estado_aprobacion = 'aprobado' where fecha <= current_date - 7;

-- Un gasto general no llega a ningún vehículo hasta que alguien decide cómo repartirlo. Se usan las
-- mismas funciones que la aplicación, así que el reparto queda al centavo: uno por kilómetro
-- recorrido, otro en partes iguales y un tercero contra los servicios del mes. El alquiler del mes
-- en curso queda sin repartir a propósito, para ver también ese estado.
-- El período sale de la fecha del propio gasto: así sigue siendo el mes correcto cualquier día que
-- se reinicie la base.
do $$
declare g record;
begin
  for g in
    select id, fecha,
           date_trunc('month', fecha)::date as desde,
           (date_trunc('month', fecha) + interval '1 month - 1 day')::date as hasta,
           case descripcion
             when 'Alquiler del galpón y cochera — mes anterior' then 'por_km'
             when 'Honorarios del estudio contable'              then 'partes_iguales'
           end as criterio
      from public.gastos
     where descripcion in ('Alquiler del galpón y cochera — mes anterior', 'Honorarios del estudio contable')
  loop
    perform public.distribuir_gasto('semilla-' || g.id, g.id, g.criterio::criterio_distribucion,
                                    g.desde, g.hasta, null, true);
  end loop;

  select id, date_trunc('month', fecha)::date as desde,
         (date_trunc('month', fecha) + interval '1 month - 1 day')::date as hasta
    into g from public.gastos where descripcion = 'Insumos de limpieza y desinfección';
  perform public.distribuir_gasto_servicios('semilla-' || g.id, g.id, 'partes_iguales',
                                            g.desde, g.hasta, true);
end $$;

-- ---------------------------------------------------------------------------------------------
-- Avisos. Se generan con las mismas funciones que corre la tarea programada en producción, así
-- que lo que se ve en pantalla es lo que la base habría avisado sola.
-- ---------------------------------------------------------------------------------------------
select pg_temp.como('admin@sepelio.local');
select public.generar_recordatorios(current_date, null);
select public.generar_alertas(now());

-- Fin: se deja de actuar como nadie.
select set_config('request.jwt.claims', '', false);
