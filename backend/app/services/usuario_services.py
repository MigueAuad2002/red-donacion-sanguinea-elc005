from werkzeug.security import generate_password_hash
from app.repos import usuario_repos


#FUNCION ENCARGADA DE RETORNAR EL CATALOGO DE TIPOS DE SANGRE
def obtener_tipos_sangre():
    return usuario_repos.listar_tipos_sangre()


#FUNCION ENCARGADA DE RETORNAR EL CATALOGO DE ROLES DEL SISTEMA
def obtener_roles():
    return usuario_repos.listar_roles()


#FUNCION ENCARGADA DE VALIDAR Y REGISTRAR UN NUEVO USUARIO
def registrar_administrativo(data: dict):
    campos_requeridos = ["nombre_completo", "password", "ci", "fecha_nacimiento", "genero", "id_sangre"]
    for campo in campos_requeridos:
        if data.get(campo) is None or str(data.get(campo)).strip() == "":
            raise ValueError(f"El campo {campo} es obligatorio para el registro.")

    ci_limpio = str(data["ci"]).strip()
    usuario_existente = usuario_repos.obtener_usuario_ci(ci_limpio)
    if usuario_existente:
        raise ValueError("Ya existe un usuario activo registrado con el número de Carnet de Identidad ingresado.")

    payload = {
        "nombre_completo": str(data["nombre_completo"]).strip().upper(),
        "password_hash": generate_password_hash(str(data["password"])),
        "ci": ci_limpio,
        "fecha_nacimiento": data["fecha_nacimiento"],
        "genero": str(data["genero"]).strip().upper(),
        "telefono": str(data["telefono"]).strip() if data.get("telefono") else None,
        "correo": str(data["correo"]).strip().lower() if data.get("correo") else None,
        "id_rol": int(data["id_rol"]) if data.get("id_rol") is not None else 1,
        "id_sangre": int(data["id_sangre"]),
    }

    nuevo_id = usuario_repos.registrar_administrativo(payload)
    if not nuevo_id:
        raise ValueError("Ocurrió un error al intentar crear el registro en la base de datos.")

    return {
        "success": True,
        "message": "Registro de usuario exitoso.",
        "nro_usuario": nuevo_id,
    }


#FUNCION ENCARGADA DE RETORNAR LA LISTA DE USUARIOS ACTIVOS
def listar_usuarios():
    return usuario_repos.listar_usuarios()


#FUNCION ENCARGADA DE BUSCAR Y RETORNAR UN USUARIO POR SU ID
def obtener_usuario(id: int):
    usuario = usuario_repos.obtener_usuario(id)
    if not usuario:
        raise ValueError("Usuario no encontrado.")
    return usuario


#FUNCION ENCARGADA DE VALIDAR Y ACTUALIZAR LOS CAMPOS PERMITIDOS DE UN USUARIO
def actualizar_usuario(id: int, data: dict):
    actual = usuario_repos.obtener_usuario(id)
    if not actual:
        raise LookupError("Usuario no encontrado.")

    cambios: dict = {}

    if "nombre_completo" in data:
        nombre = str(data["nombre_completo"] or "").strip()
        if not nombre:
            raise ValueError("El nombre completo no puede estar vacío.")
        cambios["nombre_completo"] = nombre.upper()

    if "ci" in data:
        ci = str(data["ci"] or "").strip()
        if not ci:
            raise ValueError("El CI no puede estar vacío.")
        existente = usuario_repos.obtener_usuario_ci(ci)
        if existente and int(existente["nro_usuario"]) != int(id):
            raise ValueError("El CI ingresado ya pertenece a otro usuario activo.")
        cambios["ci"] = ci

    if "telefono" in data:
        cambios["telefono"] = str(data["telefono"]).strip() if data.get("telefono") else None

    if "correo" in data:
        cambios["correo"] = str(data["correo"]).strip().lower() if data.get("correo") else None

    if "genero" in data and data["genero"]:
        cambios["genero"] = str(data["genero"]).strip().upper()

    if "fecha_nacimiento" in data and data["fecha_nacimiento"]:
        cambios["fecha_nacimiento"] = data["fecha_nacimiento"]

    if "id_rol" in data and data["id_rol"] is not None:
        cambios["id_rol"] = int(data["id_rol"])

    if "id_sangre" in data and data["id_sangre"] is not None:
        cambios["id_sangre"] = int(data["id_sangre"])

    if data.get("password"):
        cambios["password_hash"] = generate_password_hash(str(data["password"]))

    if not cambios:
        raise ValueError("No se enviaron campos válidos para actualizar.")

    actualizado_id = usuario_repos.actualizar_usuario(id, cambios)
    if not actualizado_id:
        raise ValueError("No se pudo actualizar el usuario.")

    return {
        "success": True,
        "message": "Usuario actualizado correctamente.",
        "nro_usuario": actualizado_id,
    }


#FUNCION ENCARGADA DE DESACTIVAR LOGICAMENTE UN USUARIO POR SU ID
def eliminar_usuario(id: int):
    eliminado_id = usuario_repos.eliminar_usuario(id)
    if not eliminado_id:
        raise LookupError("Usuario no encontrado o ya inactivo.")

    return {
        "success": True,
        "message": "Usuario eliminado correctamente.",
        "nro_usuario": eliminado_id,
    }