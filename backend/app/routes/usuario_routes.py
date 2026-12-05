from fastapi import APIRouter, Body, HTTPException
from app.services import usuario_services

router = APIRouter(tags=["USUARIOS"])


#FUNCION ENCARGADA DE EXPONER LOS TIPOS DE SANGRE DISPONIBLES
@router.get("/tipos-sangre")
def obtener_tipos_sangre():
    try:
        return usuario_services.obtener_tipos_sangre()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")


#FUNCION ENCARGADA DE EXPONER LOS ROLES DISPONIBLES
@router.get("/roles")
def obtener_roles():
    try:
        return usuario_services.obtener_roles()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")


#FUNCION ENCARGADA DE CREAR UN NUEVO USUARIO EN EL SISTEMA
@router.post("/")
def crear_usuario(data: dict = Body(...)):
    if not data:
        raise HTTPException(
            status_code=400,
            detail="El cuerpo de la petición está vacío o no es un JSON válido."
        )

    try:
        return usuario_services.registrar_administrativo(data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")


#FUNCION ENCARGADA DE MANTENER COMPATIBILIDAD CON LA RUTA DE REGISTRO ADMINISTRATIVO
@router.post("/registrar_administrativo")
def registrar_administrativo_legacy(data: dict = Body(...)):
    return crear_usuario(data)


#FUNCION ENCARGADA DE LISTAR TODOS LOS USUARIOS ACTIVOS
@router.get("/")
def listar_usuarios():
    try:
        return usuario_services.listar_usuarios()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")


#FUNCION ENCARGADA DE OBTENER UN USUARIO ACTIVO POR SU ID
@router.get("/{id}")
def obtener_usuario(id: int):
    try:
        return usuario_services.obtener_usuario(id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")


#FUNCION ENCARGADA DE ACTUALIZAR LOS DATOS DE UN USUARIO EXISTENTE
@router.put("/{id}")
def actualizar_usuario(id: int, data: dict = Body(...)):
    if not data:
        raise HTTPException(
            status_code=400,
            detail="No se enviaron datos para actualizar."
        )

    try:
        return usuario_services.actualizar_usuario(id, data)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")


#FUNCION ENCARGADA DE REALIZAR EL BORRADO LOGICO DE UN USUARIO POR ID
@router.delete("/{id}")
def eliminar_usuario(id: int):
    try:
        return usuario_services.eliminar_usuario(id)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")