import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Hospital {
  nro_hospital: number;
  nombre_hospital: string;
  direccion: string;
  latitud: number;
  longitud: number;
  fecha_creacion: string;
}

export interface HospitalRequest {
  nombre_hospital: string;
  direccion: string;
  latitud: number;
  longitud: number;
}

export interface HospitalesResponse {
  success: boolean;
  total: number;
  hospitales: Hospital[];
  message?: string;
}

export interface HospitalResponse {
  success: boolean;
  hospital: Hospital;
  message?: string;
}

export interface HospitalCreateResponse {
  success: boolean;
  message: string;
  nro_hospital: number;
}

export interface HospitalActionResponse {
  success: boolean;
  message: string;
}

export interface BancoSangreItem {
  nro_banco: number;
  nro_hospital: number;
  id_sangre: number;
  tipo_sangre: string;
  factor_rh: string;
  cant_lts_disponible: number;
}

export interface BancoHospitalResponse {
  success: boolean;
  nro_hospital: number;
  nombre_hospital: string;
  total: number;
  banco: BancoSangreItem[];
  message?: string;
}

export interface AjusteBancoRequest {
  id_sangre: number;
  delta_lts: number;
}

@Injectable({
  providedIn: 'root'
})
export class HospitalesService {
  private http = inject(HttpClient);

  private baseUrl = environment.apiUrl.replace(/\/$/, '');
  private apiUrl = `${this.baseUrl}/hospitales`;

  //FUNCION ENCARGADA DE LISTAR TODOS LOS HOSPITALES DESDE EL BACKEND
  obtenerHospitales(): Observable<HospitalesResponse> {
    return this.http.get<HospitalesResponse>(`${this.apiUrl}/`);
  }

  //FUNCION ENCARGADA DE OBTENER EL DETALLE DE UN HOSPITAL POR SU ID
  obtenerHospital(nroHospital: number): Observable<HospitalResponse> {
    return this.http.get<HospitalResponse>(`${this.apiUrl}/${nroHospital}`);
  }

  //FUNCION ENCARGADA DE CREAR UN NUEVO HOSPITAL CON SUS ALMACENES DE SANGRE
  crearHospital(data: HospitalRequest): Observable<HospitalCreateResponse> {
    return this.http.post<HospitalCreateResponse>(`${this.apiUrl}/`, data);
  }

  //FUNCION ENCARGADA DE ACTUALIZAR LOS DATOS DE UN HOSPITAL EXISTENTE
  actualizarHospital(nroHospital: number, data: HospitalRequest): Observable<HospitalActionResponse> {
    return this.http.put<HospitalActionResponse>(`${this.apiUrl}/${nroHospital}`, data);
  }

  //FUNCION ENCARGADA DE ELIMINAR UN HOSPITAL POR SU ID
  eliminarHospital(nroHospital: number): Observable<HospitalActionResponse> {
    return this.http.delete<HospitalActionResponse>(`${this.apiUrl}/${nroHospital}`);
  }

  //FUNCION ENCARGADA DE CONSULTAR EL BANCO DE SANGRE DE UN HOSPITAL
  obtenerBancoHospital(nroHospital: number): Observable<BancoHospitalResponse> {
    return this.http.get<BancoHospitalResponse>(`${this.apiUrl}/${nroHospital}/banco-sangre`);
  }

  //FUNCION ENCARGADA DE AJUSTAR LITROS EN EL BANCO DE SANGRE DE UN HOSPITAL
  ajustarBancoHospital(nroHospital: number, data: AjusteBancoRequest): Observable<HospitalActionResponse> {
    return this.http.post<HospitalActionResponse>(`${this.apiUrl}/${nroHospital}/banco-sangre/ajustar`, data);
  }
}