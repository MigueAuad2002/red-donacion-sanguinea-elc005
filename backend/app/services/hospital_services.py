from app.repos import hospital_repos


#FUNCION ENCARGADA DE VALIDAR Y REGISTRAR UN HOSPITAL CON SUS ALMACENES EN 0.00
def registrar_hospital(data: dict):
    nombre = str(data.get("nombre_hospital") or "").strip()
    direccion = str(data.get("direccion") or "").strip()
    latitud = data.get("latitud")
    longitud = data.get("longitud")

    if not nombre or not direccion or latitud is None or longitud is None:
        raise ValueError("El nombre, la dirección, la latitud y la longitud son campos obligatorios.")

    try:
        lat_f = float(latitud)
        lng_f = float(longitud)
    except (TypeError, ValueError):
        raise ValueError("La latitud y la longitud deben ser valores numéricos válidos.")

    if not (-90.0 <= lat_f <= 90.0) or not (-180.0 <= lng_f <= 180.0):
        raise ValueError("Las coordenadas están fuera del rango geográfico válido.")

    nuevo_id = hospital_repos.crear_hospital_con_almacenes(
        nombre_hospital=nombre,
        direccion=direccion,
        latitud=round(lat_f, 6),
        longitud=round(lng_f, 6),
    )

    if not nuevo_id:
        raise ValueError("No se pudo registrar el hospital en la base de datos.")

    return {
        "success": True,
        "message": "Hospital registrado correctamente con sus almacenes de sangre inicializados en 0.",
        "nro_hospital": nuevo_id,
    }


#FUNCION ENCARGADA DE LISTAR TODOS LOS HOSPITALES REGISTRADOS
def listar_todos_hospitales():
    hospitales = hospital_repos.obtener_hospitales()
    return {
        "success": True,
        "total": len(hospitales),
        "hospitales": hospitales,
    }


#FUNCION ENCARGADA DE OBTENER UN HOSPITAL POR SU ID
def obtener_un_hospital(nro_hospital: int):
    hospital = hospital_repos.obtener_hospital_por_id(nro_hospital)
    if not hospital:
        raise ValueError("El hospital solicitado no existe.")
    return {
        "success": True,
        "hospital": hospital,
    }


#FUNCION ENCARGADA DE VALIDAR Y MODIFICAR LOS DATOS DE UN HOSPITAL EXISTENTE
def modificar_hospital(nro_hospital: int, data: dict):
    nombre = str(data.get("nombre_hospital") or "").strip()
    direccion = str(data.get("direccion") or "").strip()
    latitud = data.get("latitud")
    longitud = data.get("longitud")

    if not nombre or not direccion or latitud is None or longitud is None:
        raise ValueError("Faltan campos obligatorios para actualizar (nombre, dirección, lat, lng).")

    try:
        lat_f = float(latitud)
        lng_f = float(longitud)
    except (TypeError, ValueError):
        raise ValueError("La latitud y la longitud deben ser valores numéricos válidos.")

    if not (-90.0 <= lat_f <= 90.0) or not (-180.0 <= lng_f <= 180.0):
        raise ValueError("Las coordenadas están fuera del rango geográfico válido.")

    actualizado = hospital_repos.actualizar_hospital(
        nro_hospital=nro_hospital,
        nombre_hospital=nombre,
        direccion=direccion,
        latitud=round(lat_f, 6),
        longitud=round(lng_f, 6),
    )

    if not actualizado:
        raise ValueError("No se pudo actualizar el hospital. Es posible que no exista.")

    return {
        "success": True,
        "message": "Datos del hospital actualizados correctamente.",
    }


#FUNCION ENCARGADA DE ELIMINAR UN HOSPITAL POR SU ID
def borrar_hospital(nro_hospital: int):
    eliminado = hospital_repos.eliminar_hospital(nro_hospital)
    if not eliminado:
        raise ValueError("No se pudo eliminar el hospital. Es posible que no exista.")
    return {
        "success": True,
        "message": "Hospital eliminado permanentemente del sistema.",
    }


#FUNCION ENCARGADA DE CONSULTAR EL BANCO DE SANGRE DE UN HOSPITAL
def consultar_banco_hospital(nro_hospital: int):
    hospital = hospital_repos.obtener_hospital_por_id(nro_hospital)
    if not hospital:
        raise ValueError("El hospital solicitado no existe.")

    items = hospital_repos.obtener_banco_por_hospital(nro_hospital)
    return {
        "success": True,
        "nro_hospital": nro_hospital,
        "nombre_hospital": hospital["nombre_hospital"],
        "total": len(items),
        "banco": items,
    }


#FUNCION ENCARGADA DE VALIDAR Y AJUSTAR LITROS EN EL BANCO DE UN HOSPITAL
def ajustar_banco_hospital(nro_hospital: int, data: dict):
    hospital = hospital_repos.obtener_hospital_por_id(nro_hospital)
    if not hospital:
        raise ValueError("El hospital solicitado no existe.")

    try:
        id_sangre = int(data.get("id_sangre"))
        delta_lts = float(data.get("delta_lts"))
    except (TypeError, ValueError):
        raise ValueError("id_sangre y delta_lts deben ser valores numéricos válidos.")

    if id_sangre <= 0:
        raise ValueError("El tipo de sangre seleccionado no es válido.")

    if delta_lts == 0:
        raise ValueError("La variación en litros debe ser distinta de cero.")

    actualizado = hospital_repos.ajustar_stock_hospital(nro_hospital, id_sangre, round(delta_lts, 2))
    if not actualizado:
        raise ValueError("No se pudo actualizar el inventario del banco sanguíneo.")

    return {
        "success": True,
        "message": "Inventario del banco sanguíneo actualizado correctamente.",
        "banco": actualizado,
    }