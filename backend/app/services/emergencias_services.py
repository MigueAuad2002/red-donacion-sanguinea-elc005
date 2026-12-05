from app.classes.socketmanager import manager
from app.repos import emergencias_repos, notificaciones_repos
from app.services import notificaciones_services

PRIORIDADES_VALIDAS = {"ALTA", "MEDIA", "BAJA"}
MAX_EVIDENCIAS = 3
MAX_LITROS_DONACION = 0.45


#FUNCION ENCARGADA DE VALIDAR, REGISTRAR Y NOTIFICAR UNA NUEVA EMERGENCIA SANGUINEA
async def registrar_nueva_emergencia(data: dict, nro_usuario_receptor: int):
    latitud = data.get("latitud")
    longitud = data.get("longitud")
    nro_hospital = data.get("nro_hospital")

    if latitud is None or longitud is None or not nro_hospital:
        raise ValueError("Latitud, longitud y el ID del hospital son obligatorios.")

    try:
        lat_f = float(latitud)
        lng_f = float(longitud)
        hospital_id = int(nro_hospital)
    except (TypeError, ValueError):
        raise ValueError("Las coordenadas y el ID del hospital deben ser valores válidos.")

    if not (-90.0 <= lat_f <= 90.0) or not (-180.0 <= lng_f <= 180.0):
        raise ValueError("Coordenadas fuera de rango geográfico válido.")

    prioridad = str(data.get("prioridad", "MEDIA")).strip().upper()
    if prioridad not in PRIORIDADES_VALIDAS:
        raise ValueError("Prioridad inválida. Valores permitidos: ALTA, MEDIA o BAJA.")

    diagnostico = str(data.get("diagnostico") or "").strip()
    if len(diagnostico) < 8:
        raise ValueError("El diagnóstico debe tener al menos 8 caracteres.")

    listado_evidencias = data.get("evidencias") or []
    if not isinstance(listado_evidencias, list) or len(listado_evidencias) > MAX_EVIDENCIAS:
        raise ValueError(f"Solo se permiten hasta {MAX_EVIDENCIAS} evidencias por emergencia.")

    nro_emergencia = emergencias_repos.crear_emergencia(
        latitud=lat_f,
        longitud=lng_f,
        prioridad=prioridad,
        diagnostico=diagnostico[:500],
        nro_usuario_receptor=int(nro_usuario_receptor),
        nro_hospital=hospital_id,
    )

    if not nro_emergencia:
        raise ValueError("No se pudo registrar la emergencia.")

    evidencias_guardadas = 0
    for ev in listado_evidencias:
        if not isinstance(ev, dict):
            continue
        tipo = ev.get("tipo_archivo", "image/jpeg")
        base64_str = ev.get("base64")
        if base64_str:
            id_evidencia = emergencias_repos.guardar_evidencia(
                tipo_archivo=tipo,
                url_archivo=base64_str,
                nro_emergencia=nro_emergencia,
            )
            if id_evidencia:
                evidencias_guardadas += 1

    info_alerta = emergencias_repos.obtener_datos_alerta(nro_emergencia)
    if info_alerta:
        payload_notificacion = {
            "nro_emergencia": nro_emergencia,
            "hospital": info_alerta["nombre_hospital"],
            "tipo_sangre": info_alerta["tipo_sangre"],
            "factor_rh": info_alerta["factor_rh"],
            "latitud": lat_f,
            "longitud": lng_f,
            "tiene_evidencias": evidencias_guardadas > 0,
            "nro_usuario_receptor": nro_usuario_receptor,
        }
        await notificaciones_services.procesar_alerta_emergencia(payload_notificacion)

    return {
        "success": True,
        "message": "Emergencia registrada, evidencias procesadas e inicio de emparejamiento completado.",
        "nro_emergencia": nro_emergencia,
        "evidencias_almacenadas": evidencias_guardadas,
    }


#FUNCION ENCARGADA DE VALIDAR Y ASIGNAR UN DONANTE A UNA EMERGENCIA ABIERTA
async def donante_acepta_emergencia(nro_emergencia: int, nro_usuario_donador: int):
    cooldown = emergencias_repos.obtener_estado_cooldown(nro_usuario_donador)
    if cooldown["en_cooldown"]:
        raise ValueError(
            f"Candado Biológico Activo: Tu última donación fue el {cooldown['ultima_donacion']}. "
            f"Por seguridad médica, no podrás donar hasta el {cooldown['fecha_habilitacion']}."
        )

    info_alerta = emergencias_repos.obtener_datos_alerta(nro_emergencia)
    if not info_alerta:
        raise ValueError("La emergencia solicitada no existe.")

    nro_receptor = info_alerta["nro_usuario_receptor"]
    if int(nro_receptor) == int(nro_usuario_donador):
        raise ValueError("Operación no permitida: No puedes aceptar tu propia solicitud de emergencia.")

    exito = emergencias_repos.aceptar_emergencia(nro_emergencia, nro_usuario_donador)
    if not exito:
        raise ValueError(
            "No se pudo aceptar la emergencia. Es posible que ya haya sido tomada por otro donante o cancelada."
        )

    titulo_resp = "¡Donante en camino! 🩸"
    cuerpo_resp = f"Un donante ha aceptado tu solicitud y se dirige al {info_alerta['nombre_hospital']}."

    id_noti = notificaciones_repos.guardar_notificacion(
        titulo=titulo_resp,
        cuerpo=cuerpo_resp,
        tipo_referencia="DONANTE_EN_CAMINO",
        nro_emergencia=nro_emergencia,
        nro_usuario=nro_receptor,
    )

    if id_noti and (nro_receptor in manager.active_connections):
        await manager.send_personal_message(
            {
                "id_notificacion": id_noti,
                "tipo": "DONANTE_EN_CAMINO",
                "titulo": titulo_resp,
                "cuerpo": cuerpo_resp,
            },
            nro_receptor,
        )

    return {
        "success": True,
        "message": "¡Gracias! Has aceptado la emergencia. Dirígete al hospital asignado.",
    }


#FUNCION ENCARGADA DE RETORNAR TODAS LAS EMERGENCIAS GLOBALES DEL SISTEMA
def listar_todas_las_emergencias():
    lista = emergencias_repos.obtener_emergencias_globales()
    return {
        "success": True,
        "total": len(lista),
        "emergencias": lista,
    }


#FUNCION ENCARGADA DE RETORNAR EL HISTORIAL DE EMERGENCIAS DEL USUARIO
def listar_mis_emergencias(nro_usuario: int):
    lista = emergencias_repos.obtener_emergencias_personales(nro_usuario)
    return {
        "success": True,
        "total": len(lista),
        "emergencias": lista,
    }


#FUNCION ENCARGADA DE DETERMINAR LOS RECEPTORES COMPATIBLES SEGUN TIPO DE SANGRE Y RH
def _get_receptores_compatibles_con_donante(tipo_donante: str, rh_donante: str):
    compatibilidad = {
        "O-": [("O", "-"), ("O", "+"), ("A", "-"), ("A", "+"), ("B", "-"), ("B", "+"), ("AB", "-"), ("AB", "+")],
        "O+": [("O", "+"), ("A", "+"), ("B", "+"), ("AB", "+")],
        "A-": [("A", "-"), ("A", "+"), ("AB", "-"), ("AB", "+")],
        "A+": [("A", "+"), ("AB", "+")],
        "B-": [("B", "-"), ("B", "+"), ("AB", "-"), ("AB", "+")],
        "B+": [("B", "+"), ("AB", "+")],
        "AB-": [("AB", "-"), ("AB", "+")],
        "AB+": [("AB", "+")],
    }
    llave = f"{tipo_donante.upper()}{rh_donante}"
    return compatibilidad.get(llave, [])


#FUNCION ENCARGADA DE CONSTRUIR EL FEED DE EMERGENCIAS COMPATIBLES PARA UN DONANTE
def listar_emergencias_feed_compatibles(nro_usuario: int):
    sangre_user = emergencias_repos.obtener_sangre_usuario(nro_usuario)
    if not sangre_user:
        raise ValueError("No se pudo determinar tu tipo de sangre.")

    tuplas_compatibles = _get_receptores_compatibles_con_donante(
        sangre_user["tipo_sangre"],
        sangre_user["factor_rh"],
    )

    lista = emergencias_repos.obtener_emergencias_compatibles(tuplas_compatibles, nro_usuario)

    return {
        "success": True,
        "total": len(lista),
        "mi_sangre": f"{sangre_user['tipo_sangre']}{sangre_user['factor_rh']}",
        "emergencias": lista,
    }


#FUNCION ENCARGADA DE LISTAR LAS EVIDENCIAS ADJUNTAS DE UNA EMERGENCIA
def listar_evidencias_emergencia(nro_emergencia: int, nro_usuario: int):
    try:
        evidencias = emergencias_repos.obtener_evidencias_emergencia(nro_emergencia, nro_usuario)
        return {
            "success": True,
            "total": len(evidencias),
            "evidencias": evidencias,
        }
    except ValueError as e:
        raise e
    except Exception as e:
        raise ValueError(f"Error al listar evidencias: {str(e)}")


#FUNCION ENCARGADA DE CANCELAR UNA EMERGENCIA ACTIVA DEL SOLICITANTE
def cancelar_solicitud_emergencia(nro_emergencia: int, nro_usuario: int):
    exito = emergencias_repos.cancelar_emergencia(nro_emergencia, nro_usuario)
    if not exito:
        raise ValueError(
            "No se pudo cancelar. Verifica que seas el creador de la solicitud y que no esté ya completada."
        )
    return {
        "success": True,
        "message": "La emergencia ha sido cancelada correctamente.",
    }


#FUNCION ENCARGADA DE VALIDAR PERMISOS, COMPLETAR LA DONACION Y ACTUALIZAR INVENTARIO
async def confirmar_donacion_efectiva(nro_emergencia: int, data: dict, payload_usuario: dict):
    try:
        cantidad_lts = float(data.get("cantidad_lts", 0))
    except (TypeError, ValueError):
        raise ValueError("La cantidad de litros extraídos debe ser un número válido.")

    if cantidad_lts <= 0 or cantidad_lts > MAX_LITROS_DONACION:
        raise ValueError(
            f"La cantidad de litros extraídos debe ser mayor a 0 y no superar {MAX_LITROS_DONACION} L."
        )

    info = emergencias_repos.obtener_datos_alerta(nro_emergencia)
    if not info:
        raise ValueError("La emergencia especificada no existe.")

    datos_cierre = emergencias_repos.obtener_datos_cierre_emergencia(nro_emergencia)
    if not datos_cierre or not datos_cierre.get("nro_usuario_donador"):
        raise ValueError("Esta emergencia no tiene un donante asignado en proceso.")

    rol = str(payload_usuario.get("nombre_rol") or "").strip().upper()
    nro_usuario_actual = payload_usuario.get("nro_usuario")
    es_admin_u_operador = rol in {"ADMINISTRADOR", "OPERADOR"}
    es_participante = nro_usuario_actual in {
        datos_cierre.get("nro_usuario_receptor"),
        datos_cierre.get("nro_usuario_donador"),
    }

    if not (es_admin_u_operador or es_participante):
        raise ValueError("No tienes permisos para completar esta donación.")

    exito = emergencias_repos.completar_donacion_transaccional(
        nro_emergencia=nro_emergencia,
        nro_usuario_donador=datos_cierre["nro_usuario_donador"],
        cantidad_lts=round(cantidad_lts, 2),
        nro_hospital=datos_cierre["nro_hospital"],
        id_sangre=datos_cierre["id_sangre"],
    )

    if not exito:
        raise ValueError(
            "No se pudo completar la donación. Es probable que la emergencia no esté en estado 'EN_PROCESO'."
        )

    nro_receptor = info["nro_usuario_receptor"]
    if nro_receptor in manager.active_connections:
        await manager.send_personal_message(
            {
                "tipo": "DONACION_COMPLETADA",
                "titulo": "¡Donación Exitosa! 🩸",
                "cuerpo": f"Se han recibido {cantidad_lts} Lts de sangre en el hospital para tu solicitud.",
            },
            nro_receptor,
        )

    return {
        "success": True,
        "message": "Donación registrada, inventario del hospital actualizado y emergencia cerrada.",
    }


#FUNCION ENCARGADA DE CONSULTAR EL ESTADO DEL COOLDOWN BIOLOGICO DE UN DONANTE
def consultar_cooldown_donacion(nro_usuario: int):
    cooldown = emergencias_repos.obtener_estado_cooldown(nro_usuario)
    return {
        "success": True,
        "cooldown": cooldown,
    }


#FUNCION ENCARGADA DE OBTENER LOS DATOS DE TRACKING Y COORDENADAS DEL HOSPITAL DESTINO
def consultar_tracking_emergencia(nro_emergencia: int, nro_usuario: int):
    tracking = emergencias_repos.obtener_tracking_emergencia(nro_emergencia, nro_usuario)

    if not tracking:
        raise ValueError("No tienes permisos para ver el tracking de esta emergencia o no existe.")

    if tracking.get("hospital_latitud") is None or tracking.get("hospital_longitud") is None:
        raise ValueError("El hospital destino no tiene coordenadas registradas.")

    return {
        "success": True,
        "tracking": tracking,
    }