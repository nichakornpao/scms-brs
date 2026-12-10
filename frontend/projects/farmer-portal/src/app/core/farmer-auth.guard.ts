import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FarmerAuthService } from './farmer-auth.service';

export const farmerAuthGuard: CanActivateFn = () => {
  const auth = inject(FarmerAuthService);
  const router = inject(Router);

  if (auth.isLoggedIn()) return true;

  router.navigate(['/login'], { replaceUrl: true });
  return false;
};
