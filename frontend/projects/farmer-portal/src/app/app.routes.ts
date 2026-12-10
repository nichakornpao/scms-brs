import { Routes } from '@angular/router';
import { farmerAuthGuard } from './core/farmer-auth.guard';
import { FarmerLogin } from './pages/login/farmer-login';
import { FarmerHome } from './pages/home/farmer-home';
import { FarmerMap } from './pages/map/farmer-map';
import { FarmerPlotDetail } from './pages/plot-detail/farmer-plot-detail';
import { FarmerHarvesting } from './pages/harvesting/farmer-harvesting';
import { FarmerSuitability } from './pages/suitability/farmer-suitability';

export const routes: Routes = [
  { path: 'login', component: FarmerLogin, title: 'เข้าสู่ระบบชาวไร่ | BRR Farmer Portal' },
  { path: 'home', component: FarmerHome, canActivate: [farmerAuthGuard], title: 'แปลงอ้อยของฉัน | BRR Farmer Portal' },
  { path: 'map', component: FarmerMap, canActivate: [farmerAuthGuard], title: 'แผนที่แปลงของฉัน | BRR Farmer Portal' },
  { path: 'suitability', component: FarmerSuitability, canActivate: [farmerAuthGuard], title: 'ประเมินความเหมาะสมดิน | BRR Farmer Portal' },
  { path: 'plots/:plotId', component: FarmerPlotDetail, canActivate: [farmerAuthGuard], title: 'รายละเอียดแปลงอ้อย | BRR Farmer Portal' },
  { path: 'harvesting', component: FarmerHarvesting, canActivate: [farmerAuthGuard], title: 'คิวเก็บเกี่ยวของฉัน | BRR Farmer Portal' },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: '**', redirectTo: '/home' },
];
