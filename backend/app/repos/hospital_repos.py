from app.classes.postgre import PostgreSQL
from app.config import Config


#FUNCION ENCARGADA DE CREAR UN HOSPITAL Y SUS ALMACENES DE SANGRE EN 0.00 DE FORMA TRANSACCIONAL
def crear_hospital_con_almacenes(nombre_hospital: str, direccion: str, latitud: float, longitud: float):
    db = PostgreSQL()
    try:
        db.create_connection()

        query_hospital = f"""
            INSERT INTO {Config.SCHEMA}.t_hospital
                (nombre_hospital, direccion, latitud, longitud)
            VALUES (%s, %s, %s, %s)
            RETURNING nro_hospital;
        """
        resultado_hosp = db.execute_query(
            query_hospital,
            (nombre_hospital, direccion, latitud, longitud),
            fetchone=True,
            commit=False,
        )
        if not resultado_hosp:
            db.conn.rollback()
            return None

        nro_hospital = resultado_hosp[0]

        query_sangres = f"SELECT id_sangre FROM {Config.SCHEMA}.t_tipo_sangre ORDER BY id_sangre ASC;"
        tipos_sangre = db.execute_query(query_sangres, fetchall=True, commit=False) or []

        if tipos_sangre:
            query_inventario = f"""
                INSERT INTO {Config.SCHEMA}.t_banco_sanguineo
                    (cant_lts_disponible, id_sangre, nro_hospital)
                VALUES (0.00, %s, %s)
                ON CONFLICT (nro_hospital, id_sangre) DO NOTHING;
            """
            for tipo in tipos_sangre:
                db.execute_query(query_inventario, (tipo[0], nro_hospital), commit=False)

        db.conn.commit()
        return nro_hospital
    except Exception as e:
        if db.conn:
            db.conn.rollback()
        raise ValueError(f"Error al registrar hospital y su inventario: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER TODOS LOS HOSPITALES ORDENADOS POR NOMBRE
def obtener_hospitales():
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                nro_hospital,
                nombre_hospital,
                direccion,
                latitud,
                longitud,
                TO_CHAR(fecha_creacion, 'YYYY-MM-DD HH24:MI:SS') AS fecha_creacion
            FROM {Config.SCHEMA}.t_hospital
            ORDER BY nombre_hospital ASC;
        """
        resultado = db.execute_query(query, fetchall=True) or []
        if not resultado:
            return []

        columns = [desc[0] for desc in db.cur.description]
        filas = []
        for row in resultado:
            item = dict(zip(columns, row))
            item["latitud"] = float(item["latitud"]) if item.get("latitud") is not None else None
            item["longitud"] = float(item["longitud"]) if item.get("longitud") is not None else None
            filas.append(item)
        return filas
    except Exception as e:
        raise ValueError(f"Error al obtener el listado de hospitales: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER UN HOSPITAL POR SU ID
def obtener_hospital_por_id(nro_hospital: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                nro_hospital,
                nombre_hospital,
                direccion,
                latitud,
                longitud,
                TO_CHAR(fecha_creacion, 'YYYY-MM-DD HH24:MI:SS') AS fecha_creacion
            FROM {Config.SCHEMA}.t_hospital
            WHERE nro_hospital = %s;
        """
        resultado = db.execute_query(query, (nro_hospital,), fetchone=True)
        if not resultado:
            return None

        columns = [desc[0] for desc in db.cur.description]
        item = dict(zip(columns, resultado))
        item["latitud"] = float(item["latitud"]) if item.get("latitud") is not None else None
        item["longitud"] = float(item["longitud"]) if item.get("longitud") is not None else None
        return item
    except Exception as e:
        raise ValueError(f"Error al obtener el hospital: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE ACTUALIZAR NOMBRE, DIRECCION Y COORDENADAS DE UN HOSPITAL
def actualizar_hospital(nro_hospital: int, nombre_hospital: str, direccion: str, latitud: float, longitud: float):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            UPDATE {Config.SCHEMA}.t_hospital
            SET
                nombre_hospital = %s,
                direccion = %s,
                latitud = %s,
                longitud = %s
            WHERE nro_hospital = %s
            RETURNING nro_hospital;
        """
        params = (nombre_hospital, direccion, latitud, longitud, nro_hospital)
        resultado = db.execute_query(query, params, fetchone=True, commit=True)
        return bool(resultado)
    except Exception as e:
        raise ValueError(f"Error al actualizar hospital: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE ELIMINAR UN HOSPITAL Y SUS ALMACENES ASOCIADOS DE FORMA TRANSACCIONAL
def eliminar_hospital(nro_hospital: int):
    db = PostgreSQL()
    try:
        db.create_connection()

        q_banco = f"DELETE FROM {Config.SCHEMA}.t_banco_sanguineo WHERE nro_hospital = %s;"
        db.execute_query(q_banco, (nro_hospital,), commit=False)

        q_hosp = f"""
            DELETE FROM {Config.SCHEMA}.t_hospital
            WHERE nro_hospital = %s
            RETURNING nro_hospital;
        """
        resultado = db.execute_query(q_hosp, (nro_hospital,), fetchone=True, commit=False)
        if not resultado:
            db.conn.rollback()
            return False

        db.conn.commit()
        return True
    except Exception as e:
        if db.conn:
            db.conn.rollback()
        raise ValueError(f"Error al eliminar hospital (verifique que no tenga emergencias asociadas): {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CONSULTAR EL INVENTARIO SANGUINEO DE UN HOSPITAL
def obtener_banco_por_hospital(nro_hospital: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                b.nro_banco,
                b.nro_hospital,
                b.id_sangre,
                ts.tipo_sangre,
                ts.factor_rh,
                b.cant_lts_disponible
            FROM {Config.SCHEMA}.t_banco_sanguineo b
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre ts ON b.id_sangre = ts.id_sangre
            WHERE b.nro_hospital = %s
            ORDER BY b.id_sangre ASC;
        """
        rows = db.execute_query(query, (nro_hospital,), fetchall=True) or []
        return [
            {
                "nro_banco": r[0],
                "nro_hospital": r[1],
                "id_sangre": r[2],
                "tipo_sangre": r[3],
                "factor_rh": r[4],
                "cant_lts_disponible": float(r[5]) if r[5] is not None else 0.0,
            }
            for r in rows
        ]
    except Exception as e:
        raise ValueError(f"Error al consultar banco de sangre del hospital: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE AJUSTAR LITROS EN EL BANCO DE SANGRE DE UN HOSPITAL
def ajustar_stock_hospital(nro_hospital: int, id_sangre: int, delta_lts: float):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            INSERT INTO {Config.SCHEMA}.t_banco_sanguineo
                (cant_lts_disponible, id_sangre, nro_hospital)
            VALUES (GREATEST(0, %s), %s, %s)
            ON CONFLICT (nro_hospital, id_sangre)
            DO UPDATE SET
                cant_lts_disponible = GREATEST(
                    0,
                    {Config.SCHEMA}.t_banco_sanguineo.cant_lts_disponible + EXCLUDED.cant_lts_disponible
                )
            RETURNING nro_banco, cant_lts_disponible;
        """
        res = db.execute_query(query, (delta_lts, id_sangre, nro_hospital), fetchone=True, commit=True)
        if not res:
            return None

        return {
            "nro_banco": res[0],
            "cant_lts_disponible": float(res[1]) if res[1] is not None else 0.0,
        }
    except Exception as e:
        raise ValueError(f"Error al ajustar el banco de sangre: {str(e)}")
    finally:
        db.close_connection()