from app.classes.postgre import PostgreSQL
from app.config import Config


#FUNCION ENCARGADA DE INSERTAR UNA NUEVA EMERGENCIA EN ESTADO BUSCANDO_DONANTES
def crear_emergencia(
    latitud: float,
    longitud: float,
    prioridad: str,
    diagnostico: str,
    nro_usuario_receptor: int,
    nro_hospital: int,
):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            INSERT INTO {Config.SCHEMA}.t_emergencia (
                latitud,
                longitud,
                prioridad,
                diagnostico,
                nro_usuario_receptor,
                nro_estado,
                nro_hospital
            )
            VALUES (%s, %s, %s, %s, %s, 1, %s)
            RETURNING nro_emergencia;
        """
        params = (latitud, longitud, prioridad, diagnostico, nro_usuario_receptor, nro_hospital)
        resultado = db.execute_query(query, params, fetchone=True, commit=True)
        return resultado[0] if resultado else None
    except Exception as e:
        raise ValueError(f"Error al crear emergencia en BD: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER HOSPITAL, TIPO DE SANGRE Y RECEPTOR PARA NOTIFICACIONES
def obtener_datos_alerta(nro_emergencia: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                h.nombre_hospital,
                ts.tipo_sangre,
                ts.factor_rh,
                e.nro_usuario_receptor
            FROM {Config.SCHEMA}.t_emergencia e
            INNER JOIN {Config.SCHEMA}.t_hospital h ON e.nro_hospital = h.nro_hospital
            INNER JOIN {Config.SCHEMA}.t_usuario u ON e.nro_usuario_receptor = u.nro_usuario
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre ts ON u.id_sangre = ts.id_sangre
            WHERE e.nro_emergencia = %s;
        """
        resultado = db.execute_query(query, (nro_emergencia,), fetchone=True)
        if not resultado:
            return None

        columns = [desc[0] for desc in db.cur.description]
        return dict(zip(columns, resultado))
    except Exception as e:
        raise ValueError(f"Error al obtener datos de alerta: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CONSULTAR DONADOR, RECEPTOR, HOSPITAL Y SANGRE PARA COMPLETAR LA DONACION
def obtener_datos_cierre_emergencia(nro_emergencia: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                e.nro_usuario_donador,
                e.nro_usuario_receptor,
                e.nro_hospital,
                e.nro_estado,
                u.id_sangre
            FROM {Config.SCHEMA}.t_emergencia e
            LEFT JOIN {Config.SCHEMA}.t_usuario u
                ON e.nro_usuario_donador = u.nro_usuario
            WHERE e.nro_emergencia = %s;
        """
        row = db.execute_query(query, (nro_emergencia,), fetchone=True)
        if not row:
            return None

        return {
            "nro_usuario_donador": row[0],
            "nro_usuario_receptor": row[1],
            "nro_hospital": row[2],
            "nro_estado": row[3],
            "id_sangre": row[4],
        }
    except Exception as e:
        raise ValueError(f"Error al consultar datos de cierre de emergencia: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE ASIGNAR UN DONANTE Y PASAR LA EMERGENCIA A ESTADO EN_PROCESO
def aceptar_emergencia(nro_emergencia: int, nro_usuario_donador: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            UPDATE {Config.SCHEMA}.t_emergencia
            SET
                nro_estado = 2,
                nro_usuario_donador = %s,
                fecha_aceptacion = CURRENT_TIMESTAMP
            WHERE nro_emergencia = %s AND nro_estado = 1
            RETURNING nro_emergencia;
        """
        resultado = db.execute_query(query, (nro_usuario_donador, nro_emergencia), fetchone=True, commit=True)
        return bool(resultado)
    except Exception as e:
        raise ValueError(f"Error al aceptar emergencia: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE GUARDAR UNA EVIDENCIA ADJUNTA EN T_EVIDENCIA
def guardar_evidencia(tipo_archivo: str, url_archivo: str, nro_emergencia: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            INSERT INTO {Config.SCHEMA}.t_evidencia (tipo_archivo, url_archivo, nro_emergencia)
            VALUES (%s, %s, %s)
            RETURNING id_evidencia;
        """
        params = (tipo_archivo, url_archivo, nro_emergencia)
        resultado = db.execute_query(query, params, fetchone=True, commit=True)
        return resultado[0] if resultado else None
    except Exception as e:
        raise ValueError(f"Error al guardar la evidencia en la BD: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CONSULTAR TODAS LAS EMERGENCIAS CON SU HOSPITAL Y ESTADO
def obtener_emergencias_globales():
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                e.nro_emergencia,
                e.latitud,
                e.longitud,
                e.prioridad,
                e.diagnostico,
                TO_CHAR(e.fecha_inicio, 'YYYY-MM-DD HH24:MI:SS') AS fecha_inicio,
                TO_CHAR(e.fecha_aceptacion, 'YYYY-MM-DD HH24:MI:SS') AS fecha_aceptacion,
                h.nombre_hospital,
                h.direccion,
                ee.nombre_estado,
                ee.nro_estado
            FROM {Config.SCHEMA}.t_emergencia e
            INNER JOIN {Config.SCHEMA}.t_hospital h ON e.nro_hospital = h.nro_hospital
            INNER JOIN {Config.SCHEMA}.t_estado_emergencia ee ON e.nro_estado = ee.nro_estado
            ORDER BY e.fecha_inicio DESC;
        """
        resultado = db.execute_query(query, fetchall=True)
        if not resultado:
            return []

        columns = [desc[0] for desc in db.cur.description]
        return [dict(zip(columns, row)) for row in resultado]
    except Exception as e:
        raise ValueError(f"Error al obtener emergencias globales: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER LAS EMERGENCIAS DONDE EL USUARIO PARTICIPA COMO RECEPTOR O DONADOR
def obtener_emergencias_personales(nro_usuario: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        params = (nro_usuario, nro_usuario, nro_usuario, nro_usuario)

        query = f"""
            SELECT
                e.nro_emergencia,
                e.prioridad,
                e.diagnostico,
                TO_CHAR(e.fecha_inicio, 'YYYY-MM-DD HH24:MI:SS') AS fecha_inicio,
                TO_CHAR(e.fecha_aceptacion, 'YYYY-MM-DD HH24:MI:SS') AS fecha_aceptacion,
                h.nombre_hospital,
                h.direccion,
                h.latitud,
                h.longitud,
                ee.nombre_estado,
                ee.nro_estado,
                u_rec.nombre_completo AS receptor_nombre,
                u_rec.telefono AS receptor_telefono,
                u_rec.correo AS receptor_correo,
                u_don.nombre_completo AS donador_nombre,
                u_don.telefono AS donador_telefono,
                u_don.correo AS donador_correo,
                ts_rec.tipo_sangre AS receptor_tipo_sangre,
                ts_rec.factor_rh AS receptor_factor_rh,
                ts_don.tipo_sangre AS donador_tipo_sangre,
                ts_don.factor_rh AS donador_factor_rh,
                CASE
                    WHEN e.nro_usuario_receptor = %s THEN 'SOLICITANTE'
                    WHEN e.nro_usuario_donador = %s THEN 'DONANTE'
                END AS mi_rol
            FROM {Config.SCHEMA}.t_emergencia e
            INNER JOIN {Config.SCHEMA}.t_usuario u_rec ON e.nro_usuario_receptor = u_rec.nro_usuario
            LEFT JOIN {Config.SCHEMA}.t_usuario u_don ON e.nro_usuario_donador = u_don.nro_usuario
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre ts_rec ON u_rec.id_sangre = ts_rec.id_sangre
            LEFT JOIN {Config.SCHEMA}.t_tipo_sangre ts_don ON u_don.id_sangre = ts_don.id_sangre
            INNER JOIN {Config.SCHEMA}.t_hospital h ON e.nro_hospital = h.nro_hospital
            INNER JOIN {Config.SCHEMA}.t_estado_emergencia ee ON e.nro_estado = ee.nro_estado
            WHERE e.nro_usuario_receptor = %s OR e.nro_usuario_donador = %s
            ORDER BY e.fecha_inicio DESC;
        """
        resultado = db.execute_query(query, params, fetchall=True)
        if not resultado:
            return []

        columns = [desc[0] for desc in db.cur.description]
        return [dict(zip(columns, row)) for row in resultado]
    except Exception as e:
        raise ValueError(f"Error al obtener el historial personal de emergencias: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CONSULTAR TIPO DE SANGRE Y FACTOR RH DE UN USUARIO
def obtener_sangre_usuario(nro_usuario: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT ts.tipo_sangre, ts.factor_rh
            FROM {Config.SCHEMA}.t_usuario u
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre ts ON u.id_sangre = ts.id_sangre
            WHERE u.nro_usuario = %s;
        """
        resultado = db.execute_query(query, (nro_usuario,), fetchone=True)
        if not resultado:
            return None
        return {"tipo_sangre": resultado[0], "factor_rh": resultado[1]}
    except Exception as e:
        raise ValueError(f"Error al obtener la sangre del usuario: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE LISTAR EMERGENCIAS ABIERTAS COMPATIBLES CON EL DONANTE
def obtener_emergencias_compatibles(tuplas_receptor_compatibles: list, nro_usuario: int):
    if not tuplas_receptor_compatibles:
        return []

    db = PostgreSQL()
    try:
        db.create_connection()
        condiciones = " OR ".join(["(ts.tipo_sangre = %s AND ts.factor_rh = %s)"] * len(tuplas_receptor_compatibles))
        params = []
        for tipo, rh in tuplas_receptor_compatibles:
            params.extend([tipo, rh])
        params.append(nro_usuario)

        query = f"""
            SELECT
                e.nro_emergencia,
                e.latitud,
                e.longitud,
                e.prioridad,
                e.diagnostico,
                TO_CHAR(e.fecha_inicio, 'YYYY-MM-DD HH24:MI:SS') AS fecha_inicio,
                h.nombre_hospital,
                h.direccion,
                ts.tipo_sangre AS sangre_receptor,
                ts.factor_rh AS rh_receptor,
                u.nombre_completo AS receptor_nombre,
                u.telefono AS receptor_telefono,
                u.correo AS receptor_correo
            FROM {Config.SCHEMA}.t_emergencia e
            INNER JOIN {Config.SCHEMA}.t_hospital h ON e.nro_hospital = h.nro_hospital
            INNER JOIN {Config.SCHEMA}.t_usuario u ON e.nro_usuario_receptor = u.nro_usuario
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre ts ON u.id_sangre = ts.id_sangre
            WHERE e.nro_estado = 1
              AND ({condiciones})
              AND e.nro_usuario_receptor != %s
            ORDER BY e.fecha_inicio DESC;
        """
        resultado = db.execute_query(query, tuple(params), fetchall=True)
        if not resultado:
            return []

        columns = [desc[0] for desc in db.cur.description]
        return [dict(zip(columns, row)) for row in resultado]
    except Exception as e:
        raise ValueError(f"Error al obtener emergencias compatibles: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER LAS EVIDENCIAS DE UNA EMERGENCIA PARA RECEPTOR O DONADOR
def obtener_evidencias_emergencia(nro_emergencia: int, nro_usuario: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                ev.id_evidencia AS nro_evidencia,
                ev.tipo_archivo,
                ev.url_archivo,
                ev.nro_emergencia
            FROM {Config.SCHEMA}.t_evidencia ev
            INNER JOIN {Config.SCHEMA}.t_emergencia e ON ev.nro_emergencia = e.nro_emergencia
            WHERE ev.nro_emergencia = %s
              AND (e.nro_usuario_receptor = %s OR e.nro_usuario_donador = %s)
            ORDER BY ev.id_evidencia ASC;
        """
        params = (nro_emergencia, nro_usuario, nro_usuario)
        resultado = db.execute_query(query, params, fetchall=True)
        if not resultado:
            return []

        columns = [desc[0] for desc in db.cur.description]
        return [dict(zip(columns, row)) for row in resultado]
    except Exception as e:
        raise ValueError(f"Error al obtener evidencias de emergencia: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CANCELAR UNA EMERGENCIA EN ESTADO 1 O 2 POR PARTE DEL RECEPTOR
def cancelar_emergencia(nro_emergencia: int, nro_usuario_receptor: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            UPDATE {Config.SCHEMA}.t_emergencia
            SET nro_estado = 4
            WHERE nro_emergencia = %s
              AND nro_usuario_receptor = %s
              AND nro_estado IN (1, 2)
            RETURNING nro_emergencia;
        """
        resultado = db.execute_query(query, (nro_emergencia, nro_usuario_receptor), fetchone=True, commit=True)
        return bool(resultado)
    except Exception as e:
        raise ValueError(f"Error al cancelar emergencia: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CERRAR LA EMERGENCIA, REGISTRAR DONACION Y SUMAR AL BANCO SANGUINEO
def completar_donacion_transaccional(
    nro_emergencia: int,
    nro_usuario_donador: int,
    cantidad_lts: float,
    nro_hospital: int,
    id_sangre: int,
):
    db = PostgreSQL()
    try:
        db.create_connection()

        q_emergencia = f"""
            UPDATE {Config.SCHEMA}.t_emergencia
            SET nro_estado = 3
            WHERE nro_emergencia = %s AND nro_estado = 2
            RETURNING nro_emergencia;
        """
        res_em = db.execute_query(q_emergencia, (nro_emergencia,), fetchone=True, commit=False)
        if not res_em:
            db.conn.rollback()
            return False

        q_donacion = f"""
            INSERT INTO {Config.SCHEMA}.t_donaciones
                (operacion, cantidad_lts, fecha_hora, nro_usuario, nro_emergencia)
            VALUES ('DONACION_EMERGENCIA', %s, CURRENT_TIMESTAMP, %s, %s);
        """
        db.execute_query(q_donacion, (cantidad_lts, nro_usuario_donador, nro_emergencia), commit=False)

        q_inventario = f"""
            INSERT INTO {Config.SCHEMA}.t_banco_sanguineo
                (cant_lts_disponible, id_sangre, nro_hospital)
            VALUES (%s, %s, %s)
            ON CONFLICT (nro_hospital, id_sangre)
            DO UPDATE SET
                cant_lts_disponible = {Config.SCHEMA}.t_banco_sanguineo.cant_lts_disponible + EXCLUDED.cant_lts_disponible;
        """
        db.execute_query(q_inventario, (cantidad_lts, id_sangre, nro_hospital), commit=False)

        db.conn.commit()
        return True
    except Exception as e:
        if db.conn:
            db.conn.rollback()
        raise ValueError(f"Error en transacción de donación: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CALCULAR EL PERIODO DE VEDA DE 2 MESES TRAS UNA DONACION
def obtener_estado_cooldown(nro_usuario: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                TO_CHAR(MAX(fecha_hora), 'YYYY-MM-DD HH24:MI:SS') AS ultima_donacion,
                TO_CHAR(MAX(fecha_hora) + INTERVAL '2 months', 'YYYY-MM-DD HH24:MI:SS') AS fecha_habilitacion,
                (CURRENT_TIMESTAMP < MAX(fecha_hora) + INTERVAL '2 months') AS en_cooldown,
                GREATEST(
                    0,
                    EXTRACT(EPOCH FROM ((MAX(fecha_hora) + INTERVAL '2 months') - CURRENT_TIMESTAMP))
                )::INT AS segundos_restantes
            FROM {Config.SCHEMA}.t_donaciones
            WHERE nro_usuario = %s;
        """
        resultado = db.execute_query(query, (nro_usuario,), fetchone=True)

        if not resultado or not resultado[0]:
            return {
                "en_cooldown": False,
                "ultima_donacion": None,
                "fecha_habilitacion": None,
                "segundos_restantes": 0,
            }

        return {
            "ultima_donacion": resultado[0],
            "fecha_habilitacion": resultado[1],
            "en_cooldown": bool(resultado[2]),
            "segundos_restantes": int(resultado[3] or 0),
        }
    except Exception as e:
        raise ValueError(f"Error al verificar el cooldown biológico: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CONSULTAR LA INFORMACION DE SEGUIMIENTO Y HOSPITAL DE UNA EMERGENCIA
def obtener_tracking_emergencia(nro_emergencia: int, nro_usuario: int):
    db = PostgreSQL()
    try:
        db.create_connection()
        query = f"""
            SELECT
                e.nro_emergencia,
                e.prioridad,
                e.diagnostico,
                e.nro_estado,
                ee.nombre_estado,
                h.nro_hospital,
                h.nombre_hospital,
                h.direccion,
                h.latitud AS hospital_latitud,
                h.longitud AS hospital_longitud,
                e.nro_usuario_receptor,
                e.nro_usuario_donador,
                u_rec.nombre_completo AS receptor_nombre,
                u_rec.telefono AS receptor_telefono,
                u_don.nombre_completo AS donador_nombre,
                u_don.telefono AS donador_telefono,
                CASE
                    WHEN e.nro_usuario_receptor = %s THEN 'SOLICITANTE'
                    WHEN e.nro_usuario_donador = %s THEN 'DONANTE'
                END AS mi_rol
            FROM {Config.SCHEMA}.t_emergencia e
            INNER JOIN {Config.SCHEMA}.t_hospital h ON e.nro_hospital = h.nro_hospital
            INNER JOIN {Config.SCHEMA}.t_estado_emergencia ee ON e.nro_estado = ee.nro_estado
            INNER JOIN {Config.SCHEMA}.t_usuario u_rec ON e.nro_usuario_receptor = u_rec.nro_usuario
            LEFT JOIN {Config.SCHEMA}.t_usuario u_don ON e.nro_usuario_donador = u_don.nro_usuario
            WHERE e.nro_emergencia = %s
              AND (
                    e.nro_usuario_receptor = %s
                    OR e.nro_usuario_donador = %s
                  );
        """
        params = (nro_usuario, nro_usuario, nro_emergencia, nro_usuario, nro_usuario)
        resultado = db.execute_query(query, params, fetchone=True)
        if not resultado:
            return None

        columns = [desc[0] for desc in db.cur.description]
        return dict(zip(columns, resultado))
    except Exception as e:
        raise ValueError(f"Error al obtener tracking de emergencia: {str(e)}")
    finally:
        db.close_connection()