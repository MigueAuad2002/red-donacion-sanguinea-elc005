import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  NgZone,
  OnDestroy,
  OnInit,
  inject
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import * as L from 'leaflet';
import { finalize } from 'rxjs';

import { EmergenciasService } from '../../../services/emergencias';

interface Coordenada {
  latitud: number;
  longitud: number;
}

interface TrackingEmergencia {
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

@Component({
  selector: 'app-emergencias-mapa',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './emergencias-mapa.html'
})
export class EmergenciasMapaComponent implements OnInit, AfterViewInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  private emergenciasService = inject(EmergenciasService);

  nroEmergencia: number | null = null;
  tracking: TrackingEmergencia | null = null;

  ubicacionUsuario: Coordenada | null = null;
  ubicacionHospital: Coordenada | null = null;

  distanciaKm: number | null = null;
  duracionMinutos: number | null = null;

  isLoadingTracking = false;
  isObteniendoUbicacion = false;
  isCalculandoRuta = false;
  seguimientoActivo = false;

  errorMessage = '';
  successMessage = '';
  panelMovilAbierto = false;

  private map: L.Map | null = null;
  private marcadorUsuario: L.Marker | null = null;
  private marcadorHospital: L.Marker | null = null;
  private rutaLayer: L.Polyline | null = null;

  private watchId: number | null = null;
  private ultimoRecalculoRuta = 0;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private resizeTimer: ReturnType<typeof setTimeout> | null = null;

  //FUNCION ENCARGADA DE LEER EL PARAMETRO DE EMERGENCIA Y CARGAR TRACKING
  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const idParam = params.get('id');
      const id = Number(idParam);

      if (!idParam || !Number.isFinite(id) || id <= 0) {
        this.errorMessage = 'No se recibió el ID de la emergencia para mostrar el tracking.';
        this.cdr.detectChanges();
        return;
      }

      this.nroEmergencia = id;
      this.cargarTracking(id);
    });
  }

  //FUNCION ENCARGADA DE INICIALIZAR EL MAPA TRAS RENDERIZAR LA VISTA
  ngAfterViewInit(): void {
    this.initTimer = setTimeout(() => {
      this.inicializarMapa();
    }, 0);
  }

  //FUNCION ENCARGADA DE DETENER SEGUIMIENTO, LIMPIAR TIMERS Y DESTRUIR EL MAPA
  ngOnDestroy(): void {
    if (this.initTimer !== null) clearTimeout(this.initTimer);
    if (this.resizeTimer !== null) clearTimeout(this.resizeTimer);
    this.detenerSeguimiento();
    this.destruirMapa();
  }

  //FUNCION ENCARGADA DE OBTENER LOS DATOS DE TRACKING Y HOSPITAL DESDE EL BACKEND
  cargarTracking(nroEmergencia: number): void {
    this.isLoadingTracking = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.distanciaKm = null;
    this.duracionMinutos = null;
    this.cdr.detectChanges();

    this.emergenciasService.obtenerTrackingEmergencia(nroEmergencia)
      .pipe(
        finalize(() => {
          this.ngZone.run(() => {
            this.isLoadingTracking = false;
            this.cdr.detectChanges();
          });
        })
      )
      .subscribe({
        next: (res: any) => {
          this.ngZone.run(() => {
            if (!res || res.success !== true || !res.tracking) {
              this.errorMessage = 'No se pudo obtener el tracking de la emergencia.';
              this.tracking = null;
              this.cdr.detectChanges();
              return;
            }

            const tracking = res.tracking as TrackingEmergencia;
            this.tracking = tracking;

            const latHospital = this.convertirNumero(tracking.hospital_latitud);
            const lngHospital = this.convertirNumero(tracking.hospital_longitud);

            if (latHospital === null || lngHospital === null) {
              this.errorMessage = 'El hospital destino no tiene coordenadas registradas.';
              this.ubicacionHospital = null;
              this.cdr.detectChanges();
              return;
            }

            this.ubicacionHospital = { latitud: latHospital, longitud: lngHospital };
            this.dibujarHospital();
            this.centrarMapa();
            this.obtenerUbicacionActual(true);
            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            this.errorMessage = err?.error?.detail || 'Error al cargar el tracking de la emergencia.';
            this.tracking = null;
            this.cdr.detectChanges();
          });
        }
      });
  }

  //FUNCION ENCARGADA DE OBTENER LA UBICACION ACTUAL DEL USUARIO POR GPS
  obtenerUbicacionActual(calcularRuta = true): void {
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
          this.ubicacionUsuario = {
            latitud: position.coords.latitude,
            longitud: position.coords.longitude
          };

          this.isObteniendoUbicacion = false;
          this.dibujarUsuario();
          this.centrarMapa();

          if (calcularRuta) {
            this.calcularRuta();
          }

          this.cdr.detectChanges();
        });
      },
      () => {
        this.ngZone.run(() => {
          this.errorMessage = 'No se pudo obtener tu ubicación actual. Revisa permisos de GPS.';
          this.isObteniendoUbicacion = false;
          this.cdr.detectChanges();
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 30000
      }
    );
  }

  //FUNCION ENCARGADA DE CALCULAR LA RUTA EN VEHICULO HACIA EL HOSPITAL CON OSRM
  async calcularRuta(mostrarLoading = true): Promise<void> {
    if (!this.ubicacionUsuario || !this.ubicacionHospital) {
      this.errorMessage = 'Falta tu ubicación o la del hospital para calcular la ruta.';
      this.cdr.detectChanges();
      return;
    }

    if (mostrarLoading) {
      this.isCalculandoRuta = true;
      this.cdr.detectChanges();
    }

    try {
      const origenRuteable = await this.obtenerPuntoRuteable(this.ubicacionUsuario);
      const destinoRuteable = await this.obtenerPuntoRuteable(this.ubicacionHospital);

      const url = `https://router.project-osrm.org/route/v1/driving/${origenRuteable.longitud},${origenRuteable.latitud};${destinoRuteable.longitud},${destinoRuteable.latitud}?overview=full&geometries=geojson&steps=false&alternatives=false&radiuses=5000;5000`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`OSRM respondió con estado ${response.status}`);
      }

      const res = await response.json();
      const ruta = res?.routes?.[0];

      if (res?.code !== 'Ok' || !ruta || !ruta.geometry?.coordinates?.length) {
        throw new Error(res?.message || 'No se encontró ruta por caminos.');
      }

      const coordenadasRuta: L.LatLngExpression[] = ruta.geometry.coordinates.map(
        (coord: [number, number]) => [coord[1], coord[0]]
      );

      this.distanciaKm = Number((ruta.distance / 1000).toFixed(2));
      this.duracionMinutos = Math.round(ruta.duration / 60);

      this.dibujarRuta(coordenadasRuta);
      this.successMessage = 'Ruta calculada correctamente.';
      this.errorMessage = '';
    } catch {
      this.dibujarRutaDirecta();
      this.errorMessage = 'No se pudo calcular ruta por calles. Se muestra línea directa.';
    } finally {
      this.isCalculandoRuta = false;
      this.cdr.detectChanges();
    }
  }

  //FUNCION ENCARGADA DE ACTIVAR EL SEGUIMIENTO CONTINUO DE POSICION GPS
  activarSeguimiento(): void {
    if (this.seguimientoActivo) return;

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.errorMessage = 'Tu navegador no permite seguimiento de ubicación.';
      this.cdr.detectChanges();
      return;
    }

    this.errorMessage = '';
    this.successMessage = 'Seguimiento en vivo activado.';
    this.seguimientoActivo = true;
    this.panelMovilAbierto = false;
    this.cdr.detectChanges();

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        this.ngZone.run(() => {
          this.ubicacionUsuario = {
            latitud: position.coords.latitude,
            longitud: position.coords.longitude
          };

          this.dibujarUsuario();

          const ahora = Date.now();
          if (ahora - this.ultimoRecalculoRuta > 20000) {
            this.ultimoRecalculoRuta = ahora;
            this.calcularRuta(false);
          }

          this.cdr.detectChanges();
        });
      },
      () => {
        this.ngZone.run(() => {
          this.errorMessage = 'Se interrumpió la señal de ubicación.';
          this.detenerSeguimiento();
          this.cdr.detectChanges();
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000
      }
    );
  }

  //FUNCION ENCARGADA DE DETENER EL WATCHPOSITION ACTIVO
  detenerSeguimiento(): void {
    if (this.watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.watchId);
    }
    this.watchId = null;
    this.seguimientoActivo = false;
  }

  //FUNCION ENCARGADA DE ALTERNAR EL SEGUIMIENTO EN VIVO
  toggleSeguimiento(): void {
    if (this.seguimientoActivo) {
      this.detenerSeguimiento();
      this.successMessage = 'Seguimiento detenido.';
      this.cdr.detectChanges();
      return;
    }
    this.activarSeguimiento();
  }

  //FUNCION ENCARGADA DE ABRIR LA RUTA EN GOOGLE MAPS EXTERNO
  abrirGoogleMaps(): void {
    if (!this.ubicacionHospital) {
      this.errorMessage = 'No existe ubicación del hospital para abrir navegación.';
      this.cdr.detectChanges();
      return;
    }

    const destino = `${this.ubicacionHospital.latitud},${this.ubicacionHospital.longitud}`;
    let url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}&travelmode=driving`;

    if (this.ubicacionUsuario) {
      const origen = `${this.ubicacionUsuario.latitud},${this.ubicacionUsuario.longitud}`;
      url += `&origin=${encodeURIComponent(origen)}`;
    }

    window.open(url, '_blank');
  }

  volverEmergencias(): void {
    this.router.navigate(['/emergencias']);
  }

  volverHome(): void {
    this.router.navigate(['/home']);
  }

  recargarTracking(): void {
    if (this.nroEmergencia) {
      this.cargarTracking(this.nroEmergencia);
    }
  }

  abrirCerrarPanelMovil(): void {
    this.panelMovilAbierto = !this.panelMovilAbierto;
    this.resizeTimer = setTimeout(() => {
      this.map?.invalidateSize();
    }, 200);
  }

  centrarEnUsuario(): void {
    if (!this.map || !this.ubicacionUsuario) return;
    this.map.setView([this.ubicacionUsuario.latitud, this.ubicacionUsuario.longitud], 16);
  }

  centrarEnHospital(): void {
    if (!this.map || !this.ubicacionHospital) return;
    this.map.setView([this.ubicacionHospital.latitud, this.ubicacionHospital.longitud], 16);
  }

  get distanciaTexto(): string {
    return this.distanciaKm === null ? '--' : `${this.distanciaKm} km`;
  }

  get duracionTexto(): string {
    if (this.duracionMinutos === null) return '--';
    if (this.duracionMinutos < 60) return `${this.duracionMinutos} min`;
    const horas = Math.floor(this.duracionMinutos / 60);
    const minutos = this.duracionMinutos % 60;
    return `${horas}h ${minutos}m`;
  }

  get puedeTrazarRuta(): boolean {
    return !!this.ubicacionUsuario && !!this.ubicacionHospital;
  }

  get rolTexto(): string {
    const rol = String(this.tracking?.mi_rol || '').toUpperCase();
    if (rol === 'DONANTE') return 'Donante';
    if (rol === 'SOLICITANTE') return 'Solicitante';
    return 'Usuario';
  }

  get prioridadTexto(): string {
    return String(this.tracking?.prioridad || '--').toUpperCase();
  }

  get tituloDestino(): string {
    return this.tracking?.nombre_hospital || 'Hospital destino';
  }

  get direccionDestino(): string {
    return this.tracking?.direccion || 'Cargando dirección...';
  }

  get estadoOperacionTexto(): string {
    if (this.isLoadingTracking) return 'Cargando emergencia';
    if (this.isObteniendoUbicacion) return 'Buscando tu GPS';
    if (this.isCalculandoRuta) return 'Calculando ruta';
    if (this.seguimientoActivo) return 'Tracking en vivo';
    if (this.distanciaKm !== null) return 'Ruta lista';
    return 'Esperando GPS';
  }

  clasePrioridad(): string {
    const prioridad = this.prioridadTexto;
    if (prioridad === 'ALTA') return 'bg-[#9B1A1A] text-white';
    if (prioridad === 'MEDIA') return 'bg-amber-600 text-white';
    return 'bg-gray-600 text-white';
  }

  private inicializarMapa(): void {
    if (this.map) return;

    const contenedor = document.getElementById('tracking-map');
    if (!contenedor) return;

    this.map = L.map('tracking-map', {
      zoomControl: false,
      attributionControl: true
    }).setView([-17.7833, -63.1821], 13);

    L.control.zoom({ position: 'bottomright' }).addTo(this.map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.map);

    this.resizeTimer = setTimeout(() => {
      this.map?.invalidateSize();
      this.dibujarHospital();
      this.dibujarUsuario();
      this.centrarMapa();
    }, 150);
  }

  private destruirMapa(): void {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.marcadorUsuario = null;
    this.marcadorHospital = null;
    this.rutaLayer = null;
  }

  private dibujarUsuario(): void {
    if (!this.map || !this.ubicacionUsuario) return;

    const latLng: L.LatLngExpression = [
      this.ubicacionUsuario.latitud,
      this.ubicacionUsuario.longitud
    ];

    if (!this.marcadorUsuario) {
      this.marcadorUsuario = L.marker(latLng, { icon: this.crearIconoUsuario() }).addTo(this.map);
      this.marcadorUsuario.bindPopup('Tu ubicación actual');
      return;
    }

    this.marcadorUsuario.setLatLng(latLng);
  }

  private dibujarHospital(): void {
    if (!this.map || !this.ubicacionHospital) return;

    const latLng: L.LatLngExpression = [
      this.ubicacionHospital.latitud,
      this.ubicacionHospital.longitud
    ];

    const nombre = this.tracking?.nombre_hospital || 'Hospital destino';
    const direccion = this.tracking?.direccion || '';

    const popupEl = document.createElement('div');
    const tituloEl = document.createElement('strong');
    tituloEl.textContent = nombre;
    const brEl = document.createElement('br');
    const dirEl = document.createElement('span');
    dirEl.textContent = direccion;
    popupEl.append(tituloEl, brEl, dirEl);

    if (!this.marcadorHospital) {
      this.marcadorHospital = L.marker(latLng, { icon: this.crearIconoHospital() }).addTo(this.map);
      this.marcadorHospital.bindPopup(popupEl);
      return;
    }

    this.marcadorHospital.setLatLng(latLng);
    this.marcadorHospital.setPopupContent(popupEl);
  }

  private dibujarRuta(coordenadasRuta: L.LatLngExpression[]): void {
    if (!this.map) return;

    if (this.rutaLayer) {
      this.rutaLayer.removeFrom(this.map);
      this.rutaLayer = null;
    }

    this.rutaLayer = L.polyline(coordenadasRuta, {
      weight: 6,
      opacity: 0.92,
      color: '#9B1A1A'
    }).addTo(this.map);

    this.map.fitBounds(this.rutaLayer.getBounds(), { padding: [45, 45], maxZoom: 16 });
  }

  private dibujarRutaDirecta(): void {
    if (!this.ubicacionUsuario || !this.ubicacionHospital || !this.map) return;

    const origen: L.LatLngExpression = [this.ubicacionUsuario.latitud, this.ubicacionUsuario.longitud];
    const destino: L.LatLngExpression = [this.ubicacionHospital.latitud, this.ubicacionHospital.longitud];

    this.distanciaKm = this.calcularDistanciaLinealKm(
      this.ubicacionUsuario.latitud,
      this.ubicacionUsuario.longitud,
      this.ubicacionHospital.latitud,
      this.ubicacionHospital.longitud
    );
    this.duracionMinutos = null;

    if (this.rutaLayer) {
      this.rutaLayer.removeFrom(this.map);
      this.rutaLayer = null;
    }

    this.rutaLayer = L.polyline([origen, destino], {
      weight: 5,
      opacity: 0.75,
      color: '#6B7280',
      dashArray: '8, 8'
    }).addTo(this.map);

    this.map.fitBounds(this.rutaLayer.getBounds(), { padding: [45, 45], maxZoom: 16 });
  }

  centrarMapa(): void {
    if (!this.map) return;

    if (this.rutaLayer) {
      this.map.fitBounds(this.rutaLayer.getBounds(), { padding: [45, 45], maxZoom: 16 });
      return;
    }

    const puntos: L.LatLngExpression[] = [];
    if (this.ubicacionUsuario) puntos.push([this.ubicacionUsuario.latitud, this.ubicacionUsuario.longitud]);
    if (this.ubicacionHospital) puntos.push([this.ubicacionHospital.latitud, this.ubicacionHospital.longitud]);

    if (puntos.length === 0) {
      this.map.setView([-17.7833, -63.1821], 13);
      return;
    }

    if (puntos.length === 1) {
      this.map.setView(puntos[0], 15);
      return;
    }

    this.map.fitBounds(L.latLngBounds(puntos), { padding: [45, 45], maxZoom: 16 });
  }

  private async obtenerPuntoRuteable(coordenada: Coordenada): Promise<Coordenada> {
    try {
      const url = `https://router.project-osrm.org/nearest/v1/driving/${coordenada.longitud},${coordenada.latitud}?number=1`;
      const response = await fetch(url);
      if (!response.ok) return coordenada;

      const res = await response.json();
      const location = res?.waypoints?.[0]?.location;
      if (!location || location.length < 2) return coordenada;

      return { latitud: Number(location[1]), longitud: Number(location[0]) };
    } catch {
      return coordenada;
    }
  }

  private crearIconoUsuario(): L.DivIcon {
    return L.divIcon({
      className: '',
      html: `<div style="width:36px;height:36px;border-radius:999px;background:#2563EB;border:4px solid white;box-shadow:0 8px 20px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;color:white;font-weight:900;font-size:11px;">YO</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18]
    });
  }

  private crearIconoHospital(): L.DivIcon {
    return L.divIcon({
      className: '',
      html: `<div style="width:40px;height:40px;border-radius:10px;background:#9B1A1A;border:4px solid white;box-shadow:0 8px 20px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;color:white;font-weight:900;font-size:22px;line-height:1;">+</div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 40],
      popupAnchor: [0, -40]
    });
  }

  private calcularDistanciaLinealKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const radioTierraKm = 6371;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

    return Number((radioTierraKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
  }

  private convertirNumero(valor: number | string | null | undefined): number | null {
    if (valor === null || valor === undefined || valor === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  }
}