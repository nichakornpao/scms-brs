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

  meta(): Promise<{ zones: string[]; smtpConfigured: boolean }> {
    return firstValueFrom(this.http.get<{ zones: string[]; smtpConfigured: boolean }>(`${this.base}/users/meta`));
  }

  update(
    userId: number,
    changes: {
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      roleId?: number;
      isActive?: boolean;
      receiveEmailAlerts?: boolean;
      emailUrgentOnly?: boolean;
      assignedZones?: string[] | string | null;
    }
  ): Promise<ManagedUser> {
    return firstValueFrom(this.http.patch<ManagedUser>(`${this.base}/users/${userId}`, changes));
  }

  create(payload: {
    username: string;
    password: string;
    fullName: string;
    roleId: number;
    email?: string;
    phone?: string;
    receiveEmailAlerts?: boolean;
    emailUrgentOnly?: boolean;
    assignedZones?: string[] | string | null;
  }): Promise<ManagedUser> {
    return firstValueFrom(this.http.post<ManagedUser>(`${this.base}/users`, payload));
  }

  delete(userId: number): Promise<{ deleted: boolean; userId: number; username: string }> {
    return firstValueFrom(this.http.delete<{ deleted: boolean; userId: number; username: string }>(`${this.base}/users/${userId}`));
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
