import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuditService } from '../../services/audit';

interface AuditLogItem {
  nro_log: number | string;
  nombre_completo?: string;
  ci?: string;
  accion?: string;
  descripcion?: string;
  fecha_hora?: string;
}

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './audit.html'
})
export class AuditComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private auditService = inject(AuditService);

  filtro = '';
  limiteVisible = 50;
  audit: AuditLogItem[] = [];
  cargando = false;
  toast: { message: string; type: 'success' | 'error' } | null = null;

  private toastTimeoutId: number | null = null;

  ngOnInit(): void {
    this.listarAuditoria();
  }

  ngOnDestroy(): void {
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
    }
  }

  irVolver(): void {
    this.router.navigate(['/home']);
  }

  limpiarFiltro(): void {
    this.filtro = '';
  }

  listarAuditoria(): void {
    this.cargando = true;

    this.auditService
      .listarAuditoria()
      .pipe(finalize(() => (this.cargando = false)))
      .subscribe({
        next: (data: unknown) => {
          this.audit = Array.isArray(data) ? [...data] : [];
        },
        error: () => {
          this.audit = [];
          this.mostrarToast('Error al cargar auditoría', 'error');
        }
      });
  }

  get auditFiltrados(): AuditLogItem[] {
    const lista = this.audit ?? [];
    const texto = (this.filtro ?? '').toLowerCase().trim();

    const filtrados = !texto
      ? lista
      : lista.filter((a) =>
          (a.nombre_completo ?? '').toLowerCase().includes(texto) ||
          (a.ci ?? '').toLowerCase().includes(texto) ||
          (a.accion ?? '').toLowerCase().includes(texto) ||
          (a.descripcion ?? '').toLowerCase().includes(texto) ||
          (a.fecha_hora ?? '').toLowerCase().includes(texto)
        );

    const limite = Math.max(1, Number(this.limiteVisible) || 50);
    return filtrados.slice(0, limite);
  }

  trackByLogId(_index: number, item: AuditLogItem): number | string {
    return item.nro_log;
  }

  mostrarToast(message: string, type: 'success' | 'error' = 'success'): void {
    this.toast = { message, type };

    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
    }

    this.toastTimeoutId = window.setTimeout(() => {
      this.toast = null;
      this.toastTimeoutId = null;
    }, 3000);
  }
}