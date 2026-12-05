import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  inject
} from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../services/auth';
import {
  BancoSangreItem,
  Hospital,
  HospitalRequest,
  HospitalesService
} from '../../services/hospitales';
import {
  CoordenadasSeleccionadas,
  MapaUbicacionesComponent
} from '../../shared/components/mapa-ubicaciones/mapa-ubicaciones';

type ModoFormulario = 'CREAR' | 'EDITAR';

@Component({
  selector: 'app-hospitales',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MapaUbicacionesComponent
  ],
  templateUrl: './hospitales.html'
})
export class HospitalesComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private authService = inject(AuthService);
  private hospitalesService = inject(HospitalesService);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  @ViewChild('formularioHospital')
  formularioHospital?: ElementRef<HTMLElement>;

  hospitales: Hospital[] = [];
  hospitalBancoActivo: Hospital | null = null;
  bancoItems: BancoSangreItem[] = [];

  busqueda = '';
  rolUsuario = '';

  isLoading = false;
  isLoadingBanco = false;
  isSaving = false;
  isDeleting = false;
  isAjustandoStock = false;

  errorMessage = '';
  successMessage = '';

  mostrarFormulario = false;
  mostrarMapaFormulario = false;
  mostrarModalAjuste = false;

  modoFormulario: ModoFormulario = 'CREAR';
  hospitalSeleccionado: Hospital | null = null;
  itemAjuste: BancoSangreItem | null = null;
  deltaLitros = 0.45;

  hospitalForm: FormGroup = this.fb.group({
    nombre_hospital: ['', [Validators.required, Validators.minLength(3)]],
    direccion: ['', [Validators.required, Validators.minLength(5)]],
    latitud: ['', [Validators.required, Validators.min(-90), Validators.max(90)]],
    longitud: ['', [Validators.required, Validators.min(-180), Validators.max(180)]]
  });

  private mapTimer: ReturnType<typeof setTimeout> | null = null;
  private scrollTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  //FUNCION ENCARGADA DE INICIALIZAR EL ROL DEL USUARIO Y CARGAR LOS HOSPITALES
  ngOnInit(): void {
    this.rolUsuario = this.authService.getRol();
    this.cargarHospitales();
  }

  //FUNCION ENCARGADA DE LIMPIAR TIMERS PENDIENTES AL DESTRUIR EL COMPONENTE
  ngOnDestroy(): void {
    if (this.mapTimer !== null) clearTimeout(this.mapTimer);
    if (this.scrollTimer !== null) clearTimeout(this.scrollTimer);
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
  }

  //FUNCION ENCARGADA DE CARGAR HOSPITALES Y SELECCIONAR UNO PARA SU BANCO DE SANGRE
  cargarHospitales(limpiarMensajes: boolean = true): void {
    this.isLoading = true;

    if (limpiarMensajes) {
      this.errorMessage = '';
      this.successMessage = '';
    }

    this.cdr.detectChanges();

    this.hospitalesService
      .obtenerHospitales()
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res.success) {
              this.errorMessage = res.message || 'No se pudieron cargar los hospitales.';
              this.cdr.detectChanges();
              return;
            }

            this.hospitales = [...(res.hospitales || [])];

            if (this.hospitales.length > 0) {
              const coincidencia = this.hospitalBancoActivo
                ? this.hospitales.find((h) => h.nro_hospital === this.hospitalBancoActivo?.nro_hospital)
                : null;
              this.verBancoSangre(coincidencia || this.hospitales[0]);
            } else {
              this.hospitalBancoActivo = null;
              this.bancoItems = [];
            }

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.errorMessage = err?.error?.detail || 'Error al cargar los hospitales.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  //FUNCION ENCARGADA DE CONSULTAR EL BANCO DE SANGRE DE UN HOSPITAL
  verBancoSangre(hospital: Hospital): void {
    this.hospitalBancoActivo = hospital;
    this.isLoadingBanco = true;
    this.cdr.detectChanges();

    this.hospitalesService
      .obtenerBancoHospital(hospital.nro_hospital)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingBanco = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            this.bancoItems = res?.banco || [];
            this.cdr.detectChanges();
          });
        },
        error: () => {
          this.ngZone.run(() => {
            this.bancoItems = [];
            this.cdr.detectChanges();
          });
        }
      });
  }

  //FUNCION ENCARGADA DE ABRIR EL MODAL PARA AJUSTAR LITROS DE UN GRUPO SANGUINEO
  abrirAjusteStock(item: BancoSangreItem): void {
    if (!this.esAdministrador) return;
    this.itemAjuste = item;
    this.deltaLitros = 0.45;
    this.mostrarModalAjuste = true;
    this.cdr.detectChanges();
  }

  //FUNCION ENCARGADA DE GUARDAR EL AJUSTE DE LITROS EN EL BANCO SANGUINEO
  confirmarAjusteStock(): void {
    if (!this.esAdministrador || !this.hospitalBancoActivo || !this.itemAjuste) return;

    const delta = Number(this.deltaLitros);
    if (!delta || delta === 0) {
      this.errorMessage = 'Ingresa una variación distinta de 0 (positiva para sumar, negativa para descontar).';
      this.cdr.detectChanges();
      return;
    }

    this.isAjustandoStock = true;
    this.errorMessage = '';
    this.cdr.detectChanges();

    this.hospitalesService
      .ajustarBancoHospital(this.hospitalBancoActivo.nro_hospital, {
        id_sangre: this.itemAjuste.id_sangre,
        delta_lts: delta
      })
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isAjustandoStock = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            this.mostrarModalAjuste = false;
            this.successMessage = res?.message || 'Stock del banco sanguíneo actualizado.';
            if (this.hospitalBancoActivo) {
              this.verBancoSangre(this.hospitalBancoActivo);
            }
            this.limpiarMensajeExito();
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.errorMessage = err?.error?.detail || 'No se pudo actualizar el inventario.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  get esAdministrador(): boolean {
    return this.rolUsuario === 'ADMINISTRADOR';
  }

  get hospitalesFiltrados(): Hospital[] {
    const texto = this.busqueda.trim().toLowerCase();
    if (!texto) return this.hospitales;

    return this.hospitales.filter(
      (hospital) =>
        String(hospital.nro_hospital || '').includes(texto) ||
        String(hospital.nombre_hospital || '').toLowerCase().includes(texto) ||
        String(hospital.direccion || '').toLowerCase().includes(texto) ||
        String(hospital.latitud || '').includes(texto) ||
        String(hospital.longitud || '').includes(texto)
    );
  }

  get totalHospitales(): number {
    return this.hospitales.length;
  }

  get totalLitrosBancoActivo(): number {
    const total = this.bancoItems.reduce(
      (acc, item) => acc + (Number(item.cant_lts_disponible) || 0),
      0
    );
    return Number(total.toFixed(2));
  }

  get formularioTitulo(): string {
    return this.modoFormulario === 'CREAR' ? 'Registrar hospital' : 'Editar hospital';
  }

  get formularioDescripcion(): string {
    return this.modoFormulario === 'CREAR'
      ? 'Completa los datos básicos y selecciona la ubicación en el mapa.'
      : 'Actualiza los datos del hospital y ajusta su ubicación si corresponde.';
  }

  get textoBotonGuardar(): string {
    return this.modoFormulario === 'CREAR' ? 'Guardar hospital' : 'Actualizar hospital';
  }

  get coordenadasFormularioValidas(): boolean {
    const lat = Number(this.latitud.value);
    const lng = Number(this.longitud.value);

    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180 &&
      !(lat === 0 && lng === 0)
    );
  }

  get coordenadasFormularioTexto(): string {
    if (!this.coordenadasFormularioValidas) {
      return 'Selecciona una ubicación en el mapa.';
    }
    return `${this.latitud.value}, ${this.longitud.value}`;
  }

  //FUNCION ENCARGADA DE ABRIR EL FORMULARIO PARA CREAR UN HOSPITAL
  abrirCrear(): void {
    if (!this.esAdministrador) return;

    this.modoFormulario = 'CREAR';
    this.hospitalSeleccionado = null;
    this.mostrarFormulario = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.hospitalForm.reset({
      nombre_hospital: '',
      direccion: '',
      latitud: '',
      longitud: ''
    });

    this.reiniciarMapaFormulario();
    this.enfocarFormulario();
    this.cdr.detectChanges();
  }

  //FUNCION ENCARGADA DE ABRIR EL FORMULARIO PARA EDITAR UN HOSPITAL EXISTENTE
  abrirEditar(hospital: Hospital): void {
    if (!this.esAdministrador) return;

    this.modoFormulario = 'EDITAR';
    this.hospitalSeleccionado = hospital;
    this.mostrarFormulario = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.hospitalForm.patchValue({
      nombre_hospital: hospital.nombre_hospital || '',
      direccion: hospital.direccion || '',
      latitud: hospital.latitud,
      longitud: hospital.longitud
    });

    this.reiniciarMapaFormulario();
    this.enfocarFormulario();
    this.cdr.detectChanges();
  }

  //FUNCION ENCARGADA DE CERRAR Y REINICIAR EL FORMULARIO DE HOSPITAL
  cancelarFormulario(): void {
    this.mostrarFormulario = false;
    this.mostrarMapaFormulario = false;
    this.hospitalSeleccionado = null;
    this.hospitalForm.reset();
    this.errorMessage = '';
    this.cdr.detectChanges();
  }

  //FUNCION ENCARGADA DE SINCRONIZAR COORDENADAS EMITIDAS POR EL MAPA
  actualizarCoordenadasDesdeMapa(coords: CoordenadasSeleccionadas): void {
    if (!coords || coords.latitud === 0 || coords.longitud === 0) return;

    this.hospitalForm.patchValue({
      latitud: coords.latitud,
      longitud: coords.longitud
    });

    this.latitud.markAsTouched();
    this.longitud.markAsTouched();
    this.cdr.detectChanges();
  }

  //FUNCION ENCARGADA DE VALIDAR Y GUARDAR CREACION O EDICION DE HOSPITAL
  guardarHospital(): void {
    if (!this.esAdministrador) {
      this.errorMessage = 'No tienes permisos para realizar esta acción.';
      this.cdr.detectChanges();
      return;
    }

    if (this.hospitalForm.invalid) {
      this.hospitalForm.markAllAsTouched();
      this.errorMessage = 'Completa los datos requeridos antes de guardar.';
      this.cdr.detectChanges();
      return;
    }

    const raw = this.hospitalForm.value;
    const payload: HospitalRequest = {
      nombre_hospital: String(raw.nombre_hospital || '').trim(),
      direccion: String(raw.direccion || '').trim(),
      latitud: Number(raw.latitud),
      longitud: Number(raw.longitud)
    };

    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.detectChanges();

    if (this.modoFormulario === 'CREAR') {
      this.crearHospital(payload);
      return;
    }

    this.actualizarHospital(payload);
  }

  //FUNCION ENCARGADA DE ENVIAR EL REGISTRO DE UN NUEVO HOSPITAL
  private crearHospital(payload: HospitalRequest): void {
    this.hospitalesService
      .crearHospital(payload)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isSaving = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res.success) {
              this.errorMessage = res.message || 'No se pudo registrar el hospital.';
              this.cdr.detectChanges();
              return;
            }

            this.successMessage = res.message || 'Hospital registrado correctamente.';
            this.mostrarFormulario = false;
            this.mostrarMapaFormulario = false;
            this.hospitalSeleccionado = null;

            this.hospitalForm.reset({
              nombre_hospital: '',
              direccion: '',
              latitud: '',
              longitud: ''
            });

            this.cargarHospitales(false);
            this.limpiarMensajeExito();
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.errorMessage = err?.error?.detail || 'Error al registrar el hospital.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  //FUNCION ENCARGADA DE ENVIAR LA ACTUALIZACION DE UN HOSPITAL EXISTENTE
  private actualizarHospital(payload: HospitalRequest): void {
    if (!this.hospitalSeleccionado) {
      this.errorMessage = 'No hay hospital seleccionado para actualizar.';
      this.isSaving = false;
      this.cdr.detectChanges();
      return;
    }

    const nroHospital = this.hospitalSeleccionado.nro_hospital;

    this.hospitalesService
      .actualizarHospital(nroHospital, payload)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isSaving = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res.success) {
              this.errorMessage = res.message || 'No se pudo actualizar el hospital.';
              this.cdr.detectChanges();
              return;
            }

            this.hospitales = this.hospitales.map((hospital) =>
              hospital.nro_hospital === nroHospital
                ? {
                    ...hospital,
                    nombre_hospital: payload.nombre_hospital,
                    direccion: payload.direccion,
                    latitud: payload.latitud,
                    longitud: payload.longitud
                  }
                : hospital
            );

            if (this.hospitalBancoActivo?.nro_hospital === nroHospital) {
              this.hospitalBancoActivo = {
                ...this.hospitalBancoActivo,
                nombre_hospital: payload.nombre_hospital,
                direccion: payload.direccion,
                latitud: payload.latitud,
                longitud: payload.longitud
              };
            }

            this.successMessage = res.message || 'Hospital actualizado correctamente.';
            this.mostrarFormulario = false;
            this.mostrarMapaFormulario = false;
            this.hospitalSeleccionado = null;

            this.hospitalForm.reset({
              nombre_hospital: '',
              direccion: '',
              latitud: '',
              longitud: ''
            });

            this.limpiarMensajeExito();
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.errorMessage = err?.error?.detail || 'Error al actualizar el hospital.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  //FUNCION ENCARGADA DE CONFIRMAR Y ELIMINAR UN HOSPITAL
  eliminarHospital(hospital: Hospital): void {
    if (!this.esAdministrador) {
      this.errorMessage = 'No tienes permisos para eliminar hospitales.';
      this.cdr.detectChanges();
      return;
    }

    const confirmado = confirm(
      `¿Seguro que deseas eliminar el hospital "${hospital.nombre_hospital}"?`
    );
    if (!confirmado) return;

    this.isDeleting = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.detectChanges();

    this.hospitalesService
      .eliminarHospital(hospital.nro_hospital)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isDeleting = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res.success) {
              this.errorMessage = res.message || 'No se pudo eliminar el hospital.';
              this.cdr.detectChanges();
              return;
            }

            this.hospitales = this.hospitales.filter(
              (item) => item.nro_hospital !== hospital.nro_hospital
            );

            if (this.hospitalSeleccionado?.nro_hospital === hospital.nro_hospital) {
              this.cancelarFormulario();
            }

            if (this.hospitalBancoActivo?.nro_hospital === hospital.nro_hospital) {
              this.hospitalBancoActivo = this.hospitales[0] || null;
              if (this.hospitalBancoActivo) {
                this.verBancoSangre(this.hospitalBancoActivo);
              } else {
                this.bancoItems = [];
              }
            }

            this.successMessage = res.message || 'Hospital eliminado correctamente.';
            this.limpiarMensajeExito();
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.errorMessage = err?.error?.detail || 'Error al eliminar el hospital.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  //FUNCION ENCARGADA DE LIMPIAR EL FILTRO DE BUSQUEDA
  limpiarBusqueda(): void {
    this.busqueda = '';
    this.cdr.detectChanges();
  }

  //FUNCION ENCARGADA DE VOLVER A LA PANTALLA PRINCIPAL
  volverHome(): void {
    this.router.navigate(['/home']);
  }

  //FUNCION ENCARGADA DE ABRIR LA UBICACION DEL HOSPITAL EN GOOGLE MAPS
  abrirMapaHospital(hospital: Hospital): void {
    const lat = Number(hospital.latitud);
    const lng = Number(hospital.longitud);

    if (isNaN(lat) || isNaN(lng)) {
      this.errorMessage = 'El hospital no tiene coordenadas válidas.';
      this.cdr.detectChanges();
      return;
    }

    window.open(`https://www.google.com/maps?q=${lat},${lng}`, '_blank');
  }

  //FUNCION ENCARGADA DE COPIAR LAS COORDENADAS DEL HOSPITAL AL PORTAPAPELES
  copiarCoordenadas(hospital: Hospital): void {
    const texto = `${hospital.latitud}, ${hospital.longitud}`;

    if (!navigator?.clipboard) {
      this.successMessage = texto;
      this.cdr.detectChanges();
      return;
    }

    navigator.clipboard.writeText(texto).then(() => {
      this.ngZone.run(() => {
        this.successMessage = 'Coordenadas copiadas.';
        this.limpiarMensajeExito();
        this.cdr.detectChanges();
      });
    });
  }

  //FUNCION ENCARGADA DE FORMATEAR FECHAS DE REGISTRO A DD/MM/AAAA HH:MM
  formatearFecha(fecha: string | null | undefined): string {
    if (!fecha) return 'Sin fecha';

    const sinMilisegundos = fecha.split('.')[0];
    const partes = sinMilisegundos.split(' ');
    if (partes.length !== 2) return fecha;

    const fechaPartes = partes[0].split('-');
    const horaPartes = partes[1].split(':');
    if (fechaPartes.length !== 3 || horaPartes.length < 2) return fecha;

    return `${fechaPartes[2]}/${fechaPartes[1]}/${fechaPartes[0]} ${horaPartes[0]}:${horaPartes[1]}`;
  }

  //FUNCION ENCARGADA DE IDENTIFICAR UN HOSPITAL EN *NGFOR
  trackByHospital(index: number, hospital: Hospital): number {
    return hospital.nro_hospital || index;
  }

  get nombreHospital() {
    return this.hospitalForm.controls['nombre_hospital'];
  }

  get direccion() {
    return this.hospitalForm.controls['direccion'];
  }

  get latitud() {
    return this.hospitalForm.controls['latitud'];
  }

  get longitud() {
    return this.hospitalForm.controls['longitud'];
  }

  //FUNCION ENCARGADA DE REFRESCAR EL COMPONENTE DE MAPA DEL FORMULARIO
  private reiniciarMapaFormulario(): void {
    this.mostrarMapaFormulario = false;
    this.cdr.detectChanges();

    this.mapTimer = setTimeout(() => {
      this.ngZone.run(() => {
        this.mostrarMapaFormulario = true;
        this.cdr.detectChanges();
      });
    }, 0);
  }

  //FUNCION ENCARGADA DE DESPLAZAR LA VISTA HACIA EL FORMULARIO ACTIVO
  private enfocarFormulario(): void {
    this.scrollTimer = setTimeout(() => {
      this.formularioHospital?.nativeElement.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }, 120);
  }

  //FUNCION ENCARGADA DE OCULTAR AUTOMATICAMENTE EL MENSAJE DE EXITO
  private limpiarMensajeExito(): void {
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.ngZone.run(() => {
        this.successMessage = '';
        this.cdr.detectChanges();
      });
    }, 3000);
  }
}