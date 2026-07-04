import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';

export type PrioridadEmergencia = 'ALTA' | 'MEDIA' | 'BAJA';

export interface EvidenciaEmergenciaRequest {
  tipo_archivo?: string;
  base64: string;
}

export interface CrearEmergenciaRequest {
  latitud: number;
  longitud: number;
  prioridad?: PrioridadEmergencia;
  diagnostico?: string;
  nro_hospital: number;
  evidencias?: EvidenciaEmergenciaRequest[];
}

export interface CrearEmergenciaResponse {
  success: boolean;
  message: string;
  nro_emergencia: number;
  evidencias_almacenadas: number;
}

export interface EmergenciaCompatible {
  nro_emergencia: number;
  latitud: number;
  longitud: number;
  prioridad: PrioridadEmergencia | string;
  diagnostico: string;
  fecha_inicio: string;
  nombre_hospital: string;
  direccion: string;
  sangre_receptor: string;
  rh_receptor: string;

  receptor_nombre?: string | null;
  receptor_telefono?: string | null;
  receptor_correo?: string | null;
}

export interface EmergenciasCompatiblesResponse {
  success: boolean;
  total: number;
  mi_sangre: string;
  emergencias: EmergenciaCompatible[];
}

export interface MiEmergencia {
  nro_emergencia: number;
  prioridad: PrioridadEmergencia | string;
  diagnostico: string;
  fecha_inicio: string;
  fecha_aceptacion?: string | null;

  nombre_hospital: string;
  direccion?: string | null;
  latitud?: number | string | null;
  longitud?: number | string | null;

  nombre_estado: string;
  nro_estado: number;
  mi_rol: 'SOLICITANTE' | 'DONANTE' | string;

  receptor_nombre?: string | null;
  receptor_telefono?: string | null;
  receptor_correo?: string | null;

  donador_nombre?: string | null;
  donador_telefono?: string | null;
  donador_correo?: string | null;

  receptor_tipo_sangre?: string | null;
  receptor_factor_rh?: string | null;

  donador_tipo_sangre?: string | null;
  donador_factor_rh?: string | null;
}

export interface MisEmergenciasResponse {
  success: boolean;
  total: number;
  emergencias: MiEmergencia[];
}

export interface EmergenciaGlobal {
  nro_emergencia: number;
  latitud: number;
  longitud: number;
  prioridad: PrioridadEmergencia | string;
  diagnostico: string;
  fecha_inicio: string;
  fecha_aceptacion: string | null;
  nombre_hospital: string;
  direccion: string;
  nombre_estado: string;
  nro_estado: number;
}

export interface EvidenciaEmergencia {
  nro_evidencia?: number;
  tipo_archivo: string;
  url_archivo: string;
  nro_emergencia?: number;
}

export interface EvidenciasEmergenciaResponse {
  success: boolean;
  total: number;
  evidencias: EvidenciaEmergencia[];
}

export interface EmergenciasGlobalesResponse {
  success: boolean;
  total: number;
  emergencias: EmergenciaGlobal[];
}

export interface AceptarEmergenciaResponse {
  success: boolean;
  message: string;
}

export interface CancelarEmergenciaResponse {
  success: boolean;
  message: string;
}

export interface CompletarEmergenciaRequest {
  cantidad_lts: number;
}

export interface CompletarEmergenciaResponse {
  success: boolean;
  message: string;
}

export interface CooldownDonacion {
  en_cooldown: boolean;
  ultima_donacion: string | null;
  fecha_habilitacion: string | null;
  segundos_restantes: number;
}

export interface CooldownDonacionResponse {
  success: boolean;
  cooldown: CooldownDonacion;
}

export interface TrackingEmergencia {
  nro_emergencia: number;
  prioridad: string;
  diagnostico: string;
  nro_estado: number;
  nombre_estado: string;

  nro_hospital: number;
  nombre_hospital: string;
  direccion: string;
  hospital_latitud: number | string;
  hospital_longitud: number | string;

  receptor_nombre?: string | null;
  receptor_telefono?: string | null;

  donador_nombre?: string | null;
  donador_telefono?: string | null;

  mi_rol: 'SOLICITANTE' | 'DONANTE' | string;
}

export interface TrackingEmergenciaResponse {
  success: boolean;
  tracking: TrackingEmergencia;
}

@Injectable({
  providedIn: 'root'
})
export class EmergenciasService {
  private http = inject(HttpClient);

  private baseUrl = environment.apiUrl.replace(/\/$/, '');
  private apiUrl = `${this.baseUrl}/emergencias`;

  obtenerEvidenciasEmergencia(nroEmergencia: number): Observable<EvidenciasEmergenciaResponse> {
    return this.http.get<EvidenciasEmergenciaResponse>(
      `${this.apiUrl}/${nroEmergencia}/evidencias`
    );
  }

  crearEmergencia(payload: CrearEmergenciaRequest): Observable<CrearEmergenciaResponse> {
    return this.http.post<CrearEmergenciaResponse>(`${this.apiUrl}/`, payload);
  }

  obtenerEmergenciasCompatibles(): Observable<EmergenciasCompatiblesResponse> {
    return this.http.get<EmergenciasCompatiblesResponse>(`${this.apiUrl}/compatibles`);
  }

  obtenerMisEmergencias(): Observable<MisEmergenciasResponse> {
    return this.http.get<MisEmergenciasResponse>(`${this.apiUrl}/mis-emergencias`);
  }

  obtenerEmergenciasGlobales(): Observable<EmergenciasGlobalesResponse> {
    return this.http.get<EmergenciasGlobalesResponse>(`${this.apiUrl}/globales`);
  }

  aceptarEmergencia(nroEmergencia: number): Observable<AceptarEmergenciaResponse> {
    return this.http.put<AceptarEmergenciaResponse>(
      `${this.apiUrl}/${nroEmergencia}/aceptar`,
      {}
    );
  }

  cancelarEmergencia(nroEmergencia: number): Observable<CancelarEmergenciaResponse> {
    return this.http.put<CancelarEmergenciaResponse>(
      `${this.apiUrl}/${nroEmergencia}/cancelar`,
      {}
    );
  }

  completarEmergencia(
    nroEmergencia: number,
    payload: CompletarEmergenciaRequest
  ): Observable<CompletarEmergenciaResponse> {
    return this.http.put<CompletarEmergenciaResponse>(
      `${this.apiUrl}/${nroEmergencia}/completar`,
      payload
    );
  }

  obtenerCooldownDonacion(): Observable<CooldownDonacionResponse> {
    return this.http.get<CooldownDonacionResponse>(
      `${this.apiUrl}/cooldown`
    );
  }

  obtenerTrackingEmergencia(nroEmergencia: number): Observable<TrackingEmergenciaResponse> {
    return this.http.get<TrackingEmergenciaResponse>(
      `${this.apiUrl}/${nroEmergencia}/tracking`
    );
  }
}