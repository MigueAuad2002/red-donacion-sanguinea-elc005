import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth';

export interface Audit {
  nro_log: number;
  nombre_completo: string;
  ci: string;
  accion: string;
  descripcion: string;
  fecha_hora: string | null;
}
	


@Injectable({
  providedIn: 'root'
})
export class AuditService {

  private http = inject(HttpClient);
  private authService = inject(AuthService);

  private baseUrl = environment.apiUrl.replace(/\/$/, '');
  private apiUrl = `${this.baseUrl}/audit`;

  private getHeaders(): HttpHeaders {
    const token = this.authService.getToken();

    return new HttpHeaders({
      Authorization: `Bearer ${token ?? ''}`
    });
  }

// LISTAR
listarAuditoria(): Observable<Audit[]> {
  return this.http.get<Audit[]>(
    this.apiUrl,
    { headers: this.getHeaders() }
  );
}


}