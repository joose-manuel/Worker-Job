import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core/services/auth.guard';
import { ShellComponent } from '@layout/shell.component';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('@pages/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('@pages/auth/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'privacy',
    loadComponent: () => import('@pages/privacy/privacy.component').then((m) => m.PrivacyComponent),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: 'welcome', loadComponent: () => import('@pages/welcome/welcome.component').then((m) => m.WelcomeComponent) },
      { path: 'dashboard', loadComponent: () => import('@pages/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'materias/nueva', loadComponent: () => import('@pages/nueva-materia/nueva-materia.component').then((m) => m.NuevaMateriaComponent) },
      { path: 'materias/:id', loadComponent: () => import('@pages/materia/materia.component').then((m) => m.MateriaComponent) },
      {
        path: 'orquestador',
        loadComponent: () => import('@pages/orquestador/orquestador.component').then((m) => m.OrquestadorComponent),
        children: [
          { path: '', loadComponent: () => import('@pages/orquestador/vistas/espacios/espacios.component').then((m) => m.EspaciosComponent) },
          { path: 'nuevo', loadComponent: () => import('@pages/orquestador/vistas/nuevo-espacio/nuevo-espacio.component').then((m) => m.NuevoEspacioComponent) },
          { path: 'espacio/:id', loadComponent: () => import('@pages/orquestador/vistas/espacio/espacio.component').then((m) => m.EspacioComponent) },
          { path: 'agentes', loadComponent: () => import('@pages/orquestador/vistas/agentes/agentes.component').then((m) => m.AgentesComponent) },
          { path: 'agentes/:id', loadComponent: () => import('@pages/orquestador/vistas/agente-editor/agente-editor.component').then((m) => m.AgenteEditorComponent) },
          { path: 'modelos', loadComponent: () => import('@pages/orquestador/vistas/modelos/modelos.component').then((m) => m.ModelosComponent) },
          { path: 'equipo', loadComponent: () => import('@pages/orquestador/vistas/equipo/equipo.component').then((m) => m.EquipoComponent) },
        ],
      },
      { path: 'jobs', loadComponent: () => import('@pages/jobs/jobs.component').then((m) => m.JobsComponent) },
      { path: 'applications', loadComponent: () => import('@pages/applications/applications.component').then((m) => m.ApplicationsComponent) },
      { path: 'profile', loadComponent: () => import('@pages/profile/profile.component').then((m) => m.ProfileComponent) },
      { path: 'chat', loadComponent: () => import('@pages/chat/chat.component').then((m) => m.ChatComponent) },
      { path: 'admin', loadComponent: () => import('@pages/admin/admin.component').then((m) => m.AdminComponent) },
      { path: 'ui-kit', loadComponent: () => import('@pages/ui-kit/ui-kit.component').then((m) => m.UiKitComponent) },
      { path: 'ai-worker', loadComponent: () => import('@pages/ai-worker/ai-worker.component').then((m) => m.AiWorkerComponent) },
      { path: 'settings', loadComponent: () => import('@pages/settings/settings.component').then((m) => m.SettingsComponent) },
      { path: '', redirectTo: 'welcome', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: 'welcome' },
];
