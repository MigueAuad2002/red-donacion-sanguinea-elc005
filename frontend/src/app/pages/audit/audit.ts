import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuditService } from '../../services/audit';
import { finalize } from 'rxjs/operators';
import { Router } from '@angular/router';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './audit.html'
})
export class AuditComponent implements OnInit {

  private router = inject(Router);
  private auditService = inject(AuditService);


  filtro: string = '';


  audit: any[] = [];

 
  cargando = false;


  toast: { message: string; type: 'success' | 'error' } | null = null;

  ngOnInit(): void {
    this.listarAuditoria();
  }

 
  irVolver(): void {
    this.router.navigate(['/home']);
  }

  listarAuditoria(): void {
    this.cargando = true;

    this.auditService.listarAuditoria()
      .pipe(
        finalize(() => this.cargando = false)
      )
      .subscribe({
        next: (data) => {
          this.audit = [...(data ?? [])]; 
        },
        error: () => {
          this.audit = [];
          this.mostrarToast('Error al cargar auditoría', 'error');
        }
      });
  }

  // filtrado 
  get auditFiltrados() {
    const lista = this.audit ?? [];
    const texto = (this.filtro ?? '').toLowerCase().trim();

    if (!texto) return lista;

    return lista.filter(a =>
      (a.nombre_completo ?? '').toLowerCase().includes(texto) ||
      (a.ci ?? '').toLowerCase().includes(texto) ||
      (a.accion ?? '').toLowerCase().includes(texto) ||
      (a.descripcion ?? '').toLowerCase().includes(texto)
    );
  }

  //  toast message
  mostrarToast(message: string, type: 'success' | 'error' = 'success') {
    this.toast = { message, type };

    setTimeout(() => {
      this.toast = null;
    }, 3000);
  }
}