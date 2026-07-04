from fastapi import APIRouter, Body, HTTPException, Depends, Path
from app.services import emergencias_services
from app.utils.security import verificar_token

router = APIRouter(tags=['EMERGENCIAS'])

@router.post("/")
async def crear_emergencia(
    data: dict = Body(...),
    payload: dict = Depends(verificar_token)
):
    nro_usuario_receptor = payload.get('nro_usuario')
    if not nro_usuario_receptor:
        raise HTTPException(status_code=401, detail='Token inválido.')

    try:
        result = await emergencias_services.registrar_nueva_emergencia(data, nro_usuario_receptor)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")

@router.get("/cooldown")
def obtener_mi_cooldown_donacion(
    payload: dict = Depends(verificar_token)
):
    """
    Retorna el estado del cooldown biológico del usuario autenticado.
    """
    nro_usuario = payload.get("nro_usuario")

    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        return emergencias_services.consultar_cooldown_donacion(nro_usuario)

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")

@router.put("/{nro_emergencia}/aceptar")
async def aceptar_emergencia(
    nro_emergencia: int = Path(..., description="ID de la emergencia a aceptar"),
    payload: dict = Depends(verificar_token)
):
    nro_usuario_donador = payload.get('nro_usuario')
    if not nro_usuario_donador:
        raise HTTPException(status_code=401, detail='Token inválido.')

    try:
        # AÑADIDO: await
        result = await emergencias_services.donante_acepta_emergencia(nro_emergencia, nro_usuario_donador)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")
        

@router.get("/globales")
def obtener_todas_emergencias(payload: dict = Depends(verificar_token)):
    try:
        result = emergencias_services.listar_todas_las_emergencias()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


@router.get("/mis-emergencias")
def obtener_mis_emergencias(payload: dict = Depends(verificar_token)):
    nro_usuario = payload.get('nro_usuario')
    if not nro_usuario:
        raise HTTPException(status_code=401, detail='Token inválido o expirado.')

    try:
        result = emergencias_services.listar_mis_emergencias(nro_usuario)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")
    

@router.get("/compatibles")
def obtener_feed_compatibles(payload: dict = Depends(verificar_token)):
    """
    Retorna el FEED principal del usuario: Emergencias ABIERTAS, 
    de OTRAS personas, con las que el usuario autenticado es COMPATIBLE.
    """
    nro_usuario = payload.get('nro_usuario')
    if not nro_usuario:
        raise HTTPException(status_code=401, detail='Token inválido o expirado.')

    try:
        result = emergencias_services.listar_emergencias_feed_compatibles(nro_usuario)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


@router.get("/{nro_emergencia}/evidencias")
def obtener_evidencias_de_emergencia(
    nro_emergencia: int,
    payload_token: dict = Depends(verificar_token)
):
    try:
        nro_usuario = payload_token.get("nro_usuario")

        if not nro_usuario:
            raise HTTPException(status_code=401, detail="Token inválido.")

        return emergencias_services.listar_evidencias_emergencia(
            nro_emergencia,
            nro_usuario
        )

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    
@router.put("/{nro_emergencia}/cancelar")
def cancelar_emergencia_endpoint(
    nro_emergencia: int = Path(...),
    payload: dict = Depends(verificar_token)
):
    """
    Permite al paciente o familiar cancelar su solicitud de sangre (pasa a Estado 4).
    """
    nro_usuario = payload.get('nro_usuario')
    try:
        return emergencias_services.cancelar_solicitud_emergencia(nro_emergencia, nro_usuario)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


@router.put("/{nro_emergencia}/completar")
async def completar_emergencia_endpoint(
    nro_emergencia: int = Path(...),
    data: dict = Body(...),
    payload: dict = Depends(verificar_token)
):
    """
    Cierra la emergencia (Estado 3), suma los litros en el almacén y guarda la auditoría.
    Se espera un JSON en el body: {"cantidad_lts": 0.45}
    """
    # Idealmente aquí validamos que el rol sea HOSPITAL o ADMINISTRADOR
    try:
        return await emergencias_services.confirmar_donacion_efectiva(nro_emergencia, data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")
    
@router.get("/{nro_emergencia}/tracking")
def obtener_tracking_emergencia_endpoint(
    nro_emergencia: int = Path(...),
    payload: dict = Depends(verificar_token)
):
    nro_usuario = payload.get("nro_usuario")

    if not nro_usuario:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    try:
        return emergencias_services.consultar_tracking_emergencia(
            nro_emergencia,
            nro_usuario
        )

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")