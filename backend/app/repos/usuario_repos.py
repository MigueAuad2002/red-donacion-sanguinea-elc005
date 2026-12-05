from app.classes.postgre import PostgreSQL
from app.config import Config


#FUNCION ENCARGADA DE OBTENER TODOS LOS TIPOS DE SANGRE DISPONIBLES
def listar_tipos_sangre():
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            SELECT
                id_sangre,
                tipo_sangre,
                factor_rh
            FROM {Config.SCHEMA}.t_tipo_sangre
            ORDER BY id_sangre ASC;
        """

        rows = db.execute_query(query, fetchall=True) or []

        return [
            {
                "id_sangre": r[0],
                "tipo_sangre": r[1],
                "factor_rh": r[2],
            }
            for r in rows
        ]
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER TODOS LOS ROLES DISPONIBLES EN EL SISTEMA
def listar_roles():
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            SELECT
                id_rol,
                nombre_rol,
                descripcion
            FROM {Config.SCHEMA}.t_rol
            ORDER BY id_rol ASC;
        """

        rows = db.execute_query(query, fetchall=True) or []

        return [
            {
                "id_rol": r[0],
                "nombre_rol": r[1],
                "descripcion": r[2],
            }
            for r in rows
        ]
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE CONSULTAR UN USUARIO ACTIVO POR SU CARNET DE IDENTIDAD
def obtener_usuario_ci(ci: str):
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            SELECT
                a.password_hash,
                a.nro_usuario,
                a.nombre_completo,
                c.tipo_sangre,
                c.factor_rh,
                a.genero,
                TO_CHAR(a.fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
                b.nombre_rol
            FROM {Config.SCHEMA}.t_usuario a
            INNER JOIN {Config.SCHEMA}.t_rol b ON a.id_rol = b.id_rol
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre c ON a.id_sangre = c.id_sangre
            WHERE a.ci = %s AND a.estado = TRUE;
        """

        resultado = db.execute_query(query, (ci,), fetchone=True)
        if not resultado:
            return None

        columns = [col[0] for col in db.cur.description]
        return dict(zip(columns, resultado))
    except Exception as e:
        raise ValueError(f"ERROR: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE INSERTAR UN NUEVO USUARIO EN T_USUARIO
def registrar_administrativo(data: dict):
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            INSERT INTO {Config.SCHEMA}.t_usuario (
                nombre_completo,
                password_hash,
                ci,
                fecha_nacimiento,
                genero,
                telefono,
                correo,
                id_rol,
                id_sangre
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING nro_usuario;
        """

        params = (
            data["nombre_completo"],
            data["password_hash"],
            data["ci"],
            data["fecha_nacimiento"],
            data["genero"],
            data.get("telefono"),
            data.get("correo"),
            data.get("id_rol"),
            data["id_sangre"],
        )

        resultado = db.execute_query(query, params, fetchone=True, commit=True)
        return resultado[0] if resultado else None
    except Exception as e:
        raise ValueError(f"ERROR DE BASE DE DATOS: {str(e)}")
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE LISTAR TODOS LOS USUARIOS ACTIVOS CON SU ROL Y TIPO DE SANGRE
def listar_usuarios():
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            SELECT
                a.nro_usuario,
                a.nombre_completo,
                a.ci::text AS ci,
                TO_CHAR(a.fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
                a.genero,
                a.telefono,
                a.correo,
                a.estado,
                a.id_rol,
                b.nombre_rol,
                a.id_sangre,
                c.tipo_sangre,
                c.factor_rh
            FROM {Config.SCHEMA}.t_usuario a
            INNER JOIN {Config.SCHEMA}.t_rol b ON a.id_rol = b.id_rol
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre c ON a.id_sangre = c.id_sangre
            WHERE a.estado = TRUE
            ORDER BY a.nro_usuario DESC;
        """

        rows = db.execute_query(query, fetchall=True) or []

        return [
            {
                "nro_usuario": r[0],
                "nombre_completo": r[1],
                "ci": r[2],
                "fecha_nacimiento": r[3],
                "genero": r[4],
                "telefono": r[5],
                "correo": r[6],
                "estado": r[7],
                "id_rol": r[8],
                "nombre_rol": r[9],
                "id_sangre": r[10],
                "tipo_sangre": r[11],
                "factor_rh": r[12],
            }
            for r in rows
        ]
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE OBTENER EL DETALLE DE UN USUARIO ACTIVO COMO DICCIONARIO
def obtener_usuario(id: int):
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            SELECT
                a.nro_usuario,
                a.nombre_completo,
                a.ci::text AS ci,
                TO_CHAR(a.fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento,
                a.genero,
                a.telefono,
                a.correo,
                a.estado,
                a.id_rol,
                b.nombre_rol,
                a.id_sangre,
                c.tipo_sangre,
                c.factor_rh
            FROM {Config.SCHEMA}.t_usuario a
            INNER JOIN {Config.SCHEMA}.t_rol b ON a.id_rol = b.id_rol
            INNER JOIN {Config.SCHEMA}.t_tipo_sangre c ON a.id_sangre = c.id_sangre
            WHERE a.nro_usuario = %s AND a.estado = TRUE;
        """

        r = db.execute_query(query, (id,), fetchone=True)
        if not r:
            return None

        return {
            "nro_usuario": r[0],
            "nombre_completo": r[1],
            "ci": r[2],
            "fecha_nacimiento": r[3],
            "genero": r[4],
            "telefono": r[5],
            "correo": r[6],
            "estado": r[7],
            "id_rol": r[8],
            "nombre_rol": r[9],
            "id_sangre": r[10],
            "tipo_sangre": r[11],
            "factor_rh": r[12],
        }
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE ACTUALIZAR CAMPOS PERMITIDOS DE UN USUARIO ACTIVO
def actualizar_usuario(id: int, data: dict):
    db = PostgreSQL()
    try:
        db.create_connection()

        campos = []
        valores = []

        campos_permitidos = [
            "nombre_completo",
            "password_hash",
            "ci",
            "fecha_nacimiento",
            "genero",
            "telefono",
            "correo",
            "id_rol",
            "id_sangre",
        ]

        for col in campos_permitidos:
            if col in data:
                campos.append(f"{col} = %s")
                valores.append(data[col])

        if not campos:
            return None

        query = f"""
            UPDATE {Config.SCHEMA}.t_usuario
            SET {", ".join(campos)}
            WHERE nro_usuario = %s AND estado = TRUE
            RETURNING nro_usuario;
        """

        valores.append(id)
        resultado = db.execute_query(query, tuple(valores), fetchone=True, commit=True)
        return resultado[0] if resultado else None
    finally:
        db.close_connection()


#FUNCION ENCARGADA DE MARCAR UN USUARIO COMO INACTIVO (ESTADO = FALSE)
def eliminar_usuario(id: int):
    db = PostgreSQL()
    try:
        db.create_connection()

        query = f"""
            UPDATE {Config.SCHEMA}.t_usuario
            SET estado = FALSE
            WHERE nro_usuario = %s AND estado = TRUE
            RETURNING nro_usuario;
        """

        resultado = db.execute_query(query, (id,), fetchone=True, commit=True)
        return resultado[0] if resultado else None
    finally:
        db.close_connection()