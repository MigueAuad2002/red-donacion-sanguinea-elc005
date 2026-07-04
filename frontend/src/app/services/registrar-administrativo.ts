import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface UsuarioSesion {
  nro_usuario: number;
  nombre_completo: string;
  tipo_sangre: string;
  factor_rh: string;
  genero: string;
  fecha_nacimiento: string;
  nombre_rol: string;
}

export interface LoginRequest {
  ci: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  usuario: UsuarioSesion;
  token: string;
}

export interface RegisterRequest {
  nombre_completo: string;
  password: string;
  ci: string;
  fecha_nacimiento: string;
  genero: string;
  telefono?: string | null;
  correo?: string | null;
  id_sangre: number;
  id_rol: number;
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  nro_usuario: number;
}

@Injectable({
  providedIn: 'root'
})
export class RegistrarAdministrativoService {
  private http = inject(HttpClient);
  private platformId = inject(PLATFORM_ID);

  private baseUrl = environment.apiUrl.replace(/\/$/, '');
  private apiUrl = `${this.baseUrl}/users`;

  register(userData: RegisterRequest): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(`${this.apiUrl}/registrar_administrativo`, userData);
  }

}