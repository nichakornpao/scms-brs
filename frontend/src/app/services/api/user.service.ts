import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ManagedUser, RoleOption } from '../../models/api.models';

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

  resetFarmerPassword(userId: number): Promise<{ userId: number; username: string; defaultPasswordLast5: string; message: string }> {
    return firstValueFrom(
      this.http.post<{ userId: number; username: string; defaultPasswordLast5: string; message: string }>(
        `${this.base}/users/${userId}/reset-farmer-password`,
        {}
      )
    );
  }
}
