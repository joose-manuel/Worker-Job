import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output,
  PLATFORM_ID, ViewChild, inject,
} from '@angular/core';
import { AgentSpriteComponent } from '@components/agent-sprite/agent-sprite.component';
import { AcademicAvatarId } from '@core/academic/interfaces/academic.interfaces';
import { FrameLoopService } from '@core/services/frame-loop.service';
import { ESTADO_NODO, claveAgente } from '../../const';
import { EstadoNodo, Nodo, Punto } from '../../interfaces';
import { SupremoSpriteComponent } from '../supremo-sprite/supremo-sprite.component';

/** Un agente en la escena; reúne todas sus tareas. */
interface Figura {
  clave: string;
  nombre: string;
  avatar: AcademicAvatarId;
  color: string;
  estado: EstadoNodo;
  detalle: string;
  progreso: number;
}

interface Proyectado {
  x: number;
  y: number;
  s: number;
}

const FOCO = 1200;
const CENTRO: Punto = { x: 0, y: 0, z: 0 };
const VERDE = '#4ade80';
const AMBAR = '#fbbf24';
/** Qué estado manda cuando un agente tiene varias tareas. */
const PRIORIDAD: EstadoNodo[] = ['aprobacion', 'invitacion', 'trabajando', 'espera', 'cola', 'lista'];

/**
 * El equipo alrededor del Supremo, en 3D y sin librerías.
 * Aro del suelo = avance del agente. Línea en movimiento = trabajo delegado.
 */
@Component({
  selector: 'app-escena-3d',
  standalone: true,
  imports: [CommonModule, AgentSpriteComponent, SupremoSpriteComponent],
  templateUrl: './escena-3d.component.html',
  styleUrl: './escena-3d.component.css',
})
export class Escena3dComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) nodos: Nodo[] = [];
  @Input() posiciones: Record<string, Punto> = {};
  @Input() seleccionado = '';
  @Input() activo = false;
  @Input() animado = true;
  @Output() seleccionar = new EventEmitter<string>();
  @Output() mover = new EventEmitter<{ clave: string; pos: Punto }>();

  @ViewChild('escena', { static: true }) escena!: ElementRef<HTMLDivElement>;
  @ViewChild('lienzo', { static: true }) lienzo!: ElementRef<HTMLCanvasElement>;

  figuras: Figura[] = [];
  readonly capas = [0, 1, 2];

  private readonly frameLoop = inject(FrameLoopService);
  private readonly zone = inject(NgZone);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private ctx: CanvasRenderingContext2D | null = null;
  private observer?: ResizeObserver;
  private pararLoop?: () => void;
  private pendiente = 0;
  private w = 0;
  private h = 0;
  private time = 0;
  private cam = { yaw: -0.25, pitch: 0.72, zoom: 1, px: 0, py: 0 };
  private arrastre: { clave: string; x: number; y: number; movido: boolean } | null = null;
  private temporal: { clave: string; pos: Punto } | null = null;

  trackFigura(_i: number, f: Figura): string {
    return f.clave;
  }

  ngOnChanges(): void {
    const antes = this.figuras.length;
    const grupos = new Map<string, Nodo[]>();
    for (const n of this.nodos) grupos.set(claveAgente(n), [...(grupos.get(claveAgente(n)) ?? []), n]);
    this.figuras = [...grupos].map(([clave, ns]) => {
      const n = [...ns].sort((a, b) => PRIORIDAD.indexOf(a.estado) - PRIORIDAD.indexOf(b.estado))[0];
      return {
        clave, nombre: n.agenteNombre, avatar: n.avatar, color: n.color, estado: n.estado,
        detalle: n.estado === 'trabajando' ? n.titulo : ESTADO_NODO[n.estado].label,
        progreso: ns.reduce((s, x) => s + x.progreso, 0) / ns.length,
      };
    });
    if (!this.ctx) return;
    this.sincronizar();
    if (antes !== this.figuras.length) this.encuadrar();
    else this.pedir();
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) return;
    this.ctx = this.lienzo.nativeElement.getContext('2d');
    // passive:false para frenar el desplazamiento de la página al hacer zoom.
    this.zone.runOutsideAngular(() => this.escena.nativeElement.addEventListener('wheel', this.onWheel, { passive: false }));
    this.observer = new ResizeObserver(() => {
      const c = this.lienzo.nativeElement;
      const primera = !this.w;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.w = c.clientWidth;
      this.h = c.clientHeight;
      c.width = this.w * dpr;
      c.height = this.h * dpr;
      this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (primera) this.restablecer();
      else this.encuadrar();
    });
    this.observer.observe(this.lienzo.nativeElement);
    this.sincronizar();
  }

  ngOnDestroy(): void {
    this.pararLoop?.();
    this.observer?.disconnect();
    if (this.pendiente) cancelAnimationFrame(this.pendiente);
    if (this.isBrowser) this.escena.nativeElement.removeEventListener('wheel', this.onWheel);
  }

  /** Vuelve a la vista inicial con todo el equipo dentro. */
  restablecer(): void {
    // En pantallas estrechas se mira más desde arriba para que nadie se tape.
    this.cam = { ...this.cam, yaw: -0.25, pitch: this.w < 420 ? 1.05 : 0.72 };
    this.encuadrar();
  }

  /** Ajusta zoom y centro para que quepan todos con sus etiquetas. */
  private encuadrar(): void {
    if (!this.w) return;
    this.cam = { ...this.cam, zoom: 1, px: 0, py: 0 };
    const ps = [CENTRO, ...this.figuras.map((f) => this.posDe(f.clave))].map((p) => this.proyectar(p));
    const xs = ps.map((p) => p.x);
    const ys = ps.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    this.cam.zoom = Math.max(0.35, Math.min(1.5, (this.w - 140) / (x1 - x0 || 1), (this.h - 170) / (y1 - y0 || 1)));
    this.cam.px = -((x0 + x1) / 2 - this.w / 2) * this.cam.zoom;
    // Un poco hacia abajo: los personajes ocupan más por encima que por debajo.
    this.cam.py = -((y0 + y1) / 2 - this.h / 2) * this.cam.zoom + 14;
    this.pedir();
  }

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.cam.zoom = Math.max(0.35, Math.min(2.2, this.cam.zoom * (e.deltaY < 0 ? 1.08 : 0.93)));
    this.pedir();
  };

  // ==================== PUNTERO ====================
  onDown(e: PointerEvent, clave = ''): void {
    if (clave) e.stopPropagation();
    this.arrastre = { clave, x: e.clientX, y: e.clientY, movido: false };
    this.escena.nativeElement.setPointerCapture(e.pointerId);
  }

  onMove(e: PointerEvent): void {
    const a = this.arrastre;
    if (!a) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (!a.movido && Math.hypot(dx, dy) < 5) return;
    a.movido = true;
    a.x = e.clientX;
    a.y = e.clientY;
    if (!a.clave) {
      this.cam.yaw -= dx * 0.006;
      this.cam.pitch = Math.max(0.35, Math.min(1.25, this.cam.pitch + dy * 0.005));
    } else if (a.clave !== 'supremo') {
      // Deshace la proyección para que el agente se deslice por el suelo.
      const pos = this.posDe(a.clave);
      const s = this.proyectar(pos).s;
      const { yaw, pitch } = this.cam;
      const lx = dx / s;
      const lz = -dy / (s * Math.sin(pitch));
      this.temporal = {
        clave: a.clave,
        pos: { x: pos.x + lx * Math.cos(yaw) - lz * Math.sin(yaw), y: 0, z: pos.z + lx * Math.sin(yaw) + lz * Math.cos(yaw) },
      };
    }
    this.pedir();
  }

  onUp(): void {
    const a = this.arrastre;
    this.arrastre = null;
    if (a?.movido) {
      if (this.temporal) this.mover.emit(this.temporal);
    } else if (a) {
      this.seleccionar.emit(a.clave);
    }
    this.temporal = null;
  }

  // ==================== DIBUJO ====================
  private sincronizar(): void {
    if (this.animado && !this.pararLoop) {
      this.pararLoop = this.frameLoop.subscribe((f) => {
        this.time += f.deltaMs / 1000;
        this.pintar();
      });
    } else if (!this.animado && this.pararLoop) {
      this.pararLoop();
      this.pararLoop = undefined;
    }
  }

  /** Repinta una vez cuando no hay bucle de animación. */
  private pedir(): void {
    if (this.pararLoop || this.pendiente || !this.isBrowser) return;
    this.zone.runOutsideAngular(() => {
      this.pendiente = requestAnimationFrame(() => {
        this.pendiente = 0;
        this.pintar();
      });
    });
  }

  /** Sitio guardado o, si no lo hay, su lugar en el círculo. */
  private posDe(clave: string): Punto {
    if (clave === 'supremo') return CENTRO;
    if (this.temporal?.clave === clave) return this.temporal.pos;
    if (this.posiciones[clave]) return this.posiciones[clave];
    const n = this.figuras.length;
    const i = this.figuras.findIndex((f) => f.clave === clave);
    // Nadie empieza justo delante del Supremo.
    const inicio = n % 2 ? Math.PI / 2 : n % 4 ? 0 : Math.PI / n;
    const a = inicio + (i * 2 * Math.PI) / n;
    const ancha = this.w > this.h * 1.2;
    return { x: Math.cos(a) * (ancha ? 340 : 210), y: 0, z: Math.sin(a) * (ancha ? 220 : Math.min(480, (240 * this.h) / (this.w || 1))) };
  }

  private proyectar(p: Punto): Proyectado {
    const { yaw, pitch, zoom, px, py } = this.cam;
    const x1 = p.x * Math.cos(yaw) + p.z * Math.sin(yaw);
    const z1 = -p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
    const y2 = p.y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const z2 = p.y * Math.sin(pitch) + z1 * Math.cos(pitch);
    const s = (FOCO / Math.max(300, FOCO + z2)) * zoom;
    return { x: this.w / 2 + px + x1 * s, y: this.h / 2 + py + y2 * s, s };
  }

  private pintar(): void {
    const c = this.ctx;
    if (!c || !this.w) return;
    c.clearRect(0, 0, this.w, this.h);
    c.lineCap = 'round';

    for (const r of [150, 300, 450]) this.aro(c, CENTRO, r, '#ffffff', 0.05, 1);
    for (const f of this.figuras) this.delegacion(c, f);

    this.disco(c, CENTRO, 62, AMBAR, this.seleccionado === 'supremo');
    this.aro(c, CENTRO, 62, AMBAR, this.activo ? 0.9 : 0.4, 2);
    for (const f of this.figuras) this.base(c, f);

    const giro = Math.sin(this.cam.yaw) * 30;
    for (const el of Array.from(this.escena.nativeElement.querySelectorAll<HTMLElement>('[data-figura]'))) {
      const p = this.proyectar(this.posDe(el.dataset['figura'] ?? ''));
      // Las etiquetas se leen aunque la cámara esté lejos.
      const s = Math.max(0.78, Math.min(1.35, p.s));
      el.style.transform = `translate(${p.x}px, ${p.y}px) scale(${s}) translate(-50%, -100%)`;
      el.style.zIndex = `${Math.round(p.y)}`;
      el.style.setProperty('--giro', `${giro}deg`);
    }
  }

  private trazoCircular(c: CanvasRenderingContext2D, o: Punto, r: number, parte = 1): void {
    const pasos = Math.max(2, Math.ceil(48 * parte));
    c.beginPath();
    for (let i = 0; i <= pasos; i++) {
      const a = Math.PI / 2 - (i / pasos) * parte * Math.PI * 2;
      const p = this.proyectar({ x: o.x + Math.cos(a) * r, y: 0, z: o.z + Math.sin(a) * r });
      if (i) c.lineTo(p.x, p.y);
      else c.moveTo(p.x, p.y);
    }
  }

  private aro(c: CanvasRenderingContext2D, o: Punto, r: number, color: string, alfa: number, ancho: number, parte = 1): void {
    this.trazoCircular(c, o, r, parte);
    c.strokeStyle = color;
    c.globalAlpha = alfa;
    c.lineWidth = ancho;
    c.stroke();
    c.globalAlpha = 1;
  }

  private disco(c: CanvasRenderingContext2D, o: Punto, r: number, color: string, fuerte: boolean): void {
    this.trazoCircular(c, o, r);
    c.fillStyle = color;
    c.globalAlpha = fuerte ? 0.22 : 0.08;
    c.fill();
    c.globalAlpha = 1;
  }

  /** Suelo del agente: el aro se llena con su avance. */
  private base(c: CanvasRenderingContext2D, f: Figura): void {
    const o = this.posDe(f.clave);
    const pide = f.estado === 'aprobacion' || f.estado === 'invitacion';
    const color = pide ? AMBAR : f.estado === 'lista' ? VERDE : f.color;
    this.disco(c, o, 46, color, this.seleccionado === f.clave || f.estado === 'trabajando');
    this.aro(c, o, 46, '#ffffff', 0.16, 2);
    if (pide) this.aro(c, o, 46, AMBAR, 0.55 + 0.45 * Math.sin(this.time * 4), 3);
    else if (f.progreso > 0) this.aro(c, o, 46, color, 1, 4, f.progreso / 100);
    if (this.seleccionado === f.clave) this.aro(c, o, 58, '#ffffff', 0.55, 1.5);
  }

  /** Arco del Supremo al agente. Solo se mueve mientras hay trabajo. */
  private delegacion(c: CanvasRenderingContext2D, f: Figura): void {
    const b = this.posDe(f.clave);
    const punto = (t: number): Proyectado => this.proyectar({ x: b.x * t, y: -Math.sin(t * Math.PI) * 70, z: b.z * t });
    const vivo = f.estado === 'trabajando';
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const p = punto(0.2 + (i / 24) * 0.64);
      if (i) c.lineTo(p.x, p.y);
      else c.moveTo(p.x, p.y);
    }
    c.strokeStyle = vivo ? f.color : '#ffffff';
    c.globalAlpha = vivo ? 0.55 : 0.1;
    c.lineWidth = vivo ? 2 : 1;
    c.stroke();
    if (vivo) {
      c.fillStyle = f.color;
      for (let k = 0; k < 3; k++) {
        const t = (this.time * 0.45 + k / 3) % 1;
        const p = punto(0.2 + t * 0.64);
        c.globalAlpha = Math.sin(t * Math.PI);
        c.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
      }
    }
    c.globalAlpha = 1;
  }
}
