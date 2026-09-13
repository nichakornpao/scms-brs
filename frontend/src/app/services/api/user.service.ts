import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ManagedUser, RoleOption } from '../../models/api.models';

// Phase 18: Admin / User Management. Every call here hits an ADMIN-only
// backend route (routes/users.js) — a non-ADMIN caller gets a real 403 from
// the server, this service does not itself decide who may call it.
@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  list(): Promise<ManagedUser[]> {
    return firstValueFrom(this.http.get<ManagedUser[]>(`${this.base}/users`));
  }

  roles(): Promise<RoleOption[]> {
    return firstValueFrom(this.http.get<RoleOption[]>(`${this.base}/roles`));
  }

  update(userId: number, changes: { roleId?: number; isActive?: boolean }): Promise<ManagedUser> {
    return firstValueFrom(this.http.patch<ManagedUser>(`${this.base}/users/${userId}`, changes));
  }
}
