
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "archivos": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"bucket": string,"bytes": number,"clasificacion": Database["public"]['Enums']["clasificacion_dato"],"creado_at": string,"creado_por": string | null,"id": string,"mime": string,"motivo_anulacion": string | null,"nombre_original": string | null,"path": string,"sha256": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"bucket": string,"bytes": number,"clasificacion"?: Database["public"]['Enums']["clasificacion_dato"],"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"mime": string,"motivo_anulacion"?: string | null,"nombre_original"?: string | null,"path": string,"sha256": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"bucket"?: string,"bytes"?: number,"clasificacion"?: Database["public"]['Enums']["clasificacion_dato"],"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"mime"?: string,"motivo_anulacion"?: string | null,"nombre_original"?: string | null,"path"?: string,"sha256"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "archivos_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archivos_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archivos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"asignaciones": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"chofer_id": string,"creado_at": string,"creado_por": string | null,"estado": Database["public"]['Enums']["estado_asignacion"],"fin": string | null,"id": string,"inicio": string,"km_fin": number | null,"km_inicio": number | null,"motivo_anulacion": string | null,"observaciones": string | null,"referencia_servicio": string | null,"servicio_id": string | null,"tipo": Database["public"]['Enums']["tipo_asignacion"],"vehiculo_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"chofer_id": string,"creado_at"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_asignacion"],"fin"?: string | null,"id"?: string,"inicio": string,"km_fin"?: number | null,"km_inicio"?: number | null,"motivo_anulacion"?: string | null,"observaciones"?: string | null,"referencia_servicio"?: string | null,"servicio_id"?: string | null,"tipo": Database["public"]['Enums']["tipo_asignacion"],"vehiculo_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"chofer_id"?: string,"creado_at"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_asignacion"],"fin"?: string | null,"id"?: string,"inicio"?: string,"km_fin"?: number | null,"km_inicio"?: number | null,"motivo_anulacion"?: string | null,"observaciones"?: string | null,"referencia_servicio"?: string | null,"servicio_id"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_asignacion"],"vehiculo_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "asignaciones_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asignaciones_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asignaciones_chofer_id_fkey"
      columns: ["chofer_id"]
isOneToOne: false
      referencedRelation: "choferes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asignaciones_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asignaciones_servicio_fk"
      columns: ["servicio_id"]
isOneToOne: false
      referencedRelation: "servicios_funebres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asignaciones_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"auditoria": {
                  Row: {
                    "accion": string,"campos_modificados": (string)[] | null,"datos_antes": Json | null,"datos_despues": Json | null,"hash": string,"hash_prev": string | null,"id": number,"ip": string | null,"ocurrido_en": string,"registro_id": string,"request_id": string | null,"rol": Database["public"]['Enums']["rol_usuario"] | null,"tabla": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"campos_modificados"?: (string)[] | null,"datos_antes"?: Json | null,"datos_despues"?: Json | null,"hash": string,"hash_prev"?: string | null,"id"?: never,"ip"?: string | null,"ocurrido_en"?: string,"registro_id": string,"request_id"?: string | null,"rol"?: Database["public"]['Enums']["rol_usuario"] | null,"tabla": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "accion"?: string,"campos_modificados"?: (string)[] | null,"datos_antes"?: Json | null,"datos_despues"?: Json | null,"hash"?: string,"hash_prev"?: string | null,"id"?: never,"ip"?: string | null,"ocurrido_en"?: string,"registro_id"?: string,"request_id"?: string | null,"rol"?: Database["public"]['Enums']["rol_usuario"] | null,"tabla"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"cargas_combustible": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"archivo_id": string | null,"chofer_id": string | null,"combustible": Database["public"]['Enums']["tipo_combustible"],"creado_at": string,"creado_por": string | null,"fecha_hora": string,"id": string,"id_cliente": string | null,"importe_total": number,"km": number,"lectura_odometro_id": string | null,"litros": number,"medio_pago": string | null,"motivo_anulacion": string | null,"motivo_revision": string | null,"nro_comprobante": string | null,"precio_litro": number,"proveedor_id": string | null,"requiere_revision": boolean,"tanque_lleno": boolean,"vehiculo_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string | null,"chofer_id"?: string | null,"combustible": Database["public"]['Enums']["tipo_combustible"],"creado_at"?: string,"creado_por"?: string | null,"fecha_hora": string,"id"?: string,"id_cliente"?: string | null,"importe_total": number,"km": number,"lectura_odometro_id"?: string | null,"litros": number,"medio_pago"?: string | null,"motivo_anulacion"?: string | null,"motivo_revision"?: string | null,"nro_comprobante"?: string | null,"precio_litro": number,"proveedor_id"?: string | null,"requiere_revision"?: boolean,"tanque_lleno"?: boolean,"vehiculo_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string | null,"chofer_id"?: string | null,"combustible"?: Database["public"]['Enums']["tipo_combustible"],"creado_at"?: string,"creado_por"?: string | null,"fecha_hora"?: string,"id"?: string,"id_cliente"?: string | null,"importe_total"?: number,"km"?: number,"lectura_odometro_id"?: string | null,"litros"?: number,"medio_pago"?: string | null,"motivo_anulacion"?: string | null,"motivo_revision"?: string | null,"nro_comprobante"?: string | null,"precio_litro"?: number,"proveedor_id"?: string | null,"requiere_revision"?: boolean,"tanque_lleno"?: boolean,"vehiculo_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "cargas_combustible_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_archivo_id_fkey"
      columns: ["archivo_id"]
isOneToOne: false
      referencedRelation: "archivos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_chofer_id_fkey"
      columns: ["chofer_id"]
isOneToOne: false
      referencedRelation: "choferes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_lectura_odometro_id_fkey"
      columns: ["lectura_odometro_id"]
isOneToOne: true
      referencedRelation: "lecturas_odometro"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cargas_combustible_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"categorias_gasto": {
                  Row: {
                    "activo": boolean,"actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"creado_at": string,"creado_por": string | null,"id": string,"motivo_anulacion": string | null,"nombre": string,"tipo_default": Database["public"]['Enums']["tipo_gasto"],"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"nombre": string,"tipo_default": Database["public"]['Enums']["tipo_gasto"],"version"?: number
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"nombre"?: string,"tipo_default"?: Database["public"]['Enums']["tipo_gasto"],"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "categorias_gasto_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_gasto_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_gasto_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"choferes": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"apellido": string,"creado_at": string,"creado_por": string | null,"estado": Database["public"]['Enums']["estado_chofer"],"fecha_ingreso": string | null,"id": string,"legajo": string | null,"licencia_categoria": string | null,"licencia_numero": string | null,"licencia_vencimiento": string | null,"motivo_anulacion": string | null,"nombre": string,"perfil_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"apellido": string,"creado_at"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_chofer"],"fecha_ingreso"?: string | null,"id"?: string,"legajo"?: string | null,"licencia_categoria"?: string | null,"licencia_numero"?: string | null,"licencia_vencimiento"?: string | null,"motivo_anulacion"?: string | null,"nombre": string,"perfil_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"apellido"?: string,"creado_at"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_chofer"],"fecha_ingreso"?: string | null,"id"?: string,"legajo"?: string | null,"licencia_categoria"?: string | null,"licencia_numero"?: string | null,"licencia_vencimiento"?: string | null,"motivo_anulacion"?: string | null,"nombre"?: string,"perfil_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "choferes_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "choferes_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "choferes_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "choferes_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"choferes_datos_personales": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"chofer_id": string,"creado_at": string,"creado_por": string | null,"cuil": string | null,"dni": string | null,"domicilio": string | null,"fecha_nacimiento": string | null,"id": string,"motivo_anulacion": string | null,"telefono": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"chofer_id": string,"creado_at"?: string,"creado_por"?: string | null,"cuil"?: string | null,"dni"?: string | null,"domicilio"?: string | null,"fecha_nacimiento"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"telefono"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"chofer_id"?: string,"creado_at"?: string,"creado_por"?: string | null,"cuil"?: string | null,"dni"?: string | null,"domicilio"?: string | null,"fecha_nacimiento"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"telefono"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "choferes_datos_personales_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "choferes_datos_personales_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "choferes_datos_personales_chofer_id_fkey"
      columns: ["chofer_id"]
isOneToOne: true
      referencedRelation: "choferes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "choferes_datos_personales_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"configuracion": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"clave": string,"creado_at": string,"creado_por": string | null,"descripcion": string | null,"id": string,"motivo_anulacion": string | null,"valor": NonNullable<Json>,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"clave": string,"creado_at"?: string,"creado_por"?: string | null,"descripcion"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"valor": NonNullable<Json>,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"clave"?: string,"creado_at"?: string,"creado_por"?: string | null,"descripcion"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"valor"?: NonNullable<Json>,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "configuracion_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "configuracion_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "configuracion_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"distribucion_costo_items": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"creado_at": string,"creado_por": string | null,"distribucion_id": string,"id": string,"importe": number,"motivo_anulacion": string | null,"porcentaje": number,"servicio_id": string | null,"vehiculo_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"distribucion_id": string,"id"?: string,"importe": number,"motivo_anulacion"?: string | null,"porcentaje": number,"servicio_id"?: string | null,"vehiculo_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"distribucion_id"?: string,"id"?: string,"importe"?: number,"motivo_anulacion"?: string | null,"porcentaje"?: number,"servicio_id"?: string | null,"vehiculo_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "distribucion_costo_items_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribucion_costo_items_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribucion_costo_items_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribucion_costo_items_distribucion_id_fkey"
      columns: ["distribucion_id"]
isOneToOne: false
      referencedRelation: "distribuciones_costo"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribucion_costo_items_servicio_id_fkey"
      columns: ["servicio_id"]
isOneToOne: false
      referencedRelation: "servicios_funebres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribucion_costo_items_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"distribuciones_costo": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"confirmada_at": string | null,"confirmada_por": string | null,"creado_at": string,"creado_por": string | null,"criterio": Database["public"]['Enums']["criterio_distribucion"],"destino": string,"gasto_id": string,"id": string,"motivo_anulacion": string | null,"periodo_desde": string,"periodo_hasta": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"confirmada_at"?: string | null,"confirmada_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"criterio": Database["public"]['Enums']["criterio_distribucion"],"destino"?: string,"gasto_id": string,"id"?: string,"motivo_anulacion"?: string | null,"periodo_desde": string,"periodo_hasta": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"confirmada_at"?: string | null,"confirmada_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"criterio"?: Database["public"]['Enums']["criterio_distribucion"],"destino"?: string,"gasto_id"?: string,"id"?: string,"motivo_anulacion"?: string | null,"periodo_desde"?: string,"periodo_hasta"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "distribuciones_costo_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribuciones_costo_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribuciones_costo_confirmada_por_fkey"
      columns: ["confirmada_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribuciones_costo_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "distribuciones_costo_gasto_id_fkey"
      columns: ["gasto_id"]
isOneToOne: false
      referencedRelation: "gastos"
      referencedColumns: ["id"]
    }
                  ]
                },"documentos": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"archivo_id": string | null,"chofer_id": string | null,"clasificacion": Database["public"]['Enums']["clasificacion_dato"],"creado_at": string,"creado_por": string | null,"emision": string | null,"id": string,"motivo_anulacion": string | null,"numero": string | null,"reemplaza_a": string | null,"tipo": Database["public"]['Enums']["tipo_documento"],"vehiculo_id": string | null,"vencimiento": string | null,"version": number,"vigente": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string | null,"chofer_id"?: string | null,"clasificacion"?: Database["public"]['Enums']["clasificacion_dato"],"creado_at"?: string,"creado_por"?: string | null,"emision"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"numero"?: string | null,"reemplaza_a"?: string | null,"tipo": Database["public"]['Enums']["tipo_documento"],"vehiculo_id"?: string | null,"vencimiento"?: string | null,"version"?: number,"vigente"?: boolean
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string | null,"chofer_id"?: string | null,"clasificacion"?: Database["public"]['Enums']["clasificacion_dato"],"creado_at"?: string,"creado_por"?: string | null,"emision"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"numero"?: string | null,"reemplaza_a"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_documento"],"vehiculo_id"?: string | null,"vencimiento"?: string | null,"version"?: number,"vigente"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "documentos_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_archivo_id_fkey"
      columns: ["archivo_id"]
isOneToOne: false
      referencedRelation: "archivos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_chofer_id_fkey"
      columns: ["chofer_id"]
isOneToOne: false
      referencedRelation: "choferes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_reemplaza_a_fkey"
      columns: ["reemplaza_a"]
isOneToOne: false
      referencedRelation: "documentos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"gastos": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"aprobado_at": string | null,"aprobado_por": string | null,"archivo_id": string | null,"categoria_id": string,"creado_at": string,"creado_por": string | null,"descripcion": string,"estado_aprobacion": Database["public"]['Enums']["estado_aprobacion"],"fecha": string,"id": string,"importe": number,"motivo_anulacion": string | null,"nro_comprobante": string | null,"proveedor_id": string | null,"servicio_id": string | null,"tipo_gasto": Database["public"]['Enums']["tipo_gasto"],"vehiculo_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"aprobado_at"?: string | null,"aprobado_por"?: string | null,"archivo_id"?: string | null,"categoria_id": string,"creado_at"?: string,"creado_por"?: string | null,"descripcion": string,"estado_aprobacion"?: Database["public"]['Enums']["estado_aprobacion"],"fecha": string,"id"?: string,"importe": number,"motivo_anulacion"?: string | null,"nro_comprobante"?: string | null,"proveedor_id"?: string | null,"servicio_id"?: string | null,"tipo_gasto": Database["public"]['Enums']["tipo_gasto"],"vehiculo_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"aprobado_at"?: string | null,"aprobado_por"?: string | null,"archivo_id"?: string | null,"categoria_id"?: string,"creado_at"?: string,"creado_por"?: string | null,"descripcion"?: string,"estado_aprobacion"?: Database["public"]['Enums']["estado_aprobacion"],"fecha"?: string,"id"?: string,"importe"?: number,"motivo_anulacion"?: string | null,"nro_comprobante"?: string | null,"proveedor_id"?: string | null,"servicio_id"?: string | null,"tipo_gasto"?: Database["public"]['Enums']["tipo_gasto"],"vehiculo_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "gastos_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_aprobado_por_fkey"
      columns: ["aprobado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_archivo_id_fkey"
      columns: ["archivo_id"]
isOneToOne: false
      referencedRelation: "archivos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias_gasto"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_servicio_fk"
      columns: ["servicio_id"]
isOneToOne: false
      referencedRelation: "servicios_funebres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gastos_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"intentos_login": {
                  Row: {
                    "actualizado_at": string,"bloqueado_hasta": string | null,"clave": string,"fallos": number,"primer_fallo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"bloqueado_hasta"?: string | null,"clave": string,"fallos"?: number,"primer_fallo"?: string | null
                  }
                  Update: {
                    "actualizado_at"?: string,"bloqueado_hasta"?: string | null,"clave"?: string,"fallos"?: number,"primer_fallo"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"lecturas_odometro": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"creado_at": string,"creado_por": string | null,"fecha_hora": string,"id": string,"km": number,"motivo_anulacion": string | null,"motivo_revision": string | null,"origen": Database["public"]['Enums']["origen_lectura"],"origen_id": string | null,"requiere_revision": boolean,"vehiculo_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"fecha_hora": string,"id"?: string,"km": number,"motivo_anulacion"?: string | null,"motivo_revision"?: string | null,"origen": Database["public"]['Enums']["origen_lectura"],"origen_id"?: string | null,"requiere_revision"?: boolean,"vehiculo_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"fecha_hora"?: string,"id"?: string,"km"?: number,"motivo_anulacion"?: string | null,"motivo_revision"?: string | null,"origen"?: Database["public"]['Enums']["origen_lectura"],"origen_id"?: string | null,"requiere_revision"?: boolean,"vehiculo_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lecturas_odometro_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lecturas_odometro_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lecturas_odometro_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lecturas_odometro_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"notificacion_envios": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"canal": Database["public"]['Enums']["canal_notificacion"],"creado_at": string,"creado_por": string | null,"destino": string,"error": string | null,"estado": Database["public"]['Enums']["estado_envio"],"id": string,"id_externo": string | null,"intentos": number,"motivo_anulacion": string | null,"notificacion_id": string,"plantilla": string | null,"proximo_intento": string,"variables": Json | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"canal": Database["public"]['Enums']["canal_notificacion"],"creado_at"?: string,"creado_por"?: string | null,"destino": string,"error"?: string | null,"estado"?: Database["public"]['Enums']["estado_envio"],"id"?: string,"id_externo"?: string | null,"intentos"?: number,"motivo_anulacion"?: string | null,"notificacion_id": string,"plantilla"?: string | null,"proximo_intento"?: string,"variables"?: Json | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"canal"?: Database["public"]['Enums']["canal_notificacion"],"creado_at"?: string,"creado_por"?: string | null,"destino"?: string,"error"?: string | null,"estado"?: Database["public"]['Enums']["estado_envio"],"id"?: string,"id_externo"?: string | null,"intentos"?: number,"motivo_anulacion"?: string | null,"notificacion_id"?: string,"plantilla"?: string | null,"proximo_intento"?: string,"variables"?: Json | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "notificacion_envios_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificacion_envios_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificacion_envios_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificacion_envios_notificacion_id_fkey"
      columns: ["notificacion_id"]
isOneToOne: false
      referencedRelation: "notificaciones"
      referencedColumns: ["id"]
    }
                  ]
                },"notificaciones": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"creado_at": string,"creado_por": string | null,"cuerpo": string | null,"dedupe_key": string | null,"id": string,"leida_at": string | null,"link": string | null,"motivo_anulacion": string | null,"recordatorio_id": string | null,"tipo": string,"titulo": string,"urgente": boolean,"usuario_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"cuerpo"?: string | null,"dedupe_key"?: string | null,"id"?: string,"leida_at"?: string | null,"link"?: string | null,"motivo_anulacion"?: string | null,"recordatorio_id"?: string | null,"tipo": string,"titulo": string,"urgente"?: boolean,"usuario_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"cuerpo"?: string | null,"dedupe_key"?: string | null,"id"?: string,"leida_at"?: string | null,"link"?: string | null,"motivo_anulacion"?: string | null,"recordatorio_id"?: string | null,"tipo"?: string,"titulo"?: string,"urgente"?: boolean,"usuario_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "notificaciones_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_recordatorio_id_fkey"
      columns: ["recordatorio_id"]
isOneToOne: false
      referencedRelation: "recordatorios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notificaciones_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"novedad_archivos": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"archivo_id": string,"creado_at": string,"creado_por": string | null,"id": string,"motivo_anulacion": string | null,"novedad_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id": string,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"novedad_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"novedad_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "novedad_archivos_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_archivos_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_archivos_archivo_id_fkey"
      columns: ["archivo_id"]
isOneToOne: false
      referencedRelation: "archivos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_archivos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_archivos_novedad_id_fkey"
      columns: ["novedad_id"]
isOneToOne: false
      referencedRelation: "novedades"
      referencedColumns: ["id"]
    }
                  ]
                },"novedad_historial": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"comentario": string | null,"creado_at": string,"creado_por": string | null,"estado_anterior": Database["public"]['Enums']["estado_novedad"] | null,"estado_nuevo": Database["public"]['Enums']["estado_novedad"],"id": string,"motivo_anulacion": string | null,"novedad_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"comentario"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"estado_anterior"?: Database["public"]['Enums']["estado_novedad"] | null,"estado_nuevo": Database["public"]['Enums']["estado_novedad"],"id"?: string,"motivo_anulacion"?: string | null,"novedad_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"comentario"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"estado_anterior"?: Database["public"]['Enums']["estado_novedad"] | null,"estado_nuevo"?: Database["public"]['Enums']["estado_novedad"],"id"?: string,"motivo_anulacion"?: string | null,"novedad_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "novedad_historial_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_historial_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_historial_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedad_historial_novedad_id_fkey"
      columns: ["novedad_id"]
isOneToOne: false
      referencedRelation: "novedades"
      referencedColumns: ["id"]
    }
                  ]
                },"novedades": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"chofer_id": string | null,"creado_at": string,"creado_por": string | null,"descripcion": string,"estado": Database["public"]['Enums']["estado_novedad"],"fecha_hora": string,"id": string,"km": number | null,"monto": number | null,"motivo_anulacion": string | null,"resolucion": string | null,"severidad": Database["public"]['Enums']["severidad"],"tipo": Database["public"]['Enums']["tipo_novedad"],"vehiculo_id": string,"vencimiento_pago": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"chofer_id"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"descripcion": string,"estado"?: Database["public"]['Enums']["estado_novedad"],"fecha_hora"?: string,"id"?: string,"km"?: number | null,"monto"?: number | null,"motivo_anulacion"?: string | null,"resolucion"?: string | null,"severidad"?: Database["public"]['Enums']["severidad"],"tipo": Database["public"]['Enums']["tipo_novedad"],"vehiculo_id": string,"vencimiento_pago"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"chofer_id"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"descripcion"?: string,"estado"?: Database["public"]['Enums']["estado_novedad"],"fecha_hora"?: string,"id"?: string,"km"?: number | null,"monto"?: number | null,"motivo_anulacion"?: string | null,"resolucion"?: string | null,"severidad"?: Database["public"]['Enums']["severidad"],"tipo"?: Database["public"]['Enums']["tipo_novedad"],"vehiculo_id"?: string,"vencimiento_pago"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "novedades_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedades_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedades_chofer_id_fkey"
      columns: ["chofer_id"]
isOneToOne: false
      referencedRelation: "choferes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedades_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "novedades_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"orden_items": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"cantidad": number,"concepto": string,"creado_at": string,"creado_por": string | null,"id": string,"motivo_anulacion": string | null,"orden_id": string,"precio_unitario": number,"subtotal": number | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"cantidad": number,"concepto": string,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"orden_id": string,"precio_unitario": number,"subtotal"?: never,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"cantidad"?: number,"concepto"?: string,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"orden_id"?: string,"precio_unitario"?: number,"subtotal"?: never,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "orden_items_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orden_items_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orden_items_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orden_items_orden_id_fkey"
      columns: ["orden_id"]
isOneToOne: false
      referencedRelation: "ordenes_mantenimiento"
      referencedColumns: ["id"]
    }
                  ]
                },"ordenes_mantenimiento": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"archivo_id": string | null,"costo_mano_obra": number,"costo_repuestos": number,"creado_at": string,"creado_por": string | null,"descripcion": string,"estado": Database["public"]['Enums']["estado_orden"],"fecha_egreso": string | null,"fecha_ingreso": string,"id": string,"km": number | null,"motivo_anulacion": string | null,"plan_id": string | null,"proveedor_id": string | null,"tipo": Database["public"]['Enums']["tipo_mantenimiento"],"total": number | null,"vehiculo_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string | null,"costo_mano_obra"?: number,"costo_repuestos"?: number,"creado_at"?: string,"creado_por"?: string | null,"descripcion": string,"estado"?: Database["public"]['Enums']["estado_orden"],"fecha_egreso"?: string | null,"fecha_ingreso": string,"id"?: string,"km"?: number | null,"motivo_anulacion"?: string | null,"plan_id"?: string | null,"proveedor_id"?: string | null,"tipo": Database["public"]['Enums']["tipo_mantenimiento"],"total"?: never,"vehiculo_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"archivo_id"?: string | null,"costo_mano_obra"?: number,"costo_repuestos"?: number,"creado_at"?: string,"creado_por"?: string | null,"descripcion"?: string,"estado"?: Database["public"]['Enums']["estado_orden"],"fecha_egreso"?: string | null,"fecha_ingreso"?: string,"id"?: string,"km"?: number | null,"motivo_anulacion"?: string | null,"plan_id"?: string | null,"proveedor_id"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_mantenimiento"],"total"?: never,"vehiculo_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ordenes_mantenimiento_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ordenes_mantenimiento_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ordenes_mantenimiento_archivo_id_fkey"
      columns: ["archivo_id"]
isOneToOne: false
      referencedRelation: "archivos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ordenes_mantenimiento_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ordenes_mantenimiento_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "planes_mantenimiento"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ordenes_mantenimiento_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ordenes_mantenimiento_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "activo": boolean,"actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"apellido": string | null,"creado_at": string,"creado_por": string | null,"email": string,"id": string,"mfa_habilitado": boolean,"motivo_anulacion": string | null,"nombre": string | null,"rol": Database["public"]['Enums']["rol_usuario"],"telefono_whatsapp": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"apellido"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"email": string,"id": string,"mfa_habilitado"?: boolean,"motivo_anulacion"?: string | null,"nombre"?: string | null,"rol"?: Database["public"]['Enums']["rol_usuario"],"telefono_whatsapp"?: string | null,"version"?: number
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"apellido"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"email"?: string,"id"?: string,"mfa_habilitado"?: boolean,"motivo_anulacion"?: string | null,"nombre"?: string | null,"rol"?: Database["public"]['Enums']["rol_usuario"],"telefono_whatsapp"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "perfiles_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perfiles_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "perfiles_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"periodos_contables": {
                  Row: {
                    "actualizado_at": string,"cerrado_at": string | null,"cerrado_por": string | null,"estado": string,"motivo": string | null,"periodo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"cerrado_at"?: string | null,"cerrado_por"?: string | null,"estado"?: string,"motivo"?: string | null,"periodo": string
                  }
                  Update: {
                    "actualizado_at"?: string,"cerrado_at"?: string | null,"cerrado_por"?: string | null,"estado"?: string,"motivo"?: string | null,"periodo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "periodos_contables_cerrado_por_fkey"
      columns: ["cerrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"planes_mantenimiento": {
                  Row: {
                    "activo": boolean,"actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"creado_at": string,"creado_por": string | null,"id": string,"intervalo_dias": number | null,"intervalo_km": number | null,"motivo_anulacion": string | null,"tarea": string,"tipo_vehiculo": Database["public"]['Enums']["tipo_vehiculo"] | null,"vehiculo_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"intervalo_dias"?: number | null,"intervalo_km"?: number | null,"motivo_anulacion"?: string | null,"tarea": string,"tipo_vehiculo"?: Database["public"]['Enums']["tipo_vehiculo"] | null,"vehiculo_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"intervalo_dias"?: number | null,"intervalo_km"?: number | null,"motivo_anulacion"?: string | null,"tarea"?: string,"tipo_vehiculo"?: Database["public"]['Enums']["tipo_vehiculo"] | null,"vehiculo_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "planes_mantenimiento_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planes_mantenimiento_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planes_mantenimiento_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "planes_mantenimiento_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"preferencias_notificacion": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"canal": Database["public"]['Enums']["canal_notificacion"],"consentimiento_at": string | null,"creado_at": string,"creado_por": string | null,"habilitado": boolean,"id": string,"motivo_anulacion": string | null,"tipo": string,"usuario_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"canal": Database["public"]['Enums']["canal_notificacion"],"consentimiento_at"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"habilitado"?: boolean,"id"?: string,"motivo_anulacion"?: string | null,"tipo"?: string,"usuario_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"canal"?: Database["public"]['Enums']["canal_notificacion"],"consentimiento_at"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"habilitado"?: boolean,"id"?: string,"motivo_anulacion"?: string | null,"tipo"?: string,"usuario_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "preferencias_notificacion_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "preferencias_notificacion_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "preferencias_notificacion_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "preferencias_notificacion_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"proveedores": {
                  Row: {
                    "activo": boolean,"actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"contacto": string | null,"creado_at": string,"creado_por": string | null,"cuit": string | null,"email": string | null,"id": string,"motivo_anulacion": string | null,"razon_social": string,"telefono": string | null,"tipo": Database["public"]['Enums']["tipo_proveedor"],"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"contacto"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"cuit"?: string | null,"email"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"razon_social": string,"telefono"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_proveedor"],"version"?: number
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"contacto"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"cuit"?: string | null,"email"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"razon_social"?: string,"telefono"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_proveedor"],"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "proveedores_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proveedores_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proveedores_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recordatorio_reglas": {
                  Row: {
                    "activa": boolean,"actualizado_at": string,"actualizado_por": string | null,"anticipacion_km": number | null,"anticipaciones_dias": (number)[],"anulado_at": string | null,"anulado_por": string | null,"base": Database["public"]['Enums']["base_recordatorio"],"canales": (Database["public"]['Enums']["canal_notificacion"])[],"creado_at": string,"creado_por": string | null,"id": string,"motivo_anulacion": string | null,"nombre": string,"roles_destino": (Database["public"]['Enums']["rol_usuario"])[],"tipo_objeto": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activa"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anticipacion_km"?: number | null,"anticipaciones_dias"?: (number)[],"anulado_at"?: string | null,"anulado_por"?: string | null,"base": Database["public"]['Enums']["base_recordatorio"],"canales"?: (Database["public"]['Enums']["canal_notificacion"])[],"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"nombre": string,"roles_destino": (Database["public"]['Enums']["rol_usuario"])[],"tipo_objeto": string,"version"?: number
                  }
                  Update: {
                    "activa"?: boolean,"actualizado_at"?: string,"actualizado_por"?: string | null,"anticipacion_km"?: number | null,"anticipaciones_dias"?: (number)[],"anulado_at"?: string | null,"anulado_por"?: string | null,"base"?: Database["public"]['Enums']["base_recordatorio"],"canales"?: (Database["public"]['Enums']["canal_notificacion"])[],"creado_at"?: string,"creado_por"?: string | null,"id"?: string,"motivo_anulacion"?: string | null,"nombre"?: string,"roles_destino"?: (Database["public"]['Enums']["rol_usuario"])[],"tipo_objeto"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "recordatorio_reglas_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorio_reglas_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorio_reglas_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recordatorios": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"atendido_at": string | null,"ciclo": number,"creado_at": string,"creado_por": string | null,"dedupe_key": string,"emitido_at": string | null,"entidad_id": string,"entidad_tipo": string,"estado": Database["public"]['Enums']["estado_recordatorio"],"fecha_objetivo": string | null,"hito": string,"id": string,"km_objetivo": number | null,"motivo_anulacion": string | null,"regla_id": string,"vehiculo_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"atendido_at"?: string | null,"ciclo"?: number,"creado_at"?: string,"creado_por"?: string | null,"dedupe_key": string,"emitido_at"?: string | null,"entidad_id": string,"entidad_tipo": string,"estado"?: Database["public"]['Enums']["estado_recordatorio"],"fecha_objetivo"?: string | null,"hito": string,"id"?: string,"km_objetivo"?: number | null,"motivo_anulacion"?: string | null,"regla_id": string,"vehiculo_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"atendido_at"?: string | null,"ciclo"?: number,"creado_at"?: string,"creado_por"?: string | null,"dedupe_key"?: string,"emitido_at"?: string | null,"entidad_id"?: string,"entidad_tipo"?: string,"estado"?: Database["public"]['Enums']["estado_recordatorio"],"fecha_objetivo"?: string | null,"hito"?: string,"id"?: string,"km_objetivo"?: number | null,"motivo_anulacion"?: string | null,"regla_id"?: string,"vehiculo_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "recordatorios_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorios_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorios_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorios_regla_id_fkey"
      columns: ["regla_id"]
isOneToOne: false
      referencedRelation: "recordatorio_reglas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recordatorios_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                },"servicios_funebres": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"creado_at": string,"creado_por": string | null,"destino": string | null,"estado": Database["public"]['Enums']["estado_servicio"],"fin": string | null,"id": string,"inicio": string,"motivo_anulacion": string | null,"numero": string,"observaciones": string | null,"origen": string | null,"tipo": Database["public"]['Enums']["tipo_servicio"],"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"destino"?: string | null,"estado"?: Database["public"]['Enums']["estado_servicio"],"fin"?: string | null,"id"?: string,"inicio": string,"motivo_anulacion"?: string | null,"numero": string,"observaciones"?: string | null,"origen"?: string | null,"tipo": Database["public"]['Enums']["tipo_servicio"],"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"creado_at"?: string,"creado_por"?: string | null,"destino"?: string | null,"estado"?: Database["public"]['Enums']["estado_servicio"],"fin"?: string | null,"id"?: string,"inicio"?: string,"motivo_anulacion"?: string | null,"numero"?: string,"observaciones"?: string | null,"origen"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_servicio"],"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "servicios_funebres_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "servicios_funebres_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "servicios_funebres_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"suscripciones_push": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anulado_at": string | null,"anulado_por": string | null,"auth": string,"creado_at": string,"creado_por": string | null,"dispositivo": string | null,"endpoint": string,"id": string,"motivo_anulacion": string | null,"p256dh": string,"ultimo_envio_at": string | null,"usuario_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"auth": string,"creado_at"?: string,"creado_por"?: string | null,"dispositivo"?: string | null,"endpoint": string,"id"?: string,"motivo_anulacion"?: string | null,"p256dh": string,"ultimo_envio_at"?: string | null,"usuario_id": string,"version"?: number
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"auth"?: string,"creado_at"?: string,"creado_por"?: string | null,"dispositivo"?: string | null,"endpoint"?: string,"id"?: string,"motivo_anulacion"?: string | null,"p256dh"?: string,"ultimo_envio_at"?: string | null,"usuario_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "suscripciones_push_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suscripciones_push_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suscripciones_push_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suscripciones_push_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"vehiculos": {
                  Row: {
                    "actualizado_at": string,"actualizado_por": string | null,"anio": number | null,"anulado_at": string | null,"anulado_por": string | null,"capacidad_gnc_m3": number | null,"capacidad_tanque_l": number | null,"combustible": Database["public"]['Enums']["tipo_combustible"],"combustibles": (Database["public"]['Enums']["tipo_combustible"])[],"creado_at": string,"creado_por": string | null,"estado": Database["public"]['Enums']["estado_vehiculo"],"fecha_alta": string,"fecha_baja": string | null,"id": string,"km_actual": number,"marca": string,"modelo": string,"motivo_anulacion": string | null,"nro_motor": string | null,"patente": string,"tipo": Database["public"]['Enums']["tipo_vehiculo"],"version": number,"vin": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anio"?: number | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"capacidad_gnc_m3"?: number | null,"capacidad_tanque_l"?: number | null,"combustible": Database["public"]['Enums']["tipo_combustible"],"combustibles": (Database["public"]['Enums']["tipo_combustible"])[],"creado_at"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_vehiculo"],"fecha_alta"?: string,"fecha_baja"?: string | null,"id"?: string,"km_actual"?: number,"marca": string,"modelo": string,"motivo_anulacion"?: string | null,"nro_motor"?: string | null,"patente": string,"tipo": Database["public"]['Enums']["tipo_vehiculo"],"version"?: number,"vin"?: string | null
                  }
                  Update: {
                    "actualizado_at"?: string,"actualizado_por"?: string | null,"anio"?: number | null,"anulado_at"?: string | null,"anulado_por"?: string | null,"capacidad_gnc_m3"?: number | null,"capacidad_tanque_l"?: number | null,"combustible"?: Database["public"]['Enums']["tipo_combustible"],"combustibles"?: (Database["public"]['Enums']["tipo_combustible"])[],"creado_at"?: string,"creado_por"?: string | null,"estado"?: Database["public"]['Enums']["estado_vehiculo"],"fecha_alta"?: string,"fecha_baja"?: string | null,"id"?: string,"km_actual"?: number,"marca"?: string,"modelo"?: string,"motivo_anulacion"?: string | null,"nro_motor"?: string | null,"patente"?: string,"tipo"?: Database["public"]['Enums']["tipo_vehiculo"],"version"?: number,"vin"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehiculos_actualizado_por_fkey"
      columns: ["actualizado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehiculos_anulado_por_fkey"
      columns: ["anulado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehiculos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_eventos": {
                  Row: {
                    "aplicado": boolean,"error": string | null,"estado": string,"evento_id": string,"id": string,"id_externo": string,"proveedor": string,"recibido_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aplicado"?: boolean,"error"?: string | null,"estado": string,"evento_id": string,"id"?: string,"id_externo": string,"proveedor": string,"recibido_at"?: string
                  }
                  Update: {
                    "aplicado"?: boolean,"error"?: string | null,"estado"?: string,"evento_id"?: string,"id"?: string,"id_externo"?: string,"proveedor"?: string,"recibido_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "v_costos": {
                  Row: {
                    "categoria": string | null,"importe": number | null,"origen_id": string | null,"periodo": string | null,"tipo": string | null,"vehiculo_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_costos_detalle": {
                  Row: {
                    "categoria": string | null,"descripcion": string | null,"enlace_id": string | null,"fecha": string | null,"importe": number | null,"origen_id": string | null,"periodo": string | null,"tipo": string | null,"vehiculo_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_costos_servicio_detalle": {
                  Row: {
                    "categoria": string | null,"descripcion": string | null,"enlace_id": string | null,"fecha": string | null,"importe": number | null,"origen_id": string | null,"servicio_id": string | null,"tipo": string | null,"vehiculo_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_rendimiento_combustible": {
                  Row: {
                    "carga_id": string,"combustible": Database["public"]['Enums']["tipo_combustible"],"combustible_por_km": number | null,"fecha_hora": string,"importe": number | null,"km_desde": number,"km_hasta": number,"km_por_litro": number | null,"km_recorridos": number | null,"litros": number | null,"vehiculo_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "cargas_combustible_vehiculo_id_fkey"
      columns: ["vehiculo_id"]
isOneToOne: false
      referencedRelation: "vehiculos"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "aplicar_eventos_envio":
{ Args: { "p_id_externo": string }; Returns: undefined
                           },
"avisar":
{ Args: { "p_clave": string,"p_cuerpo": string,"p_destinos": (string)[],"p_link": string,"p_tipo": string,"p_titulo": string,"p_urgente"?: boolean }; Returns: number
                           },
"baja_whatsapp":
{ Args: { "p_digitos": string }; Returns: number
                           },
"cancelar_asignacion":
{ Args: { "p_id": string,"p_request_id": string }; Returns: undefined
                           },
"cerrar_asignacion":
{ Args: { "p_id": string,"p_km_fin": number,"p_request_id": string }; Returns: undefined
                           },
"chofer_opera_vehiculo":
{ Args: { "p_vehiculo": string }; Returns: boolean
                           },
"chofer_tuvo_vehiculo":
{ Args: { "p_vehiculo": string }; Returns: boolean
                           },
"chofer_ve_servicio":
{ Args: { "p_servicio": string }; Returns: boolean
                           },
"chofer_ve_vehiculo":
{ Args: { "p_vehiculo": string }; Returns: boolean
                           },
"ciclo_plan":
{ Args: { "p_plan": string,"p_vehiculo": string }; Returns: number
                           },
"cumplimiento_preventivo":
{ Args: { "p_desde": string,"p_hasta": string }; Returns: {
              "a_tiempo": number,"cumplimiento_pct": number,"vencidos": number
            }[]
                           },
"destinatarios":
{ Args: { "p_excepto"?: string,"p_roles": (Database["public"]['Enums']["rol_usuario"])[] }; Returns: (string)[]
                           },
"distribuir_gasto":
{ Args: { "p_confirmar"?: boolean,"p_criterio": Database["public"]['Enums']["criterio_distribucion"],"p_desde": string,"p_gasto": string,"p_hasta": string,"p_manual"?: Json,"p_request_id": string }; Returns: string
                           },
"distribuir_gasto_servicios":
{ Args: { "p_confirmar"?: boolean,"p_criterio": Database["public"]['Enums']["criterio_distribucion"],"p_desde": string,"p_gasto": string,"p_hasta": string,"p_request_id": string }; Returns: string
                           },
"emitir_notificaciones":
{ Args: { "p_vehiculo"?: string }; Returns: number
                           },
"es_rol":
{ Args: { "p_roles": (string)[] }; Returns: boolean
                           },
"fecha_hora_ar":
{ Args: { "p": string }; Returns: string
                           },
"fin_de_dia":
{ Args: { "p_fecha": string }; Returns: string
                           },
"generar_alertas":
{ Args: { "p_ahora"?: string }; Returns: number
                           },
"generar_recordatorios":
{ Args: { "p_hoy"?: string,"p_vehiculo"?: string }; Returns: number
                           },
"guardar_whatsapp":
{ Args: { "p_acepta": boolean,"p_telefono": string }; Returns: undefined
                           },
"hito_fecha":
{ Args: { "p_dias": (number)[],"p_hoy": string,"p_venc": string }; Returns: string
                           },
"hoy_ar":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"huerfanos_storage":
{ Args: Record<PropertyKey, never>; Returns: {
              "bucket": string,"creado_at": string,"ruta": string
            }[]
                           },
"informe_flota":
{ Args: { "p_desde": string,"p_hasta": string }; Returns: {
              "costo_combustible": number,"costo_gasto_directo": number,"costo_gasto_general": number,"costo_mantenimiento": number,"costo_por_km": number,"costo_total": number,"dias_en_taller": number,"dias_inmovilizacion_prom": number,"dias_vigente": number,"disponibilidad_pct": number,"km_medidos": number,"km_por_litro": number,"km_recorridos": number,"litros_medidos": number,"ordenes_cerradas": number,"patente": string,"vehiculo_id": string
            }[]
                           },
"informe_servicios":
{ Args: { "p_desde": string,"p_hasta": string }; Returns: {
              "costo_combustible": number,"costo_gasto_directo": number,"costo_gasto_general": number,"costo_por_km": number,"costo_total": number,"estado": string,"fin": string,"horas": number,"inicio": string,"km_recorridos": number,"numero": string,"servicio_id": string,"tipo": string,"vehiculos_usados": number
            }[]
                           },
"iniciar_asignacion":
{ Args: { "p_id": string,"p_km": number,"p_request_id": string }; Returns: undefined
                           },
"km_recorridos":
{ Args: { "p_fin": string,"p_ini": string,"p_vehiculo": string }; Returns: number
                           },
"login_estado":
{ Args: { "p_clave": string }; Returns: string
                           },
"login_fallo":
{ Args: { "p_bloqueo_min"?: number,"p_clave": string,"p_max"?: number,"p_ventana_min"?: number }; Returns: string
                           },
"login_ok":
{ Args: { "p_clave": string }; Returns: undefined
                           },
"marcar_carga_revisada":
{ Args: { "p_carga": string }; Returns: undefined
                           },
"marcar_envio":
{ Args: { "p_error": string,"p_id": string,"p_id_externo": string,"p_ok": boolean }; Returns: undefined
                           },
"mfa_obligatorio":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mi_chofer_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"mi_rol":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["rol_usuario"]
                           },
"miles":
{ Args: { "p": number }; Returns: string
                           },
"novedades_por_chofer":
{ Args: { "p_desde": string,"p_hasta": string }; Returns: {
              "chofer": string,"chofer_id": string,"incidentes": number,"monto_total": number,"multas": number,"siniestros": number
            }[]
                           },
"pesos":
{ Args: { "p": number }; Returns: string
                           },
"probar_push":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"quitar_suscripcion_push":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"reclamar_envios":
{ Args: { "p_canales"?: (Database["public"]['Enums']["canal_notificacion"])[],"p_limite"?: number }; Returns: {
              "canal": Database["public"]['Enums']["canal_notificacion"],"cuerpo": string,"destino": string,"id": string,"intentos": number,"link": string,"notificacion_id": string,"plantilla": string,"titulo": string,"urgente": boolean,"variables": Json
            }[]
                           },
"registrar_carga":
{ Args: { "p_chofer": string,"p_combustible"?: string,"p_comprobante": string,"p_fecha": string,"p_id_cliente"?: string,"p_importe": number,"p_km": number,"p_litros": number,"p_lleno": boolean,"p_medio": string,"p_precio": number,"p_proveedor": string,"p_request_id": string,"p_vehiculo": string }; Returns: string
                           },
"registrar_estado_envio":
{ Args: { "p_error"?: string,"p_estado": string,"p_evento_id": string,"p_id_externo": string }; Returns: boolean
                           },
"registrar_lectura":
{ Args: { "p_fecha": string,"p_km": number,"p_origen": Database["public"]['Enums']["origen_lectura"],"p_origen_id": string,"p_vehiculo": string }; Returns: string
                           },
"registrar_suscripcion_push":
{ Args: { "p_auth": string,"p_dispositivo"?: string,"p_endpoint": string,"p_p256dh": string }; Returns: string
                           },
"resolver_avisos":
{ Args: { "p_prefijo": string }; Returns: undefined
                           },
"resultado_suscripcion_push":
{ Args: { "p_id": string,"p_vigente": boolean }; Returns: undefined
                           },
"resumen_operativo":
{ Args: Record<PropertyKey, never>; Returns: {
              "cargas_a_revisar": number,"docs_por_vencer": number,"docs_vencidos": number,"gastos_pendientes": number,"lecturas_a_revisar": number,"licencias_por_vencer": number,"licencias_vencidas": number,"novedades_abiertas": number,"novedades_criticas": number,"ordenes_abiertas": number,"servicios_hoy": number,"servicios_proximos": number,"vehiculos_activos": number,"vehiculos_en_taller": number,"vehiculos_fuera_servicio": number
            }[]
                           },
"texto_hito":
{ Args: { "p_fecha": string,"p_hito": string,"p_km": number }; Returns: string
                           },
"texto_hito_largo":
{ Args: { "p_fecha": string,"p_hito": string,"p_km": number }; Returns: string
                           },
"verificar_cadena_auditoria":
{ Args: Record<PropertyKey, never>; Returns: {
              "integra": boolean,"primera_inconsistencia": number
            }[]
                           },
"verificar_cadena_auditoria_admin":
{ Args: Record<PropertyKey, never>; Returns: {
              "integra": boolean,"primera_inconsistencia": number
            }[]
                           },
"whatsapp_habilitado":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            "base_recordatorio": "fecha"|"km"|"ambos","canal_notificacion": "in_app"|"email"|"whatsapp"|"push","clasificacion_dato": "normal"|"sensible","criterio_distribucion": "partes_iguales"|"por_km"|"manual","estado_aprobacion": "pendiente"|"aprobado"|"rechazado","estado_asignacion": "programada"|"en_curso"|"cerrada"|"cancelada","estado_chofer": "activo"|"suspendido"|"baja","estado_envio": "en_cola"|"enviado"|"entregado"|"fallido","estado_novedad": "abierta"|"en_proceso"|"resuelta"|"cerrada","estado_orden": "abierta"|"en_taller"|"cerrada"|"cancelada","estado_recordatorio": "pendiente"|"emitido"|"atendido"|"cancelado","estado_servicio": "programado"|"en_curso"|"finalizado"|"cancelado","estado_vehiculo": "activo"|"en_taller"|"fuera_de_servicio"|"baja","origen_lectura": "combustible"|"mantenimiento"|"asignacion"|"novedad"|"manual","rol_usuario": "admin"|"gerente"|"operador"|"chofer"|"consulta","severidad": "baja"|"media"|"alta"|"critica","tipo_asignacion": "servicio"|"permanente"|"traslado"|"administrativo","tipo_combustible": "nafta"|"gasoil"|"gnc","tipo_documento": "seguro"|"rto"|"cedula_verde"|"habilitacion"|"patente"|"licencia_conducir"|"libreta_sanitaria"|"otro","tipo_gasto": "general"|"directo","tipo_mantenimiento": "preventivo"|"correctivo","tipo_novedad": "falla"|"siniestro"|"multa"|"incidente"|"observacion","tipo_proveedor": "taller"|"estacion"|"aseguradora"|"gestoria"|"otro","tipo_servicio": "inhumacion"|"cremacion"|"traslado"|"velatorio"|"otro","tipo_vehiculo": "funebre"|"traslado"|"camioneta"|"administrativo"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "base_recordatorio": ["fecha", "km", "ambos"],"canal_notificacion": ["in_app", "email", "whatsapp", "push"],"clasificacion_dato": ["normal", "sensible"],"criterio_distribucion": ["partes_iguales", "por_km", "manual"],"estado_aprobacion": ["pendiente", "aprobado", "rechazado"],"estado_asignacion": ["programada", "en_curso", "cerrada", "cancelada"],"estado_chofer": ["activo", "suspendido", "baja"],"estado_envio": ["en_cola", "enviado", "entregado", "fallido"],"estado_novedad": ["abierta", "en_proceso", "resuelta", "cerrada"],"estado_orden": ["abierta", "en_taller", "cerrada", "cancelada"],"estado_recordatorio": ["pendiente", "emitido", "atendido", "cancelado"],"estado_servicio": ["programado", "en_curso", "finalizado", "cancelado"],"estado_vehiculo": ["activo", "en_taller", "fuera_de_servicio", "baja"],"origen_lectura": ["combustible", "mantenimiento", "asignacion", "novedad", "manual"],"rol_usuario": ["admin", "gerente", "operador", "chofer", "consulta"],"severidad": ["baja", "media", "alta", "critica"],"tipo_asignacion": ["servicio", "permanente", "traslado", "administrativo"],"tipo_combustible": ["nafta", "gasoil", "gnc"],"tipo_documento": ["seguro", "rto", "cedula_verde", "habilitacion", "patente", "licencia_conducir", "libreta_sanitaria", "otro"],"tipo_gasto": ["general", "directo"],"tipo_mantenimiento": ["preventivo", "correctivo"],"tipo_novedad": ["falla", "siniestro", "multa", "incidente", "observacion"],"tipo_proveedor": ["taller", "estacion", "aseguradora", "gestoria", "otro"],"tipo_servicio": ["inhumacion", "cremacion", "traslado", "velatorio", "otro"],"tipo_vehiculo": ["funebre", "traslado", "camioneta", "administrativo"]
          }
        }
} as const
