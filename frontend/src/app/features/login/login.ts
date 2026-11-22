import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../services/api/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.scss']
})
export class Login {
  private router = inject(Router);
  private auth = inject(AuthService);

  username = '';
  password = '';
  passwordVisible = signal(false);
  errorMessage = signal('');
  isLoading = signal(false);

  togglePasswordVisibility() {
    this.passwordVisible.update((visible) => !visible);
  }

  async login() {
    if (!this.username || !this.password) {
      this.errorMessage.set('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }
    this.errorMessage.set('');
    this.isLoading.set(true);
    try {
      const res = await this.auth.login(this.username, this.password);
      // Dashboard/Farmers are ADMIN/MANAGER/STAFF-only on the backend; a
      // FARMER account landing there would see nothing but 403s, so it goes
      // to Map (their own plots) instead. Every other role keeps the
      // existing Dashboard landing page.
      const landingRoute = res.user.role === 'FARMER' ? '/map' : '/dashboard';
      await this.router.navigate([landingRoute]);
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        this.errorMessage.set('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      } else {
        this.errorMessage.set('ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
