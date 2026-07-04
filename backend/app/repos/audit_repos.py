from app.classes.postgre import PostgreSQL
from app.config import Config
import hashlib


def obtener_bitacora():
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
          
	select a.nro_log,
	a.accion,
	a.descripcion,
	to_char(a.fecha_hora,'YYYY-MM-DD HH24:MI:SS') as fecha_hora,
	b.nombre_completo
	from sangre.t_bitacora a 
	inner join sangre.t_usuario b  on a.nro_usuario=b.nro_usuario 
        """

        rows = db.execute_query(query, fetchall=True)

        
        bitacora = [
            {
                "nro_log": r[0],
                "accion": r[1],
                "descripcion": r[2],
                "fecha_hora": r[3],
                "nombre_completo": r[4],
            }
            for r in rows
        ]

        return bitacora

    finally:
        db.close_connection()

def registrar_evento(accion: str, descripcion: str, nro_usuario: int):
    """
    Registra un evento en t_bitacora mediante una conexión independiente y autónoma.
    Diseñado para tolerar fallos sin interrumpir el flujo principal del usuario.
    """
    db = PostgreSQL()
    try:
        db.create_connection()
        # Llamamos al método que agregamos a la clase PostgreSQL con commit=True
        exito = db.registrar_bitacora(
            accion=accion, 
            descripcion=descripcion, 
            nro_usuario=nro_usuario, 
            commit=True
        )
        return exito
    except Exception as e:
        # Tolerancia a fallos: Si la bitácora falla por algún motivo de red,
        # solo lo imprimimos en consola pero NO lanzamos excepción (raise) 
        # para no tumbar la acción que el usuario estaba realizando.
        print(f"ADVERTENCIA [Bitácora]: No se pudo registrar evento independiente -> {str(e)}")
        return False
    finally:
        db.close_connection()