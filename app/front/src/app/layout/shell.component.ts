import { Component, HostListener, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { T } from '@core/const';
import { AcademicStoreService } from '@core/academic/service/academic-store.service';
import { CreateSubjectDto } from '@core/academic/interfaces/academic.interfaces';
import { AddSubjectModalComponent } from '@components/add-subject-modal/add-subject-modal.component';
import { UiPixelArenaComponent } from '@components/ui-pixel-arena/ui-pixel-arena.component';
import { UiPixelArenaService } from '@components/ui-pixel-arena/service/ui-pixel-arena.service';
import { OrquestadorStoreService } from '@pages/orquestador/service';
import { EstadoPuenteComponent } from '@pages/orquestador/components/estado-puente/estado-puente.component';
import { ShellService } from './service';
import { MenuItem } from './interfaces';

interface ContextMenuState {
  kind: 'subject' | 'chat';
  id: string;
  title: string;
  pinned: boolean;
  top: number;
  left: number;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    AddSubjectModalComponent,
    UiPixelArenaComponent,
    EstadoPuenteComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
})
export class ShellComponent implements OnDestroy {
  readonly academic = inject(AcademicStoreService);
  readonly arenaService = inject(UiPixelArenaService);
  readonly orqStore = inject(OrquestadorStoreService);
  private readonly router = inject(Router);
  private readonly navSub: Subscription;

  collapsed = false;
  /** Cómo estaba el menú antes de entrar a un espacio de trabajo. */
  private menuPrevio: boolean | null = null;
  mobileOpen = false;
  jobsMenuOpen = false;
  showGlobalCanvas = false;
  lockViewportHeight = false;
  isOrquestadorRoute = false;

  ctxMenu: ContextMenuState | null = null;
  toastText: string | null = null;
  navScrolling = false;
  materiasScrolling = false;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private navScrollTimer?: ReturnType<typeof setTimeout>;
  private materiasScrollTimer?: ReturnType<typeof setTimeout>;

  readonly t = T.shell;
  readonly common = T.common;

  readonly jobItems: MenuItem[] = [
    { path: '/jobs', label: T.shell.menu.jobs, icon: 'pi pi-briefcase' },
    { path: '/applications', label: T.shell.menu.applications, icon: 'pi pi-send' },
    { path: '/profile', label: T.shell.menu.profile, icon: 'pi pi-user' },
    { path: '/ai-worker', label: T.shell.menu.aiWorker, icon: 'pi pi-bolt' },
    { path: '/ui-kit', label: 'UI Kit', icon: 'pi pi-th-large' },
  ];

  constructor(
    readonly auth: AuthService,
    private readonly shellService: ShellService,
  ) {
    this.updateCanvasForUrl(this.router.url);
    this.navSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.updateCanvasForUrl(e.urlAfterRedirects);
        this.ctxMenu = null;
      });
  }

  ngOnDestroy(): void {
    this.navSub.unsubscribe();
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.navScrollTimer) clearTimeout(this.navScrollTimer);
    if (this.materiasScrollTimer) clearTimeout(this.materiasScrollTimer);
  }

  onNavScroll(): void {
    this.navScrolling = true;
    if (this.navScrollTimer) clearTimeout(this.navScrollTimer);
    this.navScrollTimer = setTimeout(() => {
      this.navScrolling = false;
    }, 1100);
  }

  onMateriasScroll(): void {
    this.materiasScrolling = true;
    if (this.materiasScrollTimer) clearTimeout(this.materiasScrollTimer);
    this.materiasScrollTimer = setTimeout(() => {
      this.materiasScrolling = false;
    }, 1100);
  }

  @HostListener('document:click')
  onDocClick(): void {
    this.ctxMenu = null;
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.ctxMenu = null;
  }

  openBridgeDownload(): void {
    this.orqStore.puenteAbierto.set(true);
  }

  private updateCanvasForUrl(url: string): void {
    const clean = url.split('?')[0].split('#')[0];
    this.isOrquestadorRoute = clean.startsWith('/orquestador');
    const isLockedChatRoute =
      clean.startsWith('/chat') || clean.startsWith('/materias') || this.isOrquestadorRoute;
    this.showGlobalCanvas = isLockedChatRoute;
    this.lockViewportHeight = isLockedChatRoute;
    this.ajustarMenu(clean.startsWith('/orquestador/espacio/'));
    if (!isLockedChatRoute) {
      this.arenaService.resetTheme();
    }
  }

  /** El menú se contrae al abrir un espacio y vuelve a su sitio al salir. */
  private ajustarMenu(enEspacio: boolean): void {
    if (enEspacio && this.menuPrevio === null) {
      this.menuPrevio = this.collapsed;
      // En móvil el menú ya está oculto y contraído se abriría sin textos.
      // Tras el primer pintado: antes, el HTML del servidor no coincidiría y se duplicaría.
      if (typeof window !== 'undefined' && window.innerWidth > 820) setTimeout(() => (this.collapsed = true));
    } else if (!enEspacio && this.menuPrevio !== null) {
      this.collapsed = this.menuPrevio;
      this.menuPrevio = null;
    }
  }

  onSwitchProfile(profileId: string): void {
    this.academic.switchProfile(profileId);
  }

  trackById(_index: number, item: { id: string }): string {
    return item.id;
  }

  toggleJobsMenu(): void {
    if (this.collapsed) {
      this.router.navigate(['/jobs']);
      this.mobileOpen = false;
      return;
    }
    this.jobsMenuOpen = !this.jobsMenuOpen;
  }

  openAddSubject(): void {
    this.mobileOpen = false;
    this.router.navigate(['/materias/nueva']);
  }

  onSubjectCreated(dto: CreateSubjectDto): void {
    const subj = this.academic.addSubject(dto);
    this.academic.closeAddModal();
    this.mobileOpen = false;
    this.router.navigate(['/materias', subj.id]);
  }

  // ==================== 3-DOT CONTEXT MENU ====================
  openCtxMenu(
    event: MouseEvent,
    kind: 'subject' | 'chat',
    id: string,
    title: string,
    pinned: boolean
  ): void {
    event.preventDefault();
    event.stopPropagation();

    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const maxTop = typeof window !== 'undefined' ? window.innerHeight - 190 : rect.top;
    this.ctxMenu = {
      kind,
      id,
      title,
      pinned,
      top: Math.max(12, Math.min(rect.top - 4, maxTop)),
      left: rect.right + 10,
    };
  }

  ctxTogglePin(): void {
    const m = this.ctxMenu;
    if (!m) return;
    if (m.kind === 'subject') {
      this.academic.togglePinSubject(m.id);
      this.showToast(m.pinned ? 'Materia desfijada' : 'Materia fijada');
    } else {
      this.academic.togglePinConversation(m.id);
      this.showToast(m.pinned ? 'Chat desfijado' : 'Chat fijado');
    }
    this.ctxMenu = null;
  }

  ctxRename(): void {
    const m = this.ctxMenu;
    if (!m) return;
    this.ctxMenu = null;
    const next = typeof window !== 'undefined' ? window.prompt('Nuevo nombre:', m.title) : null;
    if (!next || !next.trim()) return;
    if (m.kind === 'subject') {
      this.academic.renameSubject(m.id, next);
      this.showToast('Materia renombrada');
    } else {
      this.academic.renameConversation(m.id, next);
      this.showToast('Chat renombrado');
    }
  }

  ctxShare(): void {
    const m = this.ctxMenu;
    if (!m) return;
    this.ctxMenu = null;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const link = m.kind === 'subject' ? `${origin}/materias/${m.id}` : `${origin}/chat?id=${m.id}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(link).catch(() => {});
    }
    this.showToast('Enlace copiado para compartir');
  }

  ctxDelete(): void {
    const m = this.ctxMenu;
    if (!m) return;
    this.ctxMenu = null;
    if (m.kind === 'subject') {
      const wasActive = this.router.url.startsWith(`/materias/${m.id}`);
      this.academic.deleteSubject(m.id);
      if (wasActive) this.router.navigate(['/dashboard']);
      this.showToast('Materia eliminada');
    } else {
      this.academic.deleteConversation(m.id);
      this.showToast('Chat eliminado');
    }
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastText = null;
    }, 2200);
  }

  /**
   * Visibilidad del módulo Admin en el sidebar.
   * TODO: cuando el back devuelva `role` en el usuario/JWT, cambiar a:
   *   return this.auth.currentUser$.value?.role === 'admin';
   * Por el momento se muestra por defecto para poder probar /admin.
   */
  get isAdmin(): boolean {
    return true;
  }

  logout(): void {
    this.shellService.logout();
  }
}
