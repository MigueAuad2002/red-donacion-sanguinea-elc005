import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  HostListener,
  NgZone,
  OnDestroy,
  OnInit,
  inject
} from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { NotificationWsService } from '../../../services/notificaciones-ws';

@Component({
  selector: 'app-ws-status',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ws-status.html'
})
export class WsStatusComponent implements OnInit, OnDestroy {
  private notificationWsService = inject(NotificationWsService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  private subscriptions: Subscription[] = [];
  private destroyed = false;

  private readonly storageKey = 'ws-status-assistive-position';
  private readonly botonSize = 48;
  private readonly margenPantalla = 12;

  status = 'DESCONECTADO';
  menuAbierto = false;
  tieneNuevaNotificacion = false;

  posX = 0;
  posY = 0;

  isDragging = false;
  isSnapping = false;

  private startPointerX = 0;
  private startPointerY = 0;
  private startX = 0;
  private startY = 0;
  private movioDuranteArrastre = false;

  ngOnInit(): void {
    this.cargarPosicionInicial();

    const statusSub = this.notificationWsService.status$.subscribe((status) => {
      this.aplicarCambioDiferido(() => {
        this.status = status;
      });
    });

    const notificacionSub = this.notificationWsService.ultimaNotificacion$.subscribe((notificacion) => {
      if (!notificacion) {
        return;
      }

      this.aplicarCambioDiferido(() => {
        this.tieneNuevaNotificacion = true;
      });
    });

    this.subscriptions.push(statusSub, notificacionSub);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  @HostListener('window:resize')
  onResize(): void {
    this.posX = this.limitarX(this.posX);
    this.posY = this.limitarY(this.posY);
    this.guardarPosicion();
  }

  @HostListener('document:click')
  cerrarMenuDesdeFuera(): void {
    if (!this.menuAbierto) {
      return;
    }

    this.menuAbierto = false;
  }

  @HostListener('document:pointermove', ['$event'])
  moverArrastre(event: PointerEvent): void {
    if (!this.isDragging) {
      return;
    }

    event.preventDefault();

    const deltaX = event.clientX - this.startPointerX;
    const deltaY = event.clientY - this.startPointerY;

    if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
      this.movioDuranteArrastre = true;
    }

    this.posX = this.limitarX(this.startX + deltaX);
    this.posY = this.limitarY(this.startY + deltaY);
  }

  @HostListener('document:pointerup', ['$event'])
  finalizarArrastre(event: PointerEvent): void {
    if (!this.isDragging) {
      return;
    }

    this.isDragging = false;
    this.isSnapping = true;

    this.ajustarAlBordeMasCercano();
    this.guardarPosicion();

    setTimeout(() => {
      this.isSnapping = false;
      this.movioDuranteArrastre = false;
      this.cdr.detectChanges();
    }, 320);
  }

  iniciarArrastre(event: PointerEvent): void {
    if (event.button !== undefined && event.button !== 0) {
      return;
    }

    event.stopPropagation();

    this.isDragging = true;
    this.isSnapping = false;
    this.movioDuranteArrastre = false;

    

    this.startPointerX = event.clientX;
    this.startPointerY = event.clientY;

    this.startX = this.posX;
    this.startY = this.posY;

    this.menuAbierto = false;

    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture?.(event.pointerId);
  }

  toggleMenu(event: MouseEvent): void {
    event.stopPropagation();

    if (this.movioDuranteArrastre) {
      return;
    }

    this.menuAbierto = !this.menuAbierto;

    if (this.menuAbierto) {
      this.tieneNuevaNotificacion = false;
    }
  }

  abrirNotificaciones(event: MouseEvent): void {
    event.stopPropagation();

    this.menuAbierto = false;
    this.tieneNuevaNotificacion = false;

    this.router.navigate(['/notificaciones']);
  }

  reintentarConexion(event: MouseEvent): void {
    event.stopPropagation();

    this.notificationWsService.reconnect();
  }

  get estaConectado(): boolean {
    return this.status === 'CONECTADO';
  }

  get estaConectando(): boolean {
    return this.status === 'CONECTANDO';
  }

  get estaEnError(): boolean {
    return this.status === 'ERROR' || this.status === 'DESCONECTADO';
  }

  get textoEstado(): string {
    const estados: Record<string, string> = {
      CONECTADO: 'WebSocket conectado',
      CONECTANDO: 'Conectando...',
      DESCONECTADO: 'WebSocket desconectado',
      ERROR: 'Error de conexión'
    };

    return estados[this.status] || this.status;
  }

  get descripcionEstado(): string {
    if (this.status === 'CONECTADO') {
      return 'Recibirás alertas en tiempo real.';
    }

    if (this.status === 'CONECTANDO') {
      return 'Intentando establecer conexión.';
    }

    return 'No se están recibiendo alertas en vivo.';
  }

  get claseEstadoDot(): string {
    if (this.status === 'CONECTADO') {
      return 'bg-green-500';
    }

    if (this.status === 'CONECTANDO') {
      return 'bg-amber-500';
    }

    return 'bg-[#9B1A1A]';
  }

  get claseBotonPrincipal(): string {
    if (this.status === 'CONECTADO') {
      return 'border-green-200 bg-white text-green-700 shadow-green-900/10';
    }

    if (this.status === 'CONECTANDO') {
      return 'border-amber-200 bg-white text-amber-700 shadow-amber-900/10';
    }

    return 'border-[#E8BFBF] bg-white text-[#9B1A1A] shadow-red-900/10';
  }

  get claseMenuUbicacion(): string {
    const ancho = this.obtenerAnchoVentana();
    const alto = this.obtenerAltoVentana();

    const estaALaDerecha = this.posX + this.botonSize / 2 > ancho / 2;
    const estaAbajo = this.posY + this.botonSize / 2 > alto / 2;

    const horizontal = estaALaDerecha ? 'right-0' : 'left-0';
    const vertical = estaAbajo ? 'bottom-[60px]' : 'top-[60px]';

    let origin = 'origin-top-left';

    if (estaALaDerecha && estaAbajo) {
      origin = 'origin-bottom-right';
    } else if (estaALaDerecha && !estaAbajo) {
      origin = 'origin-top-right';
    } else if (!estaALaDerecha && estaAbajo) {
      origin = 'origin-bottom-left';
    }

    return `${horizontal} ${vertical} ${origin}`;
  }

  private cargarPosicionInicial(): void {
    const ancho = this.obtenerAnchoVentana();
    const alto = this.obtenerAltoVentana();

    const posicionGuardada = localStorage.getItem(this.storageKey);

    if (posicionGuardada) {
      try {
        const data = JSON.parse(posicionGuardada);

        this.posX = this.limitarX(Number(data.x));
        this.posY = this.limitarY(Number(data.y));
        return;
      } catch {
        localStorage.removeItem(this.storageKey);
      }
    }

    this.posX = ancho - this.botonSize - 16;
    this.posY = alto - this.botonSize - 16;

    this.posX = this.limitarX(this.posX);
    this.posY = this.limitarY(this.posY);
  }

  private ajustarAlBordeMasCercano(): void {
    const ancho = this.obtenerAnchoVentana();

    const distanciaIzquierda = this.posX;
    const distanciaDerecha = ancho - (this.posX + this.botonSize);

    if (distanciaIzquierda < distanciaDerecha) {
      this.posX = this.margenPantalla;
    } else {
      this.posX = ancho - this.botonSize - this.margenPantalla;
    }

    this.posY = this.limitarY(this.posY);
  }

  private guardarPosicion(): void {
    localStorage.setItem(
      this.storageKey,
      JSON.stringify({
        x: this.posX,
        y: this.posY
      })
    );
  }

  private limitarX(valor: number): number {
    const ancho = this.obtenerAnchoVentana();

    if (!Number.isFinite(valor)) {
      return ancho - this.botonSize - this.margenPantalla;
    }

    return Math.min(
      Math.max(valor, this.margenPantalla),
      ancho - this.botonSize - this.margenPantalla
    );
  }

  private limitarY(valor: number): number {
    const alto = this.obtenerAltoVentana();

    if (!Number.isFinite(valor)) {
      return alto - this.botonSize - this.margenPantalla;
    }

    return Math.min(
      Math.max(valor, this.margenPantalla),
      alto - this.botonSize - this.margenPantalla
    );
  }

  private obtenerAnchoVentana(): number {
    return typeof window !== 'undefined' ? window.innerWidth : 390;
  }

  private obtenerAltoVentana(): number {
    return typeof window !== 'undefined' ? window.innerHeight : 844;
  }

  private aplicarCambioDiferido(callback: () => void): void {
    setTimeout(() => {
      if (this.destroyed) {
        return;
      }

      this.ngZone.run(() => {
        callback();
        this.cdr.detectChanges();
      });
    }, 0);
  }
}