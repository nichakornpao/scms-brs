import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { FarmerAuthService } from '../../core/farmer-auth.service';

@Component({
  selector: 'fp-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './farmer-login.html',
  styleUrl: './farmer-login.scss',
})
export class FarmerLogin {
  private auth = inject(FarmerAuthService);
  private router = inject(Router);

  citizenId = '';
  password = '';
  passwordVisible = signal(false);
  isLoading = signal(false);
  errorMessage = signal('');

  togglePassword() {
    this.passwordVisible.update((v) => !v);
  }

  async submit() {
    const cleanId = this.citizenId.replace(/[\s\-]/g, '').trim();
    const cleanPass = this.password.trim();

    if (!cleanId || !cleanPass) {
      this.errorMessage.set('กรุณากรอกเลขบัตรประชาชน 13 หลัก และรหัสผ่าน (เลขท้าย 5 ตัว)');
      return;
    }
    if (!/^\d{13}$/.test(cleanId)) {
      this.errorMessage.set('เลขบัตรประชาชนต้องเป็นตัวเลขครบ 13 หลัก');
      return;
    }

    this.errorMessage.set('');
    this.isLoading.set(true);
    try {
      await this.auth.login(cleanId, cleanPass);
      await this.router.navigate(['/home'], { replaceUrl: true });
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 403 && err.error?.error) {
          this.errorMessage.set(err.error.error);
        } else if (err.status === 401) {
          this.errorMessage.set('เลขบัตรประชาชนหรือรหัสผ่านไม่ถูกต้อง หรือยังไม่ได้ลงทะเบียนกับ BRR');
        } else {
          this.errorMessage.set('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
        }
      } else {
        this.errorMessage.set('เกิดข้อผิดพลาดในการเข้าสู่ระบบ');
      }
    } finally {
      this.isLoading.set(false);
    }
  }
}
