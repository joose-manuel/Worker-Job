import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { T } from '@core/const';
import { ShellService } from './shell/service';
import { MenuItem } from './shell/interfaces';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell/shell.component.html',
  styleUrl: './shell/shell.component.css',
})
export class ShellComponent {
  collapsed = false;
  mobileOpen = false;

  readonly t = T.shell;
  readonly common = T.common;
  readonly menuItems: MenuItem[] = [
    { path: '/dashboard', label: T.shell.menu.dashboard, icon: T.shell.icons.dashboard },
    { path: '/jobs', label: T.shell.menu.jobs, icon: T.shell.icons.jobs },
    { path: '/applications', label: T.shell.menu.applications, icon: T.shell.icons.applications },
    { path: '/profile', label: T.shell.menu.profile, icon: T.shell.icons.profile },
    { path: '/ai-worker', label: T.shell.menu.aiWorker, icon: T.shell.icons.aiWorker },
  ];

  constructor(
    readonly auth: AuthService,
    private readonly shellService: ShellService,
  ) {}

  logout() {
    this.shellService.logout();
  }
}
