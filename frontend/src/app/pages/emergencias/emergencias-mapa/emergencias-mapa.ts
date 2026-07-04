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
import { finalize } from 'rxjs';

import * as L from 'leaflet';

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

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.inicializarMapa();
    }, 0);
  }

  ngOnDestroy(): void {
    this.detenerSeguimiento();
    this.destruirMapa();
  }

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

            this.ubicacionHospital = {
              latitud: latHospital,
              longitud: lngHospital
            };

            this.dibujarHospital();
            this.centrarMapa();

            this.obtenerUbicacionActual(true);

            this.cdr.detectChanges();
          });
        },
        error: (err) => {
          this.ngZone.run(() => {
            console.error('Error cargando tracking:', err);
            this.errorMessage = err.error?.detail || 'Error al cargar el tracking de la emergencia.';
            this.tracking = null;
            this.cdr.detectChanges();
          });
        }
      });
  }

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
      (error) => {
        this.ngZone.run(() => {
          console.error('Error obteniendo ubicación:', error);

          this.errorMessage = 'No se pudo obtener tu ubicación actual. Revisa permisos de ubicación del navegador.';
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

  async calcularRuta(mostrarLoading = true): Promise<void> {
    if (!this.ubicacionUsuario || !this.ubicacionHospital) {
      this.errorMessage = 'Falta la ubicación del donante o del hospital para calcular la ruta.';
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

      const origenLng = origenRuteable.longitud;
      const origenLat = origenRuteable.latitud;

      const destinoLng = destinoRuteable.longitud;
      const destinoLat = destinoRuteable.latitud;

      const url = `https://router.project-osrm.org/route/v1/driving/${origenLng},${origenLat};${destinoLng},${destinoLat}?overview=full&geometries=geojson&steps=false&alternatives=false&radiuses=5000;5000`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`OSRM respondió con estado ${response.status}`);
      }

      const res = await response.json();
      const ruta = res?.routes?.[0];

      if (res?.code !== 'Ok' || !ruta || !ruta.geometry?.coordinates?.length) {
        console.error('OSRM no devolvió ruta válida:', res);
        throw new Error(res?.message || 'No se encontró ruta por caminos.');
      }

      const coordenadasRuta: L.LatLngExpression[] = ruta.geometry.coordinates.map(
        (coord: [number, number]) => [coord[1], coord[0]]
      );

      this.distanciaKm = Number((ruta.distance / 1000).toFixed(2));
      this.duracionMinutos = Math.round(ruta.duration / 60);

      this.dibujarRuta(coordenadasRuta);

      this.successMessage = 'Ruta por caminos calculada correctamente.';
      this.errorMessage = '';

    } catch (error) {
      console.error('Error calculando ruta por caminos:', error);

      this.dibujarRutaDirecta();

      this.errorMessage = 'No se pudo calcular una ruta por caminos. Se muestra una línea directa.';
    } finally {
      this.isCalculandoRuta = false;
      this.cdr.detectChanges();
    }
  }

  activarSeguimiento(): void {
    if (this.seguimientoActivo) {
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.errorMessage = 'Tu navegador no permite seguimiento de ubicación.';
      this.cdr.detectChanges();
      return;
    }

    this.errorMessage = '';
    this.successMessage = 'Seguimiento en tiempo real activado.';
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
      (error) => {
        this.ngZone.run(() => {
          console.error('Error en seguimiento:', error);
          this.errorMessage = 'Se perdió el seguimiento de ubicación.';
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

  detenerSeguimiento(): void {
    if (this.watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.watchId);
    }

    this.watchId = null;
    this.seguimientoActivo = false;
  }

  toggleSeguimiento(): void {
    if (this.seguimientoActivo) {
      this.detenerSeguimiento();
      this.successMessage = 'Seguimiento detenido.';
      this.cdr.detectChanges();
      return;
    }

    this.activarSeguimiento();
  }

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
    if (!this.nroEmergencia) {
      return;
    }

    this.cargarTracking(this.nroEmergencia);
  }

  abrirCerrarPanelMovil(): void {
    this.panelMovilAbierto = !this.panelMovilAbierto;

    setTimeout(() => {
      this.map?.invalidateSize();
    }, 200);
  }

  centrarEnUsuario(): void {
    if (!this.map || !this.ubicacionUsuario) {
      return;
    }

    this.map.setView(
      [this.ubicacionUsuario.latitud, this.ubicacionUsuario.longitud],
      16
    );
  }

  centrarEnHospital(): void {
    if (!this.map || !this.ubicacionHospital) {
      return;
    }

    this.map.setView(
      [this.ubicacionHospital.latitud, this.ubicacionHospital.longitud],
      16
    );
  }

  get distanciaTexto(): string {
    if (this.distanciaKm === null) {
      return '--';
    }

    return `${this.distanciaKm} km`;
  }

  get duracionTexto(): string {
    if (this.duracionMinutos === null) {
      return '--';
    }

    if (this.duracionMinutos < 60) {
      return `${this.duracionMinutos} min`;
    }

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

  get estadoTexto(): string {
    return String(this.tracking?.nombre_estado || 'No definido');
  }

  get prioridadTexto(): string {
    return String(this.tracking?.prioridad || '--').toUpperCase();
  }

  get tituloDestino(): string {
    return this.tracking?.nombre_hospital || 'Hospital destino';
  }

  get direccionDestino(): string {
    return this.tracking?.direccion || 'Cargando dirección del hospital...';
  }

  get coordenadaUsuarioTexto(): string {
    if (!this.ubicacionUsuario) {
      return 'Ubicación no detectada';
    }

    return `${this.ubicacionUsuario.latitud.toFixed(6)}, ${this.ubicacionUsuario.longitud.toFixed(6)}`;
  }

  get coordenadaHospitalTexto(): string {
    if (!this.ubicacionHospital) {
      return 'Hospital sin coordenadas';
    }

    return `${this.ubicacionHospital.latitud.toFixed(6)}, ${this.ubicacionHospital.longitud.toFixed(6)}`;
  }

  get estadoOperacionTexto(): string {
    if (this.isLoadingTracking) return 'Cargando emergencia';
    if (this.isObteniendoUbicacion) return 'Buscando tu ubicación';
    if (this.isCalculandoRuta) return 'Calculando ruta';
    if (this.seguimientoActivo) return 'Tracking en vivo';
    if (this.puedeTrazarRuta) return 'Ruta lista';

    return 'Esperando ubicación';
  }

  get tieneRuta(): boolean {
    return this.distanciaKm !== null;
  }

  clasePrioridad(): string {
    const prioridad = this.prioridadTexto;

    if (prioridad === 'ALTA') {
      return 'bg-[#9B1A1A] text-white';
    }

    if (prioridad === 'MEDIA') {
      return 'bg-amber-600 text-white';
    }

    if (prioridad === 'BAJA') {
      return 'bg-gray-600 text-white';
    }

    return 'bg-gray-500 text-white';
  }

  claseEstadoLive(): string {
    if (this.seguimientoActivo) {
      return 'bg-green-100 text-green-700 border-green-200';
    }

    if (this.isCalculandoRuta || this.isObteniendoUbicacion || this.isLoadingTracking) {
      return 'bg-amber-100 text-amber-700 border-amber-200';
    }

    if (this.tieneRuta) {
      return 'bg-[#FDF2F2] text-[#9B1A1A] border-[#E8BFBF]';
    }

    return 'bg-gray-100 text-gray-600 border-gray-200';
  }

  private inicializarMapa(): void {
    if (this.map) {
      return;
    }

    const contenedor = document.getElementById('tracking-map');

    if (!contenedor) {
      return;
    }

    this.map = L.map('tracking-map', {
      zoomControl: false,
      attributionControl: true
    }).setView([-17.7833, -63.1821], 13);

    L.control.zoom({
      position: 'bottomright'
    }).addTo(this.map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.map);

    setTimeout(() => {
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
    if (!this.map || !this.ubicacionUsuario) {
      return;
    }

    const latLng: L.LatLngExpression = [
      this.ubicacionUsuario.latitud,
      this.ubicacionUsuario.longitud
    ];

    if (!this.marcadorUsuario) {
      this.marcadorUsuario = L.marker(latLng, {
        icon: this.crearIconoUsuario()
      }).addTo(this.map);

      this.marcadorUsuario.bindPopup('Tu ubicación actual');
      return;
    }

    this.marcadorUsuario.setLatLng(latLng);
  }

  private dibujarHospital(): void {
    if (!this.map || !this.ubicacionHospital) {
      return;
    }

    const latLng: L.LatLngExpression = [
      this.ubicacionHospital.latitud,
      this.ubicacionHospital.longitud
    ];

    const nombre = this.tracking?.nombre_hospital || 'Hospital destino';
    const direccion = this.tracking?.direccion || '';

    if (!this.marcadorHospital) {
      this.marcadorHospital = L.marker(latLng, {
        icon: this.crearIconoHospital()
      }).addTo(this.map);

      this.marcadorHospital.bindPopup(`
        <strong>${this.escaparHtml(nombre)}</strong><br>
        <span>${this.escaparHtml(direccion)}</span>
      `);

      return;
    }

    this.marcadorHospital.setLatLng(latLng);
  }

  private dibujarRuta(coordenadasRuta: L.LatLngExpression[]): void {
    if (!this.map) {
      return;
    }

    if (this.rutaLayer) {
      this.rutaLayer.removeFrom(this.map);
      this.rutaLayer = null;
    }

    this.rutaLayer = L.polyline(coordenadasRuta, {
      weight: 6,
      opacity: 0.92,
      color: '#9B1A1A'
    }).addTo(this.map);

    this.map.fitBounds(this.rutaLayer.getBounds(), {
      padding: [45, 45],
      maxZoom: 16
    });
  }

  private dibujarRutaDirecta(): void {
    if (!this.ubicacionUsuario || !this.ubicacionHospital || !this.map) {
      return;
    }

    const origen: L.LatLngExpression = [
      this.ubicacionUsuario.latitud,
      this.ubicacionUsuario.longitud
    ];

    const destino: L.LatLngExpression = [
      this.ubicacionHospital.latitud,
      this.ubicacionHospital.longitud
    ];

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

    this.map.fitBounds(this.rutaLayer.getBounds(), {
      padding: [45, 45],
      maxZoom: 16
    });
  }

  centrarMapa(): void {
    if (!this.map) {
      return;
    }

    if (this.rutaLayer) {
      this.map.fitBounds(this.rutaLayer.getBounds(), {
        padding: [45, 45],
        maxZoom: 16
      });
      return;
    }

    const puntos: L.LatLngExpression[] = [];

    if (this.ubicacionUsuario) {
      puntos.push([this.ubicacionUsuario.latitud, this.ubicacionUsuario.longitud]);
    }

    if (this.ubicacionHospital) {
      puntos.push([this.ubicacionHospital.latitud, this.ubicacionHospital.longitud]);
    }

    if (puntos.length === 0) {
      this.map.setView([-17.7833, -63.1821], 13);
      return;
    }

    if (puntos.length === 1) {
      this.map.setView(puntos[0], 15);
      return;
    }

    const bounds = L.latLngBounds(puntos);
    this.map.fitBounds(bounds, {
      padding: [45, 45],
      maxZoom: 16
    });
  }

  private async obtenerPuntoRuteable(coordenada: Coordenada): Promise<Coordenada> {
    try {
      const url = `https://router.project-osrm.org/nearest/v1/driving/${coordenada.longitud},${coordenada.latitud}?number=1`;

      const response = await fetch(url);

      if (!response.ok) {
        return coordenada;
      }

      const res = await response.json();
      const location = res?.waypoints?.[0]?.location;

      if (!location || location.length < 2) {
        return coordenada;
      }

      return {
        latitud: Number(location[1]),
        longitud: Number(location[0])
      };

    } catch (error) {
      console.warn('No se pudo ajustar punto a carretera:', error);
      return coordenada;
    }
  }

  private crearIconoUsuario(): L.DivIcon {
    return L.divIcon({
      className: '',
      html: `
        <div style="
          width:36px;
          height:36px;
          border-radius:999px;
          background:#2563EB;
          border:4px solid white;
          box-shadow:0 12px 28px rgba(0,0,0,.28);
          display:flex;
          align-items:center;
          justify-content:center;
          color:white;
          font-weight:900;
          font-size:12px;
        ">
          YO
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -18]
    });
  }

  private crearIconoHospital(): L.DivIcon {
    return L.divIcon({
      className: '',
      html: `
        <div style="
          width:40px;
          height:40px;
          border-radius:12px;
          background:#9B1A1A;
          border:4px solid white;
          box-shadow:0 12px 28px rgba(0,0,0,.3);
          display:flex;
          align-items:center;
          justify-content:center;
          color:white;
          font-weight:900;
          font-size:24px;
          line-height:1;
        ">
          +
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 40],
      popupAnchor: [0, -40]
    });
  }

  private calcularDistanciaLinealKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const radioTierraKm = 6371;

    const dLat = this.gradosARadianes(lat2 - lat1);
    const dLon = this.gradosARadianes(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.gradosARadianes(lat1)) *
      Math.cos(this.gradosARadianes(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Number((radioTierraKm * c).toFixed(2));
  }

  private gradosARadianes(grados: number): number {
    return grados * (Math.PI / 180);
  }

  private convertirNumero(valor: number | string | null | undefined): number | null {
    if (valor === null || valor === undefined || valor === '') {
      return null;
    }

    const numero = Number(valor);

    return Number.isFinite(numero) ? numero : null;
  }

  private escaparHtml(valor: string): string {
    return String(valor || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}