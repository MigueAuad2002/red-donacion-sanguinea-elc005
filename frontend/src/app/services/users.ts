import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth';

export interface TipoSangre {
  id_sangre: number;
  tipo_sangre: string;
  factor_rh: string;
}

export interface Rol {
  id_rol: number;
  nombre_rol: string;
  descripcion?: string | null;
}

export interface Usuario {
  nro_usuario: number;
  nombre_completo: string;
  ci: string;
  fecha_nacimiento: string;
  genero: string;
  telefono: string | null;
  correo: string | null;
  estado: boolean;
  id_rol?: number;
  nombre_rol: string;
  id_sangre?: number;
  tipo_sangre: string;
  factor_rh: string;
}

export interface CrearUsuarioPayload {
  nombre_completo: string;
  password: string;
  ci: string;
  fecha_nacimiento: string;
  genero: string;
  telefono?: string | null;
  correo?: string | null;
  id_rol?: number;
  id_sangre: number;
}

export interface ActualizarUsuarioPayload {
  nombre_completo?: string;
  password?: string;
  ci?: string;
  fecha_nacimiento?: string;
  genero?: string;
  telefono?: string | null;
  correo?: string | null;
  id_rol?: number;
  id_sangre?: number;
}

@Injectable({
  providedIn: 'root'
})
export class UsersService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  private baseUrl = environment.apiUrl.replace(/\/$/, '');
  private apiUrl = `${this.baseUrl}/users`;

  //FUNCION ENCARGADA DE CONSTRUIR LAS CABECERAS DE AUTORIZACION BEARER
  private getHeaders(): HttpHeaders {
    const token = this.authService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token ?? ''}`
    });
  }

  //FUNCION ENCARGADA DE OBTENER LOS TIPOS DE SANGRE DESDE EL BACKEND
  obtenerTiposSangre(): Observable<TipoSangre[]> {
    return this.http.get<TipoSangre[]>(`${this.apiUrl}/tipos-sangre`, {
      headers: this.getHeaders()
    });
  }

  //FUNCION ENCARGADA DE OBTENER LOS ROLES DISPONIBLES DESDE EL BACKEND
  obtenerRoles(): Observable<Rol[]> {
    return this.http.get<Rol[]>(`${this.apiUrl}/roles`, {
      headers: this.getHeaders()
    });
  }

  //FUNCION ENCARGADA DE LISTAR TODOS LOS USUARIOS DESDE EL BACKEND
  obtenerUsuarios(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(`${this.apiUrl}/`, { headers: this.getHeaders() });
  }

  //FUNCION ENCARGADA DE OBTENER UN USUARIO POR SU IDENTIFICADOR
  obtenerUsuario(id: number): Observable<Usuario> {
    return this.http.get<Usuario>(`${this.apiUrl}/${id}`, { headers: this.getHeaders() });
  }

  //FUNCION ENCARGADA DE REGISTRAR UN NUEVO USUARIO EN EL BACKEND
  crearUsuario(data: CrearUsuarioPayload): Observable<any> {
    return this.http.post(`${this.apiUrl}/`, data, { headers: this.getHeaders() });
  }

  //FUNCION ENCARGADA DE ACTUALIZAR LOS DATOS DE UN USUARIO EXISTENTE
  actualizarUsuario(id: number, data: ActualizarUsuarioPayload): Observable<any> {
    return this.http.put(`${this.apiUrl}/${id}`, data, { headers: this.getHeaders() });
  }

  //FUNCION ENCARGADA DE ELIMINAR LOGICAMENTE UN USUARIO POR SU IDENTIFICADOR
  eliminarUsuario(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`, { headers: this.getHeaders() });
  }
}