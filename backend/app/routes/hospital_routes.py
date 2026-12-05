from fastapi import APIRouter, Body, Depends, HTTPException, Path
from app.services import audit_services, hospital_services
from app.utils.security import verificar_token

router = APIRouter(tags=["HOSPITALES"])


#FUNCION ENCARGADA DE CREAR UN NUEVO HOSPITAL CON SUS ALMACENES DE SANGRE
@router.post("/")
def crear_hospital(data: dict = Body(...), payload: dict = Depends(verificar_token)):
    if payload.get("nombre_rol") != "ADMINISTRADOR":
        raise HTTPException(status_code=403, detail="No tienes permisos para esta acción.")

    nro_usuario = payload.get("nro_usuario")

    try:
        result = hospital_services.registrar_hospital(data)

        if result.get("success"):
            nombre_hosp = str(data.get("nombre_hospital", "Nuevo Hospital"))
            audit_services.log_auditoria(
                accion="CREAR_HOSPITAL",
                descripcion=f"Admin creó el hospital: {nombre_hosp[:40]}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE LISTAR TODOS LOS HOSPITALES REGISTRADOS
@router.get("/")
def obtener_hospitales(payload: dict = Depends(verificar_token)):
    try:
        return hospital_services.listar_todos_hospitales()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE CONSULTAR EL BANCO DE SANGRE DE UN HOSPITAL
@router.get("/{nro_hospital}/banco-sangre")
def obtener_banco_hospital(
    nro_hospital: int = Path(..., description="ID del hospital"),
    payload: dict = Depends(verificar_token),
):
    try:
        return hospital_services.consultar_banco_hospital(nro_hospital)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE AJUSTAR LITROS EN EL BANCO DE SANGRE DE UN HOSPITAL
@router.post("/{nro_hospital}/banco-sangre/ajustar")
def ajustar_banco_hospital(
    nro_hospital: int = Path(..., description="ID del hospital"),
    data: dict = Body(...),
    payload: dict = Depends(verificar_token),
):
    if payload.get("nombre_rol") != "ADMINISTRADOR":
        raise HTTPException(status_code=403, detail="No tienes permisos para esta acción.")

    nro_usuario = payload.get("nro_usuario")

    try:
        result = hospital_services.ajustar_banco_hospital(nro_hospital, data)

        if result.get("success") and nro_usuario:
            audit_services.log_auditoria(
                accion="AJUSTAR_BANCO_SANGRE",
                descripcion=f"Admin ajustó {data.get('delta_lts')}L (sangre ID {data.get('id_sangre')}) en hospital #{nro_hospital}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE OBTENER EL DETALLE DE UN HOSPITAL POR SU ID
@router.get("/{nro_hospital}")
def obtener_hospital(
    nro_hospital: int = Path(..., description="ID del hospital"),
    payload: dict = Depends(verificar_token),
):
    try:
        return hospital_services.obtener_un_hospital(nro_hospital)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE ACTUALIZAR LOS DATOS DE UN HOSPITAL EXISTENTE
@router.put("/{nro_hospital}")
def actualizar_hospital(
    nro_hospital: int = Path(...),
    data: dict = Body(...),
    payload: dict = Depends(verificar_token),
):
    if payload.get("nombre_rol") != "ADMINISTRADOR":
        raise HTTPException(status_code=403, detail="No tienes permisos para esta acción.")

    nro_usuario = payload.get("nro_usuario")

    try:
        result = hospital_services.modificar_hospital(nro_hospital, data)

        if result.get("success"):
            audit_services.log_auditoria(
                accion="ACTUALIZAR_HOSPITAL",
                descripcion=f"Admin modificó los datos del hospital ID #{nro_hospital}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")


#FUNCION ENCARGADA DE ELIMINAR UN HOSPITAL POR SU ID
@router.delete("/{nro_hospital}")
def eliminar_hospital(
    nro_hospital: int = Path(...),
    payload: dict = Depends(verificar_token),
):
    if payload.get("nombre_rol") != "ADMINISTRADOR":
        raise HTTPException(status_code=403, detail="No tienes permisos para esta acción.")

    nro_usuario = payload.get("nro_usuario")

    try:
        result = hospital_services.borrar_hospital(nro_hospital)

        if result.get("success"):
            audit_services.log_auditoria(
                accion="ELIMINAR_HOSPITAL",
                descripcion=f"Admin dio de baja el hospital ID #{nro_hospital}",
                nro_usuario=nro_usuario,
            )

        return result
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")