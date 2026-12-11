import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CurrentUser, LoginResponse } from '../../models/api.models';

const TOKEN_KEY = 'scms_token';
const USER_KEY = 'scms_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  currentUser = signal<LoginResponse['user'] | null>(this.readStoredUser());

  private readStoredUser(): LoginResponse['user'] | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async login(username: string, password: string, portal: 'staff' | 'farmer' = 'staff'): Promise<LoginResponse> {
    const res = await firstValueFrom(this.http.post<LoginResponse>(`${this.base}/auth/login`, { username, password, portal }));
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this.currentUser.set(res.user);
    return res;
  }

  async me(): Promise<CurrentUser> {
    return firstValueFrom(this.http.get<CurrentUser>(`${this.base}/auth/me`));
  }

  async refreshCurrentUser(): Promise<void> {
    if (!this.isLoggedIn()) return;
    try {
      const fresh: any = await this.me();
      if (!fresh) return;
      this.updateStoredUser({
        userId: Number(fresh.UserID ?? this.currentUser()?.userId),
        username: fresh.Username ?? this.currentUser()?.username ?? '',
        fullName: fresh.FullName ?? this.currentUser()?.fullName ?? '',
        role: (fresh.RoleCode ?? this.currentUser()?.role ?? 'ADMIN') as any,
        roleName: fresh.RoleName ?? this.currentUser()?.roleName ?? '',
      });
    } catch {
      // Keep cached user if offline or token expired
    }
  }

  updateStoredUser(partial: Partial<LoginResponse['user']>): void {
    const current = this.currentUser() || this.readStoredUser();
    if (!current) return;
    const next = { ...current, ...partial };
    localStorage.setItem(USER_KEY, JSON.stringify(next));
    this.currentUser.set(next);
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUser.set(null);
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem(TOKEN_KEY);
  }

  getStoredUser(): LoginResponse['user'] | null {
    return this.currentUser() ?? this.readStoredUser();
  }
}
