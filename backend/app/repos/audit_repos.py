from app.classes.postgre import PostgreSQL
from app.config import Config


def obtener_bitacora():
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            SELECT
                a.nro_log,
                a.accion,
                a.descripcion,
                TO_CHAR(a.fecha_hora, 'YYYY-MM-DD HH24:MI:SS') AS fecha_hora,
                b.nombre_completo
            FROM {Config.SCHEMA}.t_bitacora a
            INNER JOIN {Config.SCHEMA}.t_usuario b
                ON a.nro_usuario = b.nro_usuario
            ORDER BY a.nro_log DESC
            LIMIT 30;
        """

        rows = db.execute_query(query, fetchall=True) or []

        return [
            {
                "nro_log": r[0],
                "accion": r[1],
                "descripcion": r[2],
                "fecha_hora": r[3],
                "nombre_completo": r[4],
            }
            for r in rows
        ]
    finally:
        db.close_connection()


def registrar_evento(accion: str, descripcion: str, nro_usuario: int):
    if nro_usuario is None:
        print("ADVERTENCIA [Bitácora]: nro_usuario es None; se omite registro de auditoría.")
        return False

    db = PostgreSQL()
    try:
        db.create_connection()
        return db.registrar_bitacora(
            accion=accion,
            descripcion=descripcion,
            nro_usuario=int(nro_usuario),
            commit=True,
        )
    except Exception as e:
        print(f"ADVERTENCIA [Bitácora]: No se pudo registrar evento independiente -> {str(e)}")
        return False
    finally:
        db.close_connection()