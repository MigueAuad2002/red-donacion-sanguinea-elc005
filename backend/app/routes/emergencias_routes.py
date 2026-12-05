from fastapi import APIRouter, Body, Depends, HTTPException, Path
from app.services import audit_services, emergencias_services
from app.utils.security import verificar_token

router = APIRouter(tags=["EMERGENCIAS"])


#FUNCION ENCARGADA DE REGISTRAR UNA NUEVA EMERGENCIA SANGUINEA Y AUDITAR EL EVENTO
@router.post("/")
async def crear_emergencia(
    data: dict = Body(...),
    payload: dict = Depends(verificar_token),
):
    nro_usuario_receptor = payload.get("nro_usuario")
    if not nro_usuario_receptor:
        raise HTTPException(status_code=401, detail="Token inválido.")

    try:
        result = await emergencias_services.registrar_nueva_emergencia(data, nro_usuario_receptor)

        if result.get("success"):
            nro_em = result.get("nro_emergencia", "N/A")
            audit_services.log_auditoria(
                accion="CREAR_EMERGENCIA",
                descripcion=f"Solicitud creada #{nro_em} con prioridad {data.get('prioridad', 'MEDIA')}",
                nro_usuario=nro_usuario_receptor,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE CONSULTAR EL ESTADO DEL COOLDOWN BIOLOGICO DEL USUARIO AUTENTICADO
@router.get("/cooldown")
def obtener_mi_cooldown_donacion(
    payload: dict = Depends(verificar_token),
):
    nro_usuario = payload.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        return emergencias_services.consultar_cooldown_donacion(nro_usuario)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE REGISTRAR LA ACEPTACION DE UNA EMERGENCIA POR PARTE DE UN DONANTE
@router.put("/{nro_emergencia}/aceptar")
async def aceptar_emergencia(
    nro_emergencia: int = Path(..., description="ID de la emergencia a aceptar"),
    payload: dict = Depends(verificar_token),
):
    nro_usuario_donador = payload.get("nro_usuario")
    if not nro_usuario_donador:
        raise HTTPException(status_code=401, detail="Token inválido.")

    try:
        result = await emergencias_services.donante_acepta_emergencia(nro_emergencia, nro_usuario_donador)

        if result.get("success"):
            audit_services.log_auditoria(
                accion="ACEPTAR_EMERGENCIA",
                descripcion=f"Donante comprometido para emergencia #{nro_emergencia}",
                nro_usuario=nro_usuario_donador,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE LISTAR TODAS LAS EMERGENCIAS REGISTRADAS EN EL SISTEMA
@router.get("/globales")
def obtener_todas_emergencias(payload: dict = Depends(verificar_token)):
    try:
        return emergencias_services.listar_todas_las_emergencias()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE LISTAR LAS EMERGENCIAS ASOCIADAS AL USUARIO COMO SOLICITANTE O DONANTE
@router.get("/mis-emergencias")
def obtener_mis_emergencias(payload: dict = Depends(verificar_token)):
    nro_usuario = payload.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        return emergencias_services.listar_mis_emergencias(nro_usuario)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE OBTENER EL FEED DE EMERGENCIAS COMPATIBLES CON EL TIPO DE SANGRE DEL USUARIO
@router.get("/compatibles")
def obtener_feed_compatibles(payload: dict = Depends(verificar_token)):
    nro_usuario = payload.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        result = emergencias_services.listar_emergencias_feed_compatibles(nro_usuario)

        if result.get("success"):
            audit_services.log_auditoria(
                accion="CONSULTA_FEED_COMPATIBLES",
                descripcion=f"Visualizó {result.get('total', 0)} emergencias compatibles",
                nro_usuario=nro_usuario,
            )

        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE CONSULTAR LAS EVIDENCIAS MEDICAS DE UNA EMERGENCIA AUTORIZADA
@router.get("/{nro_emergencia}/evidencias")
def obtener_evidencias_de_emergencia(
    nro_emergencia: int,
    payload_token: dict = Depends(verificar_token),
):
    nro_usuario = payload_token.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido.")

    try:
        result = emergencias_services.listar_evidencias_emergencia(nro_emergencia, nro_usuario)

        if result.get("success"):
            audit_services.log_auditoria(
                accion="CONSULTA_EVIDENCIA_MEDICA",
                descripcion=f"Accedió a {result.get('total', 0)} archivos médicos de urgencia #{nro_emergencia}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE CANCELAR UNA SOLICITUD DE EMERGENCIA ACTIVA DEL USUARIO RECEPTOR
@router.put("/{nro_emergencia}/cancelar")
def cancelar_emergencia_endpoint(
    nro_emergencia: int = Path(...),
    payload: dict = Depends(verificar_token),
):
    nro_usuario = payload.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        result = emergencias_services.cancelar_solicitud_emergencia(nro_emergencia, nro_usuario)

        if result.get("success"):
            audit_services.log_auditoria(
                accion="CANCELAR_EMERGENCIA",
                descripcion=f"Canceló voluntariamente la emergencia #{nro_emergencia}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE COMPLETAR UNA DONACION, ACTUALIZAR EL INVENTARIO Y REGISTRAR AUDITORIA
@router.put("/{nro_emergencia}/completar")
async def completar_emergencia_endpoint(
    nro_emergencia: int = Path(...),
    data: dict = Body(...),
    payload: dict = Depends(verificar_token),
):
    nro_usuario = payload.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        result = await emergencias_services.confirmar_donacion_efectiva(nro_emergencia, data, payload)

        if result.get("success"):
            lts = data.get("cantidad_lts", 0)
            audit_services.log_auditoria(
                accion="DONACION_COMPLETADA",
                descripcion=f"Donación efectiva ({lts}L) en emergencia #{nro_emergencia}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE CONSULTAR LOS DATOS DE TRACKING Y RUTA HACIA EL HOSPITAL DESTINO
@router.get("/{nro_emergencia}/tracking")
def obtener_tracking_emergencia_endpoint(
    nro_emergencia: int = Path(...),
    payload: dict = Depends(verificar_token),
):
    nro_usuario = payload.get("nro_usuario")
    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        return emergencias_services.consultar_tracking_emergencia(nro_emergencia, nro_usuario)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")