import { Routes } from '@angular/router';
import { Dashboard } from './features/dashboard/dashboard';
import { Farmers } from './features/farmers/farmers';
import { Harvesting } from './features/harvesting/harvesting';
import { Weather } from './features/weather/weather';
import { Reports } from './features/reports/reports';
import { Settings } from './features/settings/settings';
import { FarmerWizard } from './features/farmer-wizard/farmer-wizard';
import { MapView } from './features/map/map';
import { Login } from './features/login/login';
import { PlotDetail } from './features/plot-detail/plot-detail';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', component: Login },
  { path: 'dashboard', component: Dashboard, canActivate: [authGuard] },
  { path: 'map', component: MapView, canActivate: [authGuard] },
  { path: 'farmers', component: Farmers, canActivate: [authGuard] },
  { path: 'farmer-wizard', component: FarmerWizard, canActivate: [authGuard] },
  { path: 'plots/:plotId', component: PlotDetail, canActivate: [authGuard] },
  { path: 'harvesting', component: Harvesting, canActivate: [authGuard] },
  { path: 'weather', component: Weather, canActivate: [authGuard] },
  { path: 'reports', component: Reports, canActivate: [authGuard] },
  { path: 'settings', component: Settings, canActivate: [authGuard] },
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  { path: '**', redirectTo: '/login' }
];
