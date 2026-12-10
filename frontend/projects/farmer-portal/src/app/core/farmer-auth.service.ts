import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface FarmerSessionUser {
  userId: number;
  username: string;
  fullName: string;
  role: string;
  roleName: string;
  farmerId: number | null;
  quotaCode: string | null;
  citizenId: string | null;
}

export interface FarmerLoginResponse {
  token: string;
  user: FarmerSessionUser;
}

const TOKEN_KEY = 'scms_farmer_token';
const USER_KEY = 'scms_farmer_user';

@Injectable({ providedIn: 'root' })
export class FarmerAuthService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  currentUser = signal<FarmerSessionUser | null>(this.readStoredUser());

  private readStoredUser(): FarmerSessionUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  isLoggedIn(): boolean {
    const token = this.getToken();
    const user = this.readStoredUser();
    return !!token && !!user && user.role === 'FARMER';
  }

  async login(citizenId: string, password: string): Promise<FarmerLoginResponse> {
    const res = await firstValueFrom(
      this.http.post<FarmerLoginResponse>(`${this.base}/auth/login`, {
        username: citizenId,
        password,
        portal: 'farmer',
      })
    );
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this.currentUser.set(res.user);
    return res;
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUser.set(null);
  }
}
