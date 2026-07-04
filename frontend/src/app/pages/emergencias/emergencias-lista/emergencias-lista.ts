import { CommonModule } from '@angular/common';
import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectorRef,
  NgZone,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  EmergenciasService,
  EmergenciaCompatible,
  MiEmergencia
} from '../../../services/emergencias';

import { AuthService } from '../../../services/auth';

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
  fecha_aceptacion: string | null;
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

interface EvidenciaEmergenciaVista {
  nro_evidencia?: number;
  tipo_archivo: string;
  url_archivo: string;
  nro_emergencia?: number;
}

interface EvidenciaSeleccionada {
  src: string;
  tipo_archivo: string;
}

interface CooldownDonacion {
  en_cooldown: boolean;
  ultima_donacion: string | null;
  fecha_habilitacion: string | null;
  segundos_restantes?: number;
}

@Component({
  selector: 'app-emergencias-lista',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './emergencias-lista.html'
})
export class EmergenciasListaComponent implements OnInit, OnDestroy {
  private emergenciasService = inject(EmergenciasService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  vistaSeleccionada: VistaEmergencias = 'COMPATIBLES';

  busqueda = '';
  estadoSeleccionado = 'TODOS';
  prioridadSeleccionada = 'TODAS';

  isLoadingCompatibles = false;
  isLoadingMisEmergencias = false;
  isLoadingEvidencias = false;
  isLoadingCooldown = false;
  isProcesandoAccion = false;

  errorMessage = '';
  successMessage = '';
  errorEvidencias = '';
  errorCooldown = '';

  miSangre = '';
  rolUsuario = '';

  cantidadLts: number | null = 0.45;
  readonly DONACION_MIN_LTS = 0.10;
  readonly DONACION_MAX_LTS = 0.45;

  emergenciasCompatibles: EmergenciaVista[] = [];
  misEmergencias: EmergenciaVista[] = [];

  emergenciaSeleccionada: EmergenciaVista | null = null;

  evidenciasDetalle: EvidenciaEmergenciaVista[] = [];
  evidenciaSeleccionada: EvidenciaSeleccionada | null = null;

  cooldownDonacion: CooldownDonacion | null = null;
  cooldownSegundosRestantes = 0;

  private cooldownInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.cargarRolUsuario();
    this.cargarDatos();
    this.cargarCooldownDonacion();
  }

  ngOnDestroy(): void {
    this.detenerRelojCooldown();
  }

  cargarDatos(): void {
    this.errorMessage = '';
    this.successMessage = '';

    this.cargarEmergenciasCompatibles();
    this.cargarMisEmergencias();
  }

  cargarCooldownDonacion(): void {
    this.isLoadingCooldown = true;
    this.errorCooldown = '';
    this.cdr.detectChanges();

    this.emergenciasService.obtenerCooldownDonacion()
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingCooldown = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res: any) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.cooldownDonacion = null;
              this.cooldownSegundosRestantes = 0;
              this.errorCooldown = 'No se pudo consultar tu estado de donación.';
              this.detenerRelojCooldown();
              this.cdr.detectChanges();
              return;
            }

            this.cooldownDonacion = res.cooldown || null;
            this.cooldownSegundosRestantes = this.calcularSegundosRestantes(this.cooldownDonacion);

            if (this.cooldownActivo) {
              this.iniciarRelojCooldown();
            } else {
              this.detenerRelojCooldown();
            }

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cargando cooldown:', err);
            this.cooldownDonacion = null;
            this.cooldownSegundosRestantes = 0;
            this.errorCooldown = err.error?.detail || 'Error al consultar tu cooldown de donación.';
            this.detenerRelojCooldown();
            this.cdr.detectChanges();
          });
        }
      });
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

    if (this.cooldownActivo) {
      this.errorMessage = `No puedes aceptar una emergencia todavía. Podrás volver a donar en ${this.tiempoCooldownTexto}.`;
      this.successMessage = '';
      this.cdr.detectChanges();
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
            this.cargarCooldownDonacion();

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error aceptando emergencia:', err);
            this.errorMessage = err.error?.detail || 'Error al aceptar la emergencia.';
            this.cargarCooldownDonacion();
            this.cdr.detectChanges();
          });
        }
      });
  }

  cancelarEmergenciaAccion(emergencia: EmergenciaVista): void {
    if (!this.puedeCancelar(emergencia) || this.isProcesandoAccion) {
      return;
    }

    const confirmar = window.confirm('¿Seguro que deseas cancelar esta emergencia?');

    if (!confirmar) {
      return;
    }

    this.isProcesandoAccion = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.detectChanges();

    this.emergenciasService.cancelarEmergencia(emergencia.nro_emergencia)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isProcesandoAccion = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.errorMessage = res?.message || 'No se pudo cancelar la emergencia.';
              this.cdr.detectChanges();
              return;
            }

            this.successMessage = res.message || 'Emergencia cancelada correctamente.';
            this.emergenciaSeleccionada = null;
            this.cargarDatos();
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cancelando emergencia:', err);
            this.errorMessage = err.error?.detail || 'Error al cancelar emergencia.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  completarEmergenciaAccion(emergencia: EmergenciaVista): void {
    if (!this.puedeCompletar(emergencia) || this.isProcesandoAccion) {
      return;
    }

    const cantidad = Number(this.cantidadLts);

    if (!cantidad || cantidad <= 0) {
      this.errorMessage = 'Ingresa una cantidad válida de litros extraídos.';
      this.cdr.detectChanges();
      return;
    }

    if (cantidad < this.DONACION_MIN_LTS) {
      this.errorMessage = `La cantidad mínima registrada debe ser ${this.DONACION_MIN_LTS} L.`;
      this.cdr.detectChanges();
      return;
    }

    if (cantidad > this.DONACION_MAX_LTS) {
      this.errorMessage = `La cantidad máxima permitida por donación es ${this.DONACION_MAX_LTS} L (450 ml).`;
      this.cdr.detectChanges();
      return;
    }

    const confirmar = window.confirm(`¿Confirmar donación de ${cantidad} litros?`);

    if (!confirmar) {
      return;
    }

    this.isProcesandoAccion = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.detectChanges();

    this.emergenciasService.completarEmergencia(emergencia.nro_emergencia, {
      cantidad_lts: cantidad
    })
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isProcesandoAccion = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.errorMessage = res?.message || 'No se pudo completar la donación.';
              this.cdr.detectChanges();
              return;
            }

            this.successMessage = res.message || 'Donación completada correctamente.';
            this.emergenciaSeleccionada = null;

            this.cargarDatos();
            this.cargarCooldownDonacion();

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error completando emergencia:', err);
            this.errorMessage = err.error?.detail || 'Error al completar donación.';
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
    this.errorEvidencias = '';
    this.evidenciasDetalle = [];
    this.evidenciaSeleccionada = null;
    this.cantidadLts = 0.45;

    this.cargarEvidencias(emergencia.nro_emergencia);

    this.cdr.detectChanges();
  }

  cerrarDetalle(): void {
    this.emergenciaSeleccionada = null;
    this.evidenciasDetalle = [];
    this.errorEvidencias = '';
    this.evidenciaSeleccionada = null;
    this.cdr.detectChanges();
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
        next: (res: any) => {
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

  abrirEvidencia(evidencia: EvidenciaEmergenciaVista): void {
    const src = this.obtenerSrcEvidencia(evidencia);

    if (!src) {
      return;
    }

    this.evidenciaSeleccionada = {
      src,
      tipo_archivo: evidencia.tipo_archivo || 'image/jpeg'
    };

    this.cdr.detectChanges();
  }

  cerrarEvidencia(): void {
    this.evidenciaSeleccionada = null;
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

  get cooldownActivo(): boolean {
    return !!this.cooldownDonacion?.en_cooldown && this.cooldownSegundosRestantes > 0;
  }

  get puedeDonarAhora(): boolean {
    return !this.cooldownActivo && !this.isLoadingCooldown;
  }

  get tiempoCooldownTexto(): string {
    return this.formatearTiempoSegundos(this.cooldownSegundosRestantes);
  }

  get fechaHabilitacionTexto(): string {
    return this.formatearFechaCooldown(this.cooldownDonacion?.fecha_habilitacion || null);
  }

  get ultimaDonacionTexto(): string {
    return this.formatearFechaCooldown(this.cooldownDonacion?.ultima_donacion || null);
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

    if (valor === 'SOLICITANTE') return 'Solicitante';
    if (valor === 'DONANTE') return 'Donante';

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

    if (valor === 'ALTA') return 'bg-[#9B1A1A] text-white';
    if (valor === 'MEDIA') return 'bg-amber-600 text-white';
    if (valor === 'BAJA') return 'bg-gray-600 text-white';

    return 'bg-gray-500 text-white';
  }

  claseRol(rol: string | null): string {
    const valor = String(rol || '').toUpperCase();

    if (valor === 'SOLICITANTE') return 'bg-[#FDF2F2] text-[#9B1A1A] border-[#E8BFBF]';
    if (valor === 'DONANTE') return 'bg-green-50 text-green-700 border-green-200';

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

  puedeCancelar(emergencia: EmergenciaVista): boolean {
    const rol = String(emergencia.mi_rol || '').toUpperCase();

    return (
      rol === 'SOLICITANTE' &&
      ['BUSCANDO_DONANTES', 'EN_PROCESO'].includes(emergencia.estado_normalizado)
    );
  }

  puedeCompletar(emergencia: EmergenciaVista): boolean {
    const rolesPermitidos = ['ADMINISTRADOR', 'HOSPITAL', 'OPERADOR'];

    return (
      rolesPermitidos.includes(this.rolUsuario) &&
      emergencia.estado_normalizado === 'EN_PROCESO'
    );
  }

  esImagen(evidencia: EvidenciaEmergenciaVista): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('image/');
  }

  esVideo(evidencia: EvidenciaEmergenciaVista): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('video/');
  }

  esImagenModal(evidencia: EvidenciaSeleccionada): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('image/');
  }

  esVideoModal(evidencia: EvidenciaSeleccionada): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('video/');
  }

  obtenerSrcEvidencia(evidencia: EvidenciaEmergenciaVista): string {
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
    this.cargarCooldownDonacion();
  }

  registrarEmergencia(): void {
    this.router.navigate(['/emergencias/registrar']);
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

  trackByEvidencia(index: number, evidencia: EvidenciaEmergenciaVista): number {
    return evidencia.nro_evidencia || index;
  }

  private cargarRolUsuario(): void {
    const usuario: any = this.authService.getUser();

    this.rolUsuario = String(
      usuario?.nombre_rol ||
      usuario?.rol ||
      usuario?.role ||
      ''
    ).trim().toUpperCase();
  }

  private iniciarRelojCooldown(): void {
    this.detenerRelojCooldown();

    if (!this.cooldownActivo) {
      return;
    }

    this.cooldownInterval = setInterval(() => {
      this.ngZone.run(() => {
        this.cooldownSegundosRestantes = Math.max(0, this.cooldownSegundosRestantes - 1);

        if (this.cooldownSegundosRestantes <= 0) {
          if (this.cooldownDonacion) {
            this.cooldownDonacion.en_cooldown = false;
          }

          this.detenerRelojCooldown();
        }

        this.cdr.detectChanges();
      });
    }, 1000);
  }

  private detenerRelojCooldown(): void {
    if (this.cooldownInterval) {
      clearInterval(this.cooldownInterval);
      this.cooldownInterval = null;
    }
  }

  private calcularSegundosRestantes(cooldown: CooldownDonacion | null): number {
    if (!cooldown || cooldown.en_cooldown !== true) {
      return 0;
    }

    const segundosBackend = Number(cooldown.segundos_restantes || 0);

    if (Number.isFinite(segundosBackend) && segundosBackend > 0) {
      return Math.floor(segundosBackend);
    }

    if (!cooldown.fecha_habilitacion) {
      return 0;
    }

    const fechaNormalizada = String(cooldown.fecha_habilitacion).replace(' ', 'T');
    const fechaObjetivo = new Date(fechaNormalizada).getTime();

    if (!Number.isFinite(fechaObjetivo)) {
      return 0;
    }

    return Math.max(0, Math.floor((fechaObjetivo - Date.now()) / 1000));
  }

  private formatearTiempoSegundos(totalSegundos: number): string {
    const total = Math.max(0, Math.floor(Number(totalSegundos || 0)));

    const dias = Math.floor(total / 86400);
    const horas = Math.floor((total % 86400) / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    const segundos = total % 60;

    const d = String(dias).padStart(2, '0');
    const h = String(horas).padStart(2, '0');
    const m = String(minutos).padStart(2, '0');
    const s = String(segundos).padStart(2, '0');

    return `${d}d ${h}h ${m}m ${s}s`;
  }

  private formatearFechaCooldown(fecha: string | null): string {
    if (!fecha) {
      return 'No registrada';
    }

    const fechaNormalizada = String(fecha).replace(' ', 'T');
    const date = new Date(fechaNormalizada);

    if (Number.isNaN(date.getTime())) {
      return fecha;
    }

    const dia = String(date.getDate()).padStart(2, '0');
    const mes = String(date.getMonth() + 1).padStart(2, '0');
    const anio = date.getFullYear();
    const hora = String(date.getHours()).padStart(2, '0');
    const minuto = String(date.getMinutes()).padStart(2, '0');

    return `${dia}/${mes}/${anio} ${hora}:${minuto}`;
  }

  private mapearEmergenciaCompatible(emergencia: EmergenciaCompatible): EmergenciaVista {
    const fechaHora = this.separarFechaHora(emergencia.fecha_inicio);

    const grupo = this.construirGrupoSanguineo(
      (emergencia as any).sangre_receptor,
      (emergencia as any).rh_receptor
    );

    return {
      nro_emergencia: emergencia.nro_emergencia,
      hospital: emergencia.nombre_hospital || 'Hospital no registrado',
      direccion: emergencia.direccion || 'Dirección no registrada',
      prioridad: String(emergencia.prioridad || 'MEDIA').toUpperCase(),
      diagnostico: emergencia.diagnostico || 'No especificado',
      fecha_inicio: emergencia.fecha_inicio || '',
      fecha_aceptacion: null,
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

      receptor_nombre: (emergencia as any).receptor_nombre || 'Paciente reservado',
      receptor_telefono: (emergencia as any).receptor_telefono || null,
      receptor_correo: (emergencia as any).receptor_correo || null,

      donador_nombre: null,
      donador_telefono: null,
      donador_correo: null
    };
  }

  private mapearMiEmergencia(emergencia: MiEmergencia): EmergenciaVista {
    const e: any = emergencia;

    const fechaHora = this.separarFechaHora(e.fecha_inicio);
    const estadoNormalizado = this.normalizarEstado(e.nombre_estado, e.nro_estado);

    const grupoReceptor = this.construirGrupoSanguineo(
      e.receptor_tipo_sangre,
      e.receptor_factor_rh
    );

    return {
      nro_emergencia: e.nro_emergencia,
      hospital: e.nombre_hospital || 'Hospital no registrado',
      direccion: e.direccion || 'Dirección no registrada',
      prioridad: String(e.prioridad || 'MEDIA').toUpperCase(),
      diagnostico: e.diagnostico || 'No especificado',
      fecha_inicio: e.fecha_inicio || '',
      fecha_aceptacion: e.fecha_aceptacion || null,
      fecha: fechaHora.fecha,
      hora: fechaHora.hora,
      latitud: this.convertirNumero(e.latitud),
      longitud: this.convertirNumero(e.longitud),
      grupo_receptor: grupoReceptor,
      nombre_estado: e.nombre_estado || estadoNormalizado,
      estado_normalizado: estadoNormalizado,
      nro_estado: e.nro_estado ?? null,
      mi_rol: e.mi_rol || null,
      origen: 'MIS_EMERGENCIAS',
      puedeAceptar: false,
      aceptando: false,

      receptor_nombre: e.receptor_nombre || 'Paciente reservado',
      receptor_telefono: e.receptor_telefono || null,
      receptor_correo: e.receptor_correo || null,

      donador_nombre: e.donador_nombre || null,
      donador_telefono: e.donador_telefono || null,
      donador_correo: e.donador_correo || null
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
    if (nroEstado === 1) return 'BUSCANDO_DONANTES';
    if (nroEstado === 2) return 'EN_PROCESO';
    if (nroEstado === 3) return 'ATENDIDA';
    if (nroEstado === 4) return 'CANCELADA';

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