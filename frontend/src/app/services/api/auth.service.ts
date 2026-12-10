import { Injectable, inject } from '@angular/core';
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

  async login(username: string, password: string, portal: 'staff' | 'farmer' = 'staff'): Promise<LoginResponse> {
    const res = await firstValueFrom(this.http.post<LoginResponse>(`${this.base}/auth/login`, { username, password, portal }));
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    return res;
  }

  async me(): Promise<CurrentUser> {
    return firstValueFrom(this.http.get<CurrentUser>(`${this.base}/auth/me`));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem(TOKEN_KEY);
  }

  getStoredUser(): LoginResponse['user'] | null {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  }
}
