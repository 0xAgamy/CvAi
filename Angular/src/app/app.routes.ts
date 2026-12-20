import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/home/home').then((m) => m.Home),
    title: 'CVPilot – Tailor your CV, land the interview',
  },
  {
    path: 'about',
    loadComponent: () => import('./components/about/about').then((m) => m.About),
    title: 'About – CVPilot',
  },
  {
    path: 'login',
    loadComponent: () => import('./components/login/login').then((m) => m.Login),
    title: 'Log in – CVPilot',
  },
  {
    path: 'register',
    loadComponent: () => import('./components/register/register').then((m) => m.Register),
    title: 'Create an account – Cvpilot',
  },
  {
    path: 'verify-email',
    loadComponent: () => import('./components/verify-email/verify-email').then((m) => m.VerifyEmail),
  },
  {
    path: 'optimize',
    loadComponent: () =>
      import('./components/optimize/optimize').then((m) => m.Optimize),
    title: 'Tailor your CV – CVPilot',
    canActivate: [authGuard],
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./components/settings/settings').then((m) => m.Settings),
    title: 'Settings – CVPilot',
    canActivate: [authGuard],
  },
  {
    path: '**',
    loadComponent: () =>
      import('./components/not-found/not-found').then((m) => m.NotFound),
    title: 'Page not found – CVPilot',
  },
];
