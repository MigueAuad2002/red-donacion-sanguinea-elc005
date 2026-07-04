import { CommonModule } from '@angular/common';
import {
  Component,
  ChangeDetectorRef,
  NgZone,
  OnInit,
  inject,
  ViewChild,
  ElementRef
} from '@angular/core';
import {
  ReactiveFormsModule,
  UntypedFormBuilder,
  UntypedFormGroup,
  Validators
} from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  EmergenciasService,
  CrearEmergenciaRequest
} from '../../../services/emergencias';

import {
  Hospital,
  HospitalesService
} from '../../../services/hospitales';

import { MapaUbicacionesComponent } from '../../../shared/components/mapa-ubicaciones/mapa-ubicaciones';

type PrioridadEmergencia = 'ALTA' | 'MEDIA' | 'BAJA';

interface EvidenciaPreview {
  nombre: string;
  tipo_archivo: string;
  peso_kb: number;
  preview: string;
  base64: string;
}

@Component({
  selector: 'app-emergencias-registrar',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MapaUbicacionesComponent
  ],
  templateUrl: './emergencias-registrar.html'
})
export class EmergenciasRegistrarComponent implements OnInit {
  private fb = inject(UntypedFormBuilder);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  private emergenciasService = inject(EmergenciasService);
  private hospitalesService = inject(HospitalesService);

  form: UntypedFormGroup = this.fb.group({
    nro_hospital: [null, [Validators.required]],
    prioridad: ['MEDIA', [Validators.required]],
    diagnostico: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(500)]],
    latitud: [null, [Validators.required]],
    longitud: [null, [Validators.required]]
  });

  hospitales: Hospital[] = [];
  hospitalSeleccionado: Hospital | null = null;

  prioridades: PrioridadEmergencia[] = ['ALTA', 'MEDIA', 'BAJA'];

  evidencias: EvidenciaPreview[] = [];

  isLoadingHospitales = false;
  isSubmitting = false;
  isObteniendoUbicacion = false;

  errorMessage = '';
  successMessage = '';

  mostrarMapa = true;

  @ViewChild('cameraVideo') cameraVideo?: ElementRef<HTMLVideoElement>;

  camaraAbierta = false;
  modoCamara: 'FOTO' | 'VIDEO' = 'FOTO';
  isCamaraCargando = false;
  isGrabandoVideo = false;

  private cameraStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private videoChunks: Blob[] = [];

  ngOnInit(): void {
    this.cargarHospitales();
  }

  cargarHospitales(): void {
    this.isLoadingHospitales = true;
    this.errorMessage = '';
    this.cdr.detectChanges();

    this.hospitalesService.obtenerHospitales()
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingHospitales = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res: any) => {
          this.ngZone.run(() => {
            const lista = Array.isArray(res)
              ? res
              : res?.hospitales || res?.data || [];

            this.hospitales = lista || [];

            if (this.hospitales.length === 0) {
              this.errorMessage = 'No hay hospitales registrados para crear la emergencia.';
            }

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cargando hospitales:', err);
            this.errorMessage = err.error?.detail || 'Error al cargar hospitales.';
            this.hospitales = [];
            this.cdr.detectChanges();
          });
        }
      });
  }

  seleccionarHospital(): void {
    const nroHospital = Number(this.form.get('nro_hospital')?.value);

    this.hospitalSeleccionado = this.hospitales.find(
      hospital => Number(hospital.nro_hospital) === nroHospital
    ) || null;

    if (!this.hospitalSeleccionado) {
      return;
    }

    const latitud = this.convertirNumero(this.hospitalSeleccionado.latitud);
    const longitud = this.convertirNumero(this.hospitalSeleccionado.longitud);

    if (latitud !== null && longitud !== null) {
      this.form.patchValue({
        latitud,
        longitud
      });

      this.reiniciarMapa();
    }
  }

  usarUbicacionActual(): void {
    this.errorMessage = '';

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.errorMessage = 'Tu navegador no permite obtener la ubicación actual.';
      this.cdr.detectChanges();
      return;
    }

    this.isObteniendoUbicacion = true;
    this.cdr.detectChanges();

    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.ngZone.run(() => {
          this.form.patchValue({
            latitud: position.coords.latitude,
            longitud: position.coords.longitude
          });

          this.isObteniendoUbicacion = false;
          this.reiniciarMapa();
          this.cdr.detectChanges();
        });
      },
      (error) => {
        this.ngZone.run(() => {
          console.error('Error obteniendo ubicación:', error);
          this.errorMessage = 'No se pudo obtener tu ubicación. Puedes usar la ubicación del hospital o seleccionar en el mapa.';
          this.isObteniendoUbicacion = false;
          this.cdr.detectChanges();
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  }

  usarUbicacionHospital(): void {
    if (!this.hospitalSeleccionado) {
      this.errorMessage = 'Primero selecciona un hospital.';
      this.cdr.detectChanges();
      return;
    }

    const latitud = this.convertirNumero(this.hospitalSeleccionado.latitud);
    const longitud = this.convertirNumero(this.hospitalSeleccionado.longitud);

    if (latitud === null || longitud === null) {
      this.errorMessage = 'El hospital seleccionado no tiene coordenadas registradas.';
      this.cdr.detectChanges();
      return;
    }

    this.form.patchValue({
      latitud,
      longitud
    });

    this.errorMessage = '';
    this.reiniciarMapa();
  }

  actualizarCoordenadasDesdeMapa(coordenadas: { latitud: number; longitud: number }): void {
    this.form.patchValue({
      latitud: coordenadas.latitud,
      longitud: coordenadas.longitud
    });

    this.cdr.detectChanges();
  }

  seleccionarEvidencias(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivos = Array.from(input.files || []);

    if (archivos.length === 0) {
      return;
    }

    this.errorMessage = '';

    const disponibles = Math.max(0, 3 - this.evidencias.length);
    const seleccionados = archivos.slice(0, disponibles);

    if (archivos.length > disponibles) {
      this.errorMessage = 'Solo puedes adjuntar hasta 3 evidencias.';
    }

    seleccionados.forEach((archivo) => {
      const esImagen = archivo.type.startsWith('image/');
      const esVideo = archivo.type.startsWith('video/');

      if (!esImagen && !esVideo) {
        this.errorMessage = 'Solo se permiten imágenes o videos como evidencia.';
        return;
      }

      const pesoMb = archivo.size / 1024 / 1024;
      const limiteMb = esVideo ? 25 : 5;

      if (pesoMb > limiteMb) {
        this.errorMessage = esVideo
          ? 'Cada video debe pesar máximo 25 MB.'
          : 'Cada imagen debe pesar máximo 5 MB.';
        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        this.ngZone.run(() => {
          const resultado = String(reader.result || '');
          const base64 = resultado.includes(',')
            ? resultado.split(',')[1]
            : resultado;

          this.evidencias.push({
            nombre: archivo.name || this.generarNombreArchivo(archivo.type),
            tipo_archivo: archivo.type,
            peso_kb: Math.round(archivo.size / 1024),
            preview: resultado,
            base64
          });

          this.cdr.detectChanges();
        });
      };

      reader.onerror = () => {
        this.ngZone.run(() => {
          this.errorMessage = 'No se pudo leer uno de los archivos seleccionados.';
          this.cdr.detectChanges();
        });
      };

      reader.readAsDataURL(archivo);
    });

    input.value = '';
  }

  eliminarEvidencia(index: number): void {
    this.evidencias.splice(index, 1);
    this.cdr.detectChanges();
  }

  registrarEmergencia(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage = 'Completa los datos obligatorios antes de registrar la emergencia.';
      this.cdr.detectChanges();
      return;
    }

    const payload: CrearEmergenciaRequest = {
      nro_hospital: Number(this.form.get('nro_hospital')?.value),
      prioridad: String(this.form.get('prioridad')?.value || 'MEDIA') as any,
      diagnostico: String(this.form.get('diagnostico')?.value || '').trim(),
      latitud: Number(this.form.get('latitud')?.value),
      longitud: Number(this.form.get('longitud')?.value),
      evidencias: this.evidencias.map((evidencia) => ({
        tipo_archivo: evidencia.tipo_archivo,
        base64: evidencia.base64
      }))
    };

    this.isSubmitting = true;
    this.cdr.detectChanges();

    this.emergenciasService.crearEmergencia(payload)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isSubmitting = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true) {
              this.errorMessage = res?.message || 'No se pudo registrar la emergencia.';
              this.cdr.detectChanges();
              return;
            }

            this.successMessage = `Emergencia #${res.nro_emergencia} registrada correctamente.`;

            setTimeout(() => {
              this.ngZone.run(() => {
                this.router.navigate(['/emergencias'], {
                  queryParams: {
                    creada: res.nro_emergencia
                  }
                });
              });
            }, 900);

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error registrando emergencia:', err);
            this.errorMessage = err.error?.detail || 'Error al registrar la emergencia.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  volverEmergencias(): void {
    this.router.navigate(['/emergencias']);
  }

  volverHome(): void {
    this.router.navigate(['/home']);
  }

  get latitud(): number | null {
    return this.convertirNumero(this.form.get('latitud')?.value);
  }

  get longitud(): number | null {
    return this.convertirNumero(this.form.get('longitud')?.value);
  }

  get tieneCoordenadas(): boolean {
    return this.latitud !== null && this.longitud !== null;
  }

  get diagnosticoLength(): number {
    return String(this.form.get('diagnostico')?.value || '').length;
  }

  get puedeAdjuntarMas(): boolean {
    return this.evidencias.length < 3;
  }

  campoInvalido(nombre: string): boolean {
    const control = this.form.get(nombre);
    return !!control && control.invalid && (control.dirty || control.touched);
  }

  clasePrioridad(prioridad: PrioridadEmergencia): string {
    const valor = String(prioridad || '').toUpperCase();

    if (valor === 'ALTA') {
      return 'border-[#9B1A1A] bg-[#FDF2F2] text-[#9B1A1A]';
    }

    if (valor === 'MEDIA') {
      return 'border-amber-200 bg-amber-50 text-amber-700';
    }

    if (valor === 'BAJA') {
      return 'border-gray-200 bg-gray-50 text-gray-600';
    }

    return 'border-gray-200 bg-gray-50 text-gray-600';
  }

  textoPrioridad(prioridad: PrioridadEmergencia): string {
    const valor = String(prioridad || '').toUpperCase();

    if (valor === 'ALTA') return 'Alta';
    if (valor === 'MEDIA') return 'Media';
    if (valor === 'BAJA') return 'Baja';

    return valor;
  }

  esImagenPreview(evidencia: EvidenciaPreview): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('image/');
  }

  esVideoPreview(evidencia: EvidenciaPreview): boolean {
    return String(evidencia.tipo_archivo || '').startsWith('video/');
  }

  

  async abrirCamara(modo: 'FOTO' | 'VIDEO'): Promise<void> {
    this.errorMessage = '';

    if (!this.puedeAdjuntarMas) {
      this.errorMessage = 'Solo puedes adjuntar hasta 3 evidencias.';
      this.cdr.detectChanges();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.errorMessage = 'Tu navegador no permite abrir la cámara desde la aplicación.';
      this.cdr.detectChanges();
      return;
    }

    this.modoCamara = modo;
    this.camaraAbierta = true;
    this.isCamaraCargando = true;
    this.isGrabandoVideo = false;
    this.videoChunks = [];
    this.cdr.detectChanges();

    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: {
            ideal: 'environment'
          }
        },
        audio: modo === 'VIDEO'
      });

      this.isCamaraCargando = false;
      this.cdr.detectChanges();

      setTimeout(() => {
        const video = this.cameraVideo?.nativeElement;

        if (video && this.cameraStream) {
          video.srcObject = this.cameraStream;
          video.play().catch((error) => {
            console.error('Error reproduciendo cámara:', error);
          });
        }
      }, 0);

    } catch (error) {
      console.error('Error abriendo cámara:', error);

      this.errorMessage = 'No se pudo abrir la cámara. Revisa permisos del navegador o usa HTTPS.';
      this.cerrarCamara();
      this.cdr.detectChanges();
    }
  }

  cerrarCamara(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.stop();
    }

    this.detenerStreamCamara();

    this.camaraAbierta = false;
    this.isCamaraCargando = false;
    this.isGrabandoVideo = false;
    this.mediaRecorder = null;
    this.videoChunks = [];

    this.cdr.detectChanges();
  }

  tomarFoto(): void {
    const video = this.cameraVideo?.nativeElement;

    if (!video) {
      this.errorMessage = 'No se encontró la cámara activa.';
      this.cdr.detectChanges();
      return;
    }

    const ancho = video.videoWidth || 1280;
    const alto = video.videoHeight || 720;

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;

    const contexto = canvas.getContext('2d');

    if (!contexto) {
      this.errorMessage = 'No se pudo capturar la imagen.';
      this.cdr.detectChanges();
      return;
    }

    contexto.drawImage(video, 0, 0, ancho, alto);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          this.ngZone.run(() => {
            this.errorMessage = 'No se pudo generar la foto.';
            this.cdr.detectChanges();
          });
          return;
        }

        this.ngZone.run(() => {
          this.procesarBlobComoEvidencia(
            blob,
            `foto-emergencia-${Date.now()}.jpg`,
            'image/jpeg'
          );

          this.cerrarCamara();
        });
      },
      'image/jpeg',
      0.9
    );
  }

  iniciarGrabacion(): void {
    if (!this.cameraStream) {
      this.errorMessage = 'No hay cámara activa para grabar.';
      this.cdr.detectChanges();
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      this.errorMessage = 'Tu navegador no permite grabar video desde la aplicación.';
      this.cdr.detectChanges();
      return;
    }

    this.videoChunks = [];

    const tipoVideo = this.obtenerTipoVideoSoportado();

    try {
      this.mediaRecorder = tipoVideo
        ? new MediaRecorder(this.cameraStream, { mimeType: tipoVideo })
        : new MediaRecorder(this.cameraStream);

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.videoChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this.ngZone.run(() => {
          const tipo = this.mediaRecorder?.mimeType || tipoVideo || 'video/webm';

          const blob = new Blob(this.videoChunks, {
            type: tipo
          });

          this.procesarBlobComoEvidencia(
            blob,
            `video-emergencia-${Date.now()}.webm`,
            tipo
          );

          this.detenerStreamCamara();

          this.camaraAbierta = false;
          this.isGrabandoVideo = false;
          this.mediaRecorder = null;
          this.videoChunks = [];

          this.cdr.detectChanges();
        });
      };

      this.mediaRecorder.start();
      this.isGrabandoVideo = true;
      this.cdr.detectChanges();

    } catch (error) {
      console.error('Error iniciando grabación:', error);
      this.errorMessage = 'No se pudo iniciar la grabación de video.';
      this.cdr.detectChanges();
    }
  }

  detenerGrabacion(): void {
    if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
      return;
    }

    this.isGrabandoVideo = false;
    this.mediaRecorder.stop();
    this.cdr.detectChanges();
  }

  private detenerStreamCamara(): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((track) => track.stop());
    }

    this.cameraStream = null;

    const video = this.cameraVideo?.nativeElement;

    if (video) {
      video.srcObject = null;
    }
  }

  private obtenerTipoVideoSoportado(): string {
    const tipos = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];

    return tipos.find((tipo) => MediaRecorder.isTypeSupported(tipo)) || '';
  }

  private procesarBlobComoEvidencia(blob: Blob, nombre: string, tipoArchivo: string): void {
    const esVideo = tipoArchivo.startsWith('video/');
    const pesoMb = blob.size / 1024 / 1024;
    const limiteMb = esVideo ? 25 : 5;

    if (pesoMb > limiteMb) {
      this.errorMessage = esVideo
        ? 'El video grabado supera los 25 MB.'
        : 'La imagen capturada supera los 5 MB.';

      this.cdr.detectChanges();
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      this.ngZone.run(() => {
        const resultado = String(reader.result || '');

        const base64 = resultado.includes(',')
          ? resultado.split(',')[1]
          : resultado;

        this.evidencias.push({
          nombre,
          tipo_archivo: tipoArchivo,
          peso_kb: Math.round(blob.size / 1024),
          preview: resultado,
          base64
        });

        this.cdr.detectChanges();
      });
    };

    reader.onerror = () => {
      this.ngZone.run(() => {
        this.errorMessage = 'No se pudo procesar la evidencia capturada.';
        this.cdr.detectChanges();
      });
    };

    reader.readAsDataURL(blob);
  }

  trackByHospital(index: number, hospital: Hospital): number {
    return hospital.nro_hospital;
  }

  trackByEvidencia(index: number, evidencia: EvidenciaPreview): string {
    return `${evidencia.nombre}-${index}`;
  }

  private reiniciarMapa(): void {
    this.mostrarMapa = false;
    this.cdr.detectChanges();

    setTimeout(() => {
      this.ngZone.run(() => {
        this.mostrarMapa = true;
        this.cdr.detectChanges();
      });
    }, 0);
  }

  private convertirNumero(valor: number | string | null | undefined): number | null {
    if (valor === null || valor === undefined || valor === '') {
      return null;
    }

    const numero = Number(valor);

    return Number.isFinite(numero) ? numero : null;
  }

  private generarNombreArchivo(tipo: string): string {
    if (tipo.startsWith('video/')) {
      return `video-emergencia-${Date.now()}.mp4`;
    }

    if (tipo.startsWith('image/')) {
      return `foto-emergencia-${Date.now()}.jpg`;
    }

    return `evidencia-${Date.now()}`;
  }
}