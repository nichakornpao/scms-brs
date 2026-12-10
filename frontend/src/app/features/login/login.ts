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
    const cleanUser = this.username.trim();
    const cleanPass = this.password.trim();

    if (!cleanUser || !cleanPass) {
      this.errorMessage.set('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }

    this.errorMessage.set('');
    this.isLoading.set(true);
    try {
      await this.auth.login(cleanUser, cleanPass, 'staff');
      await this.router.navigate(['/dashboard'], { replaceUrl: true });
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 403 && err.error?.error) {
          this.errorMessage.set(err.error.error);
        } else if (err.status === 401) {
          this.errorMessage.set('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        } else {
          this.errorMessage.set('ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง');
        }
      } else {
        this.errorMessage.set('ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
