from app.repos import emergencias_repos
from app.services import notificaciones_services
from app.classes.socketmanager import manager
from app.classes.postgre import PostgreSQL
from app.repos import notificaciones_repos,emergencias_repos
from app.config import Config

async def registrar_nueva_emergencia(data: dict, nro_usuario_receptor: int):
    latitud = data.get('latitud')
    longitud = data.get('longitud')
    nro_hospital = data.get('nro_hospital')

    if latitud is None or longitud is None or not nro_hospital:
        raise ValueError("Latitud, longitud y el ID del hospital son obligatorios.")

    prioridad = data.get('prioridad', 'MEDIA')
    diagnostico = data.get('diagnostico', 'No especificado')
    listado_evidencias = data.get('evidencias', []) 

    nro_emergencia = emergencias_repos.crear_emergencia(
        latitud=latitud, 
        longitud=longitud, 
        prioridad=prioridad, 
        diagnostico=diagnostico, 
        nro_usuario_receptor=nro_usuario_receptor, 
        nro_hospital=nro_hospital
    )

    if not nro_emergencia:
        raise ValueError("No se pudo registrar la emergencia.")

    evidencias_guardadas = 0
    for ev in listado_evidencias:
        tipo = ev.get('tipo_archivo', 'image/jpeg')
        base64_str = ev.get('base64')
        if base64_str:
            id_evidencia = emergencias_repos.guardar_evidencia(
                tipo_archivo=tipo,
                url_archivo=base64_str,
                nro_emergencia=nro_emergencia
            )
            if id_evidencia:
                evidencias_guardadas += 1

    info_alerta = emergencias_repos.obtener_datos_alerta(nro_emergencia)
    
    if info_alerta:
        payload_notificacion = {
            "nro_emergencia": nro_emergencia,
            "hospital": info_alerta['nombre_hospital'],
            "tipo_sangre": info_alerta['tipo_sangre'],
            "factor_rh": info_alerta['factor_rh'],
            "latitud": latitud,
            "longitud": longitud,
            "tiene_evidencias": evidencias_guardadas > 0,
            "nro_usuario_receptor": nro_usuario_receptor  # PASAMOS EL RECEPTOR AL SERVICIO
        }
        await notificaciones_services.procesar_alerta_emergencia(payload_notificacion)

    return {
        "success": True,
        "message": "Emergencia registrada, evidencias procesadas e inicio de emparejamiento completado.",
        "nro_emergencia": nro_emergencia,
        "evidencias_almacenadas": evidencias_guardadas
    }

async def donante_acepta_emergencia(nro_emergencia: int, nro_usuario_donador: int):
    
    #CANDADO BIOLOGICO
    cooldown = emergencias_repos.obtener_estado_cooldown(nro_usuario_donador)
    if cooldown["en_cooldown"]:
        raise ValueError(
            f"Candado Biológico Activo: Tu última donación fue el {cooldown['ultima_donacion']}. "
            f"Por seguridad médica, no podrás donar hasta el {cooldown['fecha_habilitacion']}."
        )

    #VALIDACION, NO PODER DONARSE 
    info_alerta = emergencias_repos.obtener_datos_alerta(nro_emergencia)
    if not info_alerta:
        raise ValueError("La emergencia solicitada no existe.")
        
    nro_receptor = info_alerta['nro_usuario_receptor']
    if nro_receptor == nro_usuario_donador:
        raise ValueError("Operación no permitida: No puedes aceptar tu propia solicitud de emergencia.")

    #EJECUTAR LA ACEPTACION TRANSACCIONAL
    exito = emergencias_repos.aceptar_emergencia(nro_emergencia, nro_usuario_donador)
    if not exito:
        raise ValueError("No se pudo aceptar la emergencia. Es posible que ya haya sido tomada por otro donante o cancelada.")

    #NOTIFICACION EN TIEMPO REAL
    titulo_resp = "¡Donante en camino! 🩸"
    cuerpo_resp = f"Un donante ha aceptado tu solicitud y se dirige al {info_alerta['nombre_hospital']}."
    
    id_noti = notificaciones_repos.guardar_notificacion(
        titulo=titulo_resp, cuerpo=cuerpo_resp, tipo_referencia='DONANTE_EN_CAMINO',
        nro_emergencia=nro_emergencia, nro_usuario=nro_receptor
    )

    if id_noti and (nro_receptor in manager.active_connections):
        await manager.send_personal_message({
            "id_notificacion": id_noti,
            "tipo": "DONANTE_EN_CAMINO",
            "titulo": titulo_resp,
            "cuerpo": cuerpo_resp
        }, nro_receptor)

    return {
        "success": True,
        "message": "¡Gracias! Has aceptado la emergencia. Dirígete al hospital asignado."
    }

def listar_todas_las_emergencias():
    lista = emergencias_repos.obtener_emergencias_globales()
    return {
        "success": True,
        "total": len(lista),
        "emergencias": lista
    }

def listar_mis_emergencias(nro_usuario: int):
    lista = emergencias_repos.obtener_emergencias_personales(nro_usuario)
    return {
        "success": True,
        "total": len(lista),
        "emergencias": lista
    }

def _get_receptores_compatibles_con_donante(tipo_donante: str, rh_donante: str):
    compatibilidad = {
        'O-': [('O','-'), ('O','+'), ('A','-'), ('A','+'), ('B','-'), ('B','+'), ('AB','-'), ('AB','+')],
        'O+': [('O','+'), ('A','+'), ('B','+'), ('AB','+')],
        'A-': [('A','-'), ('A','+'), ('AB','-'), ('AB','+')],
        'A+': [('A','+'), ('AB','+')],
        'B-': [('B','-'), ('B','+'), ('AB','-'), ('AB','+')],
        'B+': [('B','+'), ('AB','+')],
        'AB-': [('AB','-'), ('AB','+')],
        'AB+': [('AB','+')]
    }
    llave = f"{tipo_donante.upper()}{rh_donante}"
    return compatibilidad.get(llave, [])

def listar_emergencias_feed_compatibles(nro_usuario: int):
    #OBTENER TIPO DE SANGRE
    sangre_user = emergencias_repos.obtener_sangre_usuario(nro_usuario)
    if not sangre_user:
        raise ValueError("No se pudo determinar tu tipo de sangre.")

    #DESCUBRIR A QUIENES PUEDE DONARLE
    tuplas_compatibles = _get_receptores_compatibles_con_donante(
        sangre_user['tipo_sangre'], 
        sangre_user['factor_rh']
    )

    #BUSCAR EMERGENCIAS COMPATIBLES
    lista = emergencias_repos.obtener_emergencias_compatibles(tuplas_compatibles, nro_usuario)
    
    return {
        "success": True,
        "total": len(lista),
        "mi_sangre": f"{sangre_user['tipo_sangre']}{sangre_user['factor_rh']}",
        "emergencias": lista
    }

def listar_evidencias_emergencia(nro_emergencia: int, nro_usuario: int):
    try:
        evidencias = emergencias_repos.obtener_evidencias_emergencia(
            nro_emergencia,
            nro_usuario
        )

        return {
            "success": True,
            "total": len(evidencias),
            "evidencias": evidencias
        }

    except ValueError as e:
        raise e

    except Exception as e:
        raise ValueError(f'Error al listar evidencias: {str(e)}')
    
def cancelar_solicitud_emergencia(nro_emergencia: int, nro_usuario: int):
    exito = emergencias_repos.cancelar_emergencia(nro_emergencia, nro_usuario)
    if not exito:
        raise ValueError("No se pudo cancelar. Verifica que seas el creador de la solicitud y que no esté ya completada.")
    return {
        "success": True,
        "message": "La emergencia ha sido cancelada correctamente."
    }

async def confirmar_donacion_efectiva(nro_emergencia: int, data: dict):
    cantidad_lts = data.get('cantidad_lts')
    if not cantidad_lts or float(cantidad_lts) <= 0:
        raise ValueError("La cantidad de litros extraídos debe ser mayor a 0.")

    # 1. Obtener datos clave de la emergencia para saber hospital, donador y sangre
    info = emergencias_repos.obtener_datos_alerta(nro_emergencia)
    if not info:
        raise ValueError("La emergencia especificada no existe.")

    # Necesitamos consultar en t_emergencia quién fue el donador asignado y el hospital
    db = PostgreSQL()
    try:
        db.create_connection()
        q = f"SELECT nro_usuario_donador, nro_hospital FROM {Config.SCHEMA}.t_emergencia WHERE nro_emergencia = %s;"
        row = db.execute_query(q, (nro_emergencia,), fetchone=True)
        if not row or not row[0]:
            raise ValueError("Esta emergencia no tiene un donante asignado en proceso.")
        nro_donador, nro_hospital = row[0], row[1]
        
        # Obtener el id_sangre del donador
        q_sangre = f"SELECT id_sangre FROM {Config.SCHEMA}.t_usuario WHERE nro_usuario = %s;"
        res_sangre = db.execute_query(q_sangre, (nro_donador,), fetchone=True)
        id_sangre = res_sangre[0]
    finally:
        db.close_connection()

    # 2. Ejecutar la transacción
    exito = emergencias_repos.completar_donacion_transaccional(
        nro_emergencia=nro_emergencia,
        nro_usuario_donador=nro_donador,
        cantidad_lts=float(cantidad_lts),
        nro_hospital=nro_hospital,
        id_sangre=id_sangre
    )

    if not exito:
        raise ValueError("No se pudo completar la donación. Es probable que la emergencia no esté en estado 'EN_PROCESO'.")

    # Notificar al receptor que el proceso finalizó con éxito
    nro_receptor = info['nro_usuario_receptor']
    if nro_receptor in manager.active_connections:
        await manager.send_personal_message({
            "tipo": "DONACION_COMPLETADA",
            "titulo": "¡Donación Exitosa! 🩸",
            "cuerpo": f"Se han recibido {cantidad_lts} Lts de sangre en el hospital para tu solicitud."
        }, nro_receptor)

    return {
        "success": True,
        "message": "Donación registrada, inventario del hospital actualizado y emergencia cerrada."
    }

def consultar_cooldown_donacion(nro_usuario: int):
    cooldown = emergencias_repos.obtener_estado_cooldown(nro_usuario)

    return {
        "success": True,
        "cooldown": cooldown
    }

def consultar_tracking_emergencia(nro_emergencia: int, nro_usuario: int):
    tracking = emergencias_repos.obtener_tracking_emergencia(
        nro_emergencia,
        nro_usuario
    )

    if not tracking:
        raise ValueError("No tienes permisos para ver el tracking de esta emergencia o no existe.")

    if tracking.get("hospital_latitud") is None or tracking.get("hospital_longitud") is None:
        raise ValueError("El hospital destino no tiene coordenadas registradas.")

    return {
        "success": True,
        "tracking": tracking
    }