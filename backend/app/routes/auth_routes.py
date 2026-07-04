from fastapi import APIRouter, Body, HTTPException
from app.services import auth_services, audit_services

router = APIRouter(tags=['AUTENTICACION'])

@router.post('/login')
def login(data: dict = Body(...)):
    if not data:
        raise HTTPException(
            status_code=400,
            detail='El cuerpo de la peticion esta vacio o no es un JSON valido.'
        )
    
    try:
        result = auth_services.loguear_usuario(data)

        # AUDITORÍA: Registro de inicio de sesión exitoso
        if result.get("success"):
            # Extraemos el ID ya sea de result["usuario"]["nro_usuario"] o result["nro_usuario"]
            user_data = result.get("usuario", {})
            nro_user = user_data.get("nro_usuario") or result.get("nro_usuario")
            
            if nro_user:
                audit_services.log_auditoria(
                    accion="LOGIN",
                    descripcion="Inicio de sesión exitoso en el sistema",
                    nro_usuario=nro_user
                )

        return result
    
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno: {str(e)}")
    

@router.post('/register')
def register(data: dict = Body(...)):
    if not data:
        raise HTTPException(
            status_code=400,
            detail='El cuerpo de la petición está vacío o no es un JSON válido.'
        )
    
    try:
        result = auth_services.registrar_usuario(data)
        
        # AUDITORÍA: Registro de un nuevo ciudadano en la plataforma
        if result.get("success"):
            user_data = result.get("usuario", {})
            nro_user = user_data.get("nro_usuario") or result.get("nro_usuario")
            
            if nro_user:
                audit_services.log_auditoria(
                    accion="REGISTRO_USUARIO",
                    descripcion=f"Alta de nueva cuenta en el sistema (Rol: {data.get('id_rol', 'N/A')})",
                    nro_usuario=nro_user
                )

        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error interno del servidor: {str(e)}")