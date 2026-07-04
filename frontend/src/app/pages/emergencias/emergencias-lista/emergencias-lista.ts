import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectorRef, NgZone, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  EmergenciasService,
  EmergenciaCompatible,
  MiEmergencia,
  EvidenciaEmergencia
} from '../../../services/emergencias';

type VistaEmergencias = 'COMPATIBLES' | 'MIS_EMERGENCIAS';

type PrioridadEmergencia = 'ALTA' | 'MEDIA' | 'BAJA' | string;

type EstadoEmergencia =
  | 'BUSCANDO_DONANTES'
  | 'EN_PROCESO'
  | 'ATENDIDA'
  | 'CANCELADA'
  | 'DESCONOCIDO';

interface EmergenciaVista {
  nro_emergencia: number;
  hospital: string;
  direccion: string;
  prioridad: PrioridadEmergencia;
  diagnostico: string;
  fecha_inicio: string;
  fecha: string;
  hora: string;
  latitud: number | null;
  longitud: number | null;
  grupo_receptor: string;
  nombre_estado: string;
  estado_normalizado: EstadoEmergencia;
  nro_estado: number | null;
  mi_rol: string | null;
  origen: VistaEmergencias;
  puedeAceptar: boolean;
  aceptando: boolean;

  receptor_nombre: string;
  receptor_telefono: string | null;
  receptor_correo: string | null;

  donador_nombre: string | null;
  donador_telefono: string | null;
  donador_correo: string | null;
}

@Component({
  selector: 'app-emergencias-lista',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './emergencias-lista.html'
})
export class EmergenciasListaComponent implements OnInit {
  private emergenciasService = inject(EmergenciasService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  vistaSeleccionada: VistaEmergencias = 'COMPATIBLES';

  busqueda = '';
  estadoSeleccionado = 'TODOS';
  prioridadSeleccionada = 'TODAS';

  isLoadingCompatibles = false;
  isLoadingMisEmergencias = false;
  errorMessage = '';
  successMessage = '';

  miSangre = '';

  emergenciasCompatibles: EmergenciaVista[] = [];
  misEmergencias: EmergenciaVista[] = [];

  emergenciaSeleccionada: EmergenciaVista | null = null;

  evidenciasDetalle: EvidenciaEmergencia[] = [];
  isLoadingEvidencias = false;
  errorEvidencias = '';
  evidenciaSeleccionada: string | null = null;

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.errorMessage = '';
    this.successMessage = '';

    this.cargarEmergenciasCompatibles();
    this.cargarMisEmergencias();
  }

  registrarEmergencia(): void {
    this.router.navigate(['/emergencias/registrar']);
  }

  cargarEmergenciasCompatibles(): void {
    this.isLoadingCompatibles = true;
    this.cdr.detectChanges();

    this.emergenciasService.obtenerEmergenciasCompatibles()
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingCompatibles = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.errorMessage = 'No se pudieron cargar las emergencias compatibles.';
              this.emergenciasCompatibles = [];
              this.cdr.detectChanges();
              return;
            }

            this.miSangre = res.mi_sangre || '';

            this.emergenciasCompatibles = (res.emergencias || []).map((emergencia) =>
              this.mapearEmergenciaCompatible(emergencia)
            );

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cargando emergencias compatibles:', err);
            this.errorMessage = err.error?.detail || 'Error al cargar emergencias compatibles.';
            this.emergenciasCompatibles = [];
            this.cdr.detectChanges();
          });
        }
      });
  }

  private construirGrupoSanguineo(
    tipo: string | null | undefined,
    rh: string | null | undefined
  ): string {
    const tipoNormalizado = String(tipo || '').trim().toUpperCase();
    const rhNormalizado = String(rh || '').trim();

    if (!tipoNormalizado || !rhNormalizado) {
      return 'N/D';
    }

    return `${tipoNormalizado}${rhNormalizado}`;
  }

  cargarMisEmergencias(): void {
    this.isLoadingMisEmergencias = true;
    this.cdr.detectChanges();

    this.emergenciasService.obtenerMisEmergencias()
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingMisEmergencias = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.misEmergencias = [];
              this.cdr.detectChanges();
              return;
            }

            this.misEmergencias = (res.emergencias || []).map((emergencia) =>
              this.mapearMiEmergencia(emergencia)
            );

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cargando mis emergencias:', err);
            this.misEmergencias = [];
            this.cdr.detectChanges();
          });
        }
      });
  }

  aceptarEmergencia(emergencia: EmergenciaVista): void {
    if (!emergencia.puedeAceptar || emergencia.aceptando) {
      return;
    }

    emergencia.aceptando = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.detectChanges();

    this.emergenciasService.aceptarEmergencia(emergencia.nro_emergencia)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            emergencia.aceptando = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.errorMessage = res?.message || 'No se pudo aceptar la emergencia.';
              this.cdr.detectChanges();
              return;
            }

            this.successMessage = res.message || 'Emergencia aceptada correctamente.';

            this.emergenciasCompatibles = this.emergenciasCompatibles.filter(
              item => item.nro_emergencia !== emergencia.nro_emergencia
            );

            this.emergenciaSeleccionada = null;
            this.vistaSeleccionada = 'MIS_EMERGENCIAS';
            this.limpiarFiltros(false);

            this.cargarEmergenciasCompatibles();
            this.cargarMisEmergencias();

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error aceptando emergencia:', err);
            this.errorMessage = err.error?.detail || 'Error al aceptar la emergencia.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  cambiarVista(vista: VistaEmergencias): void {
    this.vistaSeleccionada = vista;
    this.errorMessage = '';
    this.successMessage = '';
    this.emergenciaSeleccionada = null;
    this.limpiarFiltros(false);
  }

  abrirDetalle(emergencia: EmergenciaVista): void {
    this.emergenciaSeleccionada = emergencia;
    this.errorMessage = '';
    this.successMessage = '';
    this.evidenciasDetalle = [];
    this.errorEvidencias = '';

    this.cargarEvidencias(emergencia.nro_emergencia);

    this.cdr.detectChanges();
  }

  cerrarDetalle(): void {
    this.emergenciaSeleccionada = null;
    this.cdr.detectChanges();
  }

  get isLoading(): boolean {
    return this.vistaSeleccionada === 'COMPATIBLES'
      ? this.isLoadingCompatibles
      : this.isLoadingMisEmergencias;
  }

  get emergenciasBase(): EmergenciaVista[] {
    return this.vistaSeleccionada === 'COMPATIBLES'
      ? this.emergenciasCompatibles
      : this.misEmergencias;
  }

  get emergenciasFiltradas(): EmergenciaVista[] {
    const texto = this.busqueda.trim().toLowerCase();

    return this.emergenciasBase.filter((emergencia) => {
      const coincideTexto =
        !texto ||
        emergencia.hospital.toLowerCase().includes(texto) ||
        emergencia.direccion.toLowerCase().includes(texto) ||
        emergencia.diagnostico.toLowerCase().includes(texto) ||
        emergencia.grupo_receptor.toLowerCase().includes(texto) ||
        emergencia.nombre_estado.toLowerCase().includes(texto) ||
        emergencia.receptor_nombre.toLowerCase().includes(texto) ||
        String(emergencia.receptor_telefono || '').toLowerCase().includes(texto) ||
        String(emergencia.receptor_correo || '').toLowerCase().includes(texto) ||
        String(emergencia.donador_nombre || '').toLowerCase().includes(texto) ||
        String(emergencia.donador_telefono || '').toLowerCase().includes(texto) ||
        String(emergencia.donador_correo || '').toLowerCase().includes(texto) ||
        String(emergencia.nro_emergencia).includes(texto);

      const coincideEstado =
        this.estadoSeleccionado === 'TODOS' ||
        emergencia.estado_normalizado === this.estadoSeleccionado;

      const coincidePrioridad =
        this.prioridadSeleccionada === 'TODAS' ||
        String(emergencia.prioridad).toUpperCase() === this.prioridadSeleccionada;

      return coincideTexto && coincideEstado && coincidePrioridad;
    });
  }

  get totalCompatibles(): number {
    return this.emergenciasCompatibles.length;
  }

  cargarEvidencias(nroEmergencia: number): void {
    this.isLoadingEvidencias = true;
    this.errorEvidencias = '';
    this.cdr.detectChanges();

    this.emergenciasService.obtenerEvidenciasEmergencia(nroEmergencia)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingEvidencias = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.evidenciasDetalle = [];
              this.errorEvidencias = 'No se pudieron cargar las evidencias.';
              this.cdr.detectChanges();
              return;
            }

            this.evidenciasDetalle = res.evidencias || [];
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cargando evidencias:', err);
            this.evidenciasDetalle = [];
            this.errorEvidencias = err.error?.detail || 'Error al cargar evidencias.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  obtenerSrcEvidencia(evidencia: EvidenciaEmergencia): string {
    const archivo = String(evidencia.url_archivo || '').trim();
    const tipo = evidencia.tipo_archivo || 'image/jpeg';

    if (!archivo) {
      return '';
    }

    if (archivo.startsWith('data:')) {
      return archivo;
    }

    if (archivo.startsWith('http://') || archivo.startsWith('https://')) {
      return archivo;
    }

    return `data:${tipo};base64,${archivo}`;
  }

  esImagen(evidencia: EvidenciaEmergencia): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('image/');
  }

  abrirEvidencia(src: string): void {
    this.evidenciaSeleccionada = src;
    this.cdr.detectChanges();
  }

  cerrarEvidencia(): void {
    this.evidenciaSeleccionada = null;
    this.cdr.detectChanges();
  }

  esVideo(evidencia: EvidenciaEmergencia): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('video/');
  }

  trackByEvidencia(index: number, evidencia: EvidenciaEmergencia): number {
    return evidencia.nro_evidencia || index;
  }

  get totalMisEmergencias(): number {
    return this.misEmergencias.length;
  }

  get totalPendientes(): number {
    return this.emergenciasBase.filter(e => e.estado_normalizado === 'BUSCANDO_DONANTES').length;
  }

  get totalProceso(): number {
    return this.emergenciasBase.filter(e => e.estado_normalizado === 'EN_PROCESO').length;
  }

  get totalAtendidas(): number {
    return this.emergenciasBase.filter(e => e.estado_normalizado === 'ATENDIDA').length;
  }

  get totalAlta(): number {
    return this.emergenciasBase.filter(e => String(e.prioridad).toUpperCase() === 'ALTA').length;
  }

  get hayFiltrosActivos(): boolean {
    return (
      this.busqueda.trim() !== '' ||
      this.estadoSeleccionado !== 'TODOS' ||
      this.prioridadSeleccionada !== 'TODAS'
    );
  }

  get tituloVistaActual(): string {
    return this.vistaSeleccionada === 'COMPATIBLES'
      ? 'Emergencias compatibles'
      : 'Mis emergencias';
  }

  get descripcionVistaActual(): string {
    return this.vistaSeleccionada === 'COMPATIBLES'
      ? 'Solicitudes abiertas que coinciden con tu compatibilidad sanguínea.'
      : 'Solicitudes creadas por ti o aceptadas como donante.';
  }

  grupoSanguineo(emergencia: EmergenciaVista): string {
    return emergencia.grupo_receptor || 'N/D';
  }

  textoEstado(estado: EstadoEmergencia | string): string {
    const valor = String(estado || '').toUpperCase();

    const estados: Record<EstadoEmergencia, string> = {
      BUSCANDO_DONANTES: 'Buscando',
      EN_PROCESO: 'En proceso',
      ATENDIDA: 'Atendida',
      CANCELADA: 'Cancelada',
      DESCONOCIDO: 'No definido'
    };

    return estados[valor as EstadoEmergencia] || this.formatearTexto(valor);
  }

  textoRol(rol: string | null): string {
    const valor = String(rol || '').toUpperCase();

    if (valor === 'SOLICITANTE') {
      return 'Solicitante';
    }

    if (valor === 'DONANTE') {
      return 'Donante';
    }

    return 'Sin rol';
  }

  claseEstado(estado: EstadoEmergencia | string): string {
    const valor = String(estado || '').toUpperCase();

    const clases: Record<EstadoEmergencia, string> = {
      BUSCANDO_DONANTES: 'bg-[#FDF2F2] text-[#9B1A1A] border-[#E8BFBF]',
      EN_PROCESO: 'bg-amber-50 text-amber-700 border-amber-200',
      ATENDIDA: 'bg-green-50 text-green-700 border-green-200',
      CANCELADA: 'bg-gray-100 text-gray-600 border-gray-200',
      DESCONOCIDO: 'bg-gray-100 text-gray-600 border-gray-200'
    };

    return clases[valor as EstadoEmergencia] || clases.DESCONOCIDO;
  }

  clasePrioridad(prioridad: PrioridadEmergencia): string {
    const valor = String(prioridad || '').toUpperCase();

    if (valor === 'ALTA') {
      return 'bg-[#9B1A1A] text-white';
    }

    if (valor === 'MEDIA') {
      return 'bg-amber-600 text-white';
    }

    if (valor === 'BAJA') {
      return 'bg-gray-600 text-white';
    }

    return 'bg-gray-500 text-white';
  }

  claseRol(rol: string | null): string {
    const valor = String(rol || '').toUpperCase();

    if (valor === 'SOLICITANTE') {
      return 'bg-[#FDF2F2] text-[#9B1A1A] border-[#E8BFBF]';
    }

    if (valor === 'DONANTE') {
      return 'bg-green-50 text-green-700 border-green-200';
    }

    return 'bg-gray-100 text-gray-600 border-gray-200';
  }

  tieneContactoReceptor(emergencia: EmergenciaVista): boolean {
    return !!emergencia.receptor_telefono || !!emergencia.receptor_correo;
  }

  tieneContactoDonador(emergencia: EmergenciaVista): boolean {
    return !!emergencia.donador_telefono || !!emergencia.donador_correo;
  }

  tieneDonador(emergencia: EmergenciaVista): boolean {
    return !!emergencia.donador_nombre;
  }

  tieneUbicacion(emergencia: EmergenciaVista): boolean {
    return emergencia.latitud !== null && emergencia.longitud !== null;
  }

  limpiarFiltros(limpiarMensajes = true): void {
    this.busqueda = '';
    this.estadoSeleccionado = 'TODOS';
    this.prioridadSeleccionada = 'TODAS';

    if (limpiarMensajes) {
      this.errorMessage = '';
      this.successMessage = '';
    }
  }

  recargar(): void {
    this.cargarDatos();
  }

  irMapa(): void {
    this.router.navigate(['/emergencias/mapa']);
  }

  verEnMapa(emergencia: EmergenciaVista): void {
    this.router.navigate(['/emergencias/mapa'], {
      queryParams: {
        id: emergencia.nro_emergencia
      }
    });
  }

  volverHome(): void {
    this.router.navigate(['/home']);
  }

  trackByEmergencia(index: number, emergencia: EmergenciaVista): number {
    return emergencia.nro_emergencia;
  }

  private mapearEmergenciaCompatible(emergencia: EmergenciaCompatible): EmergenciaVista {
    const fechaHora = this.separarFechaHora(emergencia.fecha_inicio);
    const grupo = this.construirGrupoSanguineo(
      emergencia.sangre_receptor,
      emergencia.rh_receptor
    );

    return {
      nro_emergencia: emergencia.nro_emergencia,
      hospital: emergencia.nombre_hospital || 'Hospital no registrado',
      direccion: emergencia.direccion || 'Dirección no registrada',
      prioridad: String(emergencia.prioridad || 'MEDIA').toUpperCase(),
      diagnostico: emergencia.diagnostico || 'No especificado',
      fecha_inicio: emergencia.fecha_inicio || '',
      fecha: fechaHora.fecha,
      hora: fechaHora.hora,
      latitud: this.convertirNumero(emergencia.latitud),
      longitud: this.convertirNumero(emergencia.longitud),
      grupo_receptor: grupo,
      nombre_estado: 'BUSCANDO_DONANTES',
      estado_normalizado: 'BUSCANDO_DONANTES',
      nro_estado: 1,
      mi_rol: null,
      origen: 'COMPATIBLES',
      puedeAceptar: true,
      aceptando: false,

      receptor_nombre: emergencia.receptor_nombre || 'Paciente reservado',
      receptor_telefono: emergencia.receptor_telefono || null,
      receptor_correo: emergencia.receptor_correo || null,

      donador_nombre: null,
      donador_telefono: null,
      donador_correo: null
    };
  }

  private mapearMiEmergencia(emergencia: MiEmergencia): EmergenciaVista {
    const fechaHora = this.separarFechaHora(emergencia.fecha_inicio);
    const estadoNormalizado = this.normalizarEstado(emergencia.nombre_estado, emergencia.nro_estado);

    const grupoReceptor = this.construirGrupoSanguineo(
      emergencia.receptor_tipo_sangre,
      emergencia.receptor_factor_rh
    );

    return {
      nro_emergencia: emergencia.nro_emergencia,
      hospital: emergencia.nombre_hospital || 'Hospital no registrado',
      direccion: emergencia.direccion || 'Dirección no registrada',
      prioridad: String(emergencia.prioridad || 'MEDIA').toUpperCase(),
      diagnostico: emergencia.diagnostico || 'No especificado',
      fecha_inicio: emergencia.fecha_inicio || '',
      fecha: fechaHora.fecha,
      hora: fechaHora.hora,
      latitud: this.convertirNumero(emergencia.latitud),
      longitud: this.convertirNumero(emergencia.longitud),
      grupo_receptor: grupoReceptor,
      nombre_estado: emergencia.nombre_estado || estadoNormalizado,
      estado_normalizado: estadoNormalizado,
      nro_estado: emergencia.nro_estado ?? null,
      mi_rol: emergencia.mi_rol || null,
      origen: 'MIS_EMERGENCIAS',
      puedeAceptar: false,
      aceptando: false,

      receptor_nombre: emergencia.receptor_nombre || 'Paciente reservado',
      receptor_telefono: emergencia.receptor_telefono || null,
      receptor_correo: emergencia.receptor_correo || null,

      donador_nombre: emergencia.donador_nombre || null,
      donador_telefono: emergencia.donador_telefono || null,
      donador_correo: emergencia.donador_correo || null
    };
  }

  private separarFechaHora(fechaInicio: string | null | undefined): { fecha: string; hora: string } {
    if (!fechaInicio) {
      return {
        fecha: 'No registrada',
        hora: '--:--'
      };
    }

    const partes = fechaInicio.split(' ');

    if (partes.length !== 2) {
      return {
        fecha: this.formatearFecha(fechaInicio),
        hora: '--:--'
      };
    }

    const fecha = this.formatearFecha(partes[0]);
    const horaPartes = partes[1].split(':');

    return {
      fecha,
      hora: horaPartes.length >= 2 ? `${horaPartes[0]}:${horaPartes[1]}` : partes[1]
    };
  }

  private formatearFecha(fecha: string): string {
    const partes = fecha.split('-');

    if (partes.length !== 3) {
      return fecha;
    }

    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  private normalizarEstado(nombreEstado: string | null | undefined, nroEstado: number | null | undefined): EstadoEmergencia {
    if (nroEstado === 1) {
      return 'BUSCANDO_DONANTES';
    }

    if (nroEstado === 2) {
      return 'EN_PROCESO';
    }

    if (nroEstado === 3) {
      return 'ATENDIDA';
    }

    if (nroEstado === 4) {
      return 'CANCELADA';
    }

    const valor = String(nombreEstado || '').trim().toUpperCase();

    if (valor.includes('BUSCANDO') || valor.includes('PENDIENTE') || valor.includes('DONANTE')) {
      return 'BUSCANDO_DONANTES';
    }

    if (valor.includes('PROCESO') || valor.includes('ACEPTADA') || valor.includes('CAMINO')) {
      return 'EN_PROCESO';
    }

    if (valor.includes('ATENDIDA') || valor.includes('FINALIZADA') || valor.includes('COMPLETADA')) {
      return 'ATENDIDA';
    }

    if (valor.includes('CANCELADA') || valor.includes('ANULADA')) {
      return 'CANCELADA';
    }

    return 'DESCONOCIDO';
  }

  private convertirNumero(valor: number | string | null | undefined): number | null {
    if (valor === null || valor === undefined || valor === '') {
      return null;
    }

    const numero = Number(valor);

    return Number.isFinite(numero) ? numero : null;
  }

  private formatearTexto(valor: string): string {
    return valor
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, letra => letra.toUpperCase());
  }
}