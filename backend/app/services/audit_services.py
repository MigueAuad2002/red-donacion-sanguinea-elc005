from app.repos import audit_repos




def listar_bitacora():
    return audit_repos.obtener_bitacora()

def log_auditoria(accion: str, descripcion: str, nro_usuario: int):
    """
    Servicio de auditoría para registrar eventos críticos del sistema en segundo plano.
    """
    if not nro_usuario:
        return False
    return audit_repos.registrar_evento(accion, descripcion, nro_usuario)