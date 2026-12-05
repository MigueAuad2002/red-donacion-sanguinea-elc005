from app.config import Config
import psycopg2

class PostgreSQL():

    def __init__(self):
        self.db_host=Config.DB_HOST
        self.db_port=Config.DB_PORT
        self.db_name=Config.DB_NAME
        self.db_user=Config.DB_USER
        self.db_password=Config.DB_PASSWORD
        self.conn=None
        self.cur=None

    def create_connection(self):
        try:
            self.conn=psycopg2.connect(
                host=self.db_host,
                port=self.db_port,
                dbname=self.db_name,
                user=self.db_user,
                password=self.db_password
            )

            self.cur=self.conn.cursor()
            self.cur.execute("SET TIME ZONE 'America/La_Paz';")
            print('CONEXION EXITOSA')
        except Exception as e:
            print(f'ERROR DE CONEXION A LA DB: {e}')

    def close_connection(self,commit=False):
        try:
            if self.conn:
                if commit:
                    self.conn.commit()
                if self.cur:
                    self.cur.close()
                self.conn.close()
                print('CONEXION A LA DB CERRADA EXITOSAMENTE')
        except Exception as e:
            print(f'ERROR AL CERRAR LA CONEXION CON LA DB: {e}')


    def execute_query(self,query,params=None,fetchall=False,fetchone=False,commit=False):
        if not self.conn or not self.cur:
            print('NO HAY UNA CONEXION ACTIVA A LA BASE DE DATOS')
            return
        
        if fetchall and fetchone:
            print('SOLO PUEDE HACER UNA OPCION "FETCHALL" O "FETCHONE"')
            return

        try:
            self.cur.execute(query,params)

            if commit:
                self.conn.commit()
            
            if fetchone:
                return self.cur.fetchone() if self.cur.description is not None else None
            
            if fetchall:
                return self.cur.fetchall() if self.cur.description is not None else []
            
            return self.cur.rowcount
        except Exception as e:
            if self.conn:
                self.conn.rollback()
            print(f'ERROR: {e}, EJECUTANDO ROLLBACK')
            raise

    def registrar_bitacora(self, accion: str, descripcion: str, nro_usuario: int, commit: bool = False):
        """
        INSERTA UN REGISTRO DE AUDITORIA EN LA TABLA BITACORA.
        
        Parámetros:
            accion (str): Nombre del evento (Máx 50 caracteres).
            descripcion (str): Detalle del evento (Máx 100 caracteres).
            nro_usuario (int): ID del usuario que ejecuta la acción.
            commit (bool): Si es True, hace el commit inmediatamente. Si es False, 
                           espera al commit general de la transacción donde se llamó.
        """
        if not self.conn or not self.cur:
            print('NO HAY CONEXIÓN ACTIVA PARA REGISTRAR EN BITÁCORA')
            return None

        query = f"""
            INSERT INTO {Config.SCHEMA}.t_bitacora (accion, descripcion, fecha_hora, nro_usuario)
            VALUES (%s, %s, CURRENT_TIMESTAMP, %s);
        """
        params = (str(accion)[:50], str(descripcion)[:100], int(nro_usuario))
        
        try:
            self.cur.execute(query, params)
            if commit:
                self.conn.commit()
            return True
        except Exception as e:
            print(f'ADVERTENCIA: No se pudo registrar en bitácora -> {str(e)}')
            return False