import { Component, signal, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/api/auth.service';
import { UserService } from '../../services/api/user.service';
import { ManagedUser, RoleOption } from '../../models/api.models';

@Component({
  imports: [CommonModule, FormsModule],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
  standalone: true
})
export class Settings implements OnInit {
  private authService = inject(AuthService);
  private userService = inject(UserService);

  isSaving = signal<boolean>(false);
  saveSuccess = signal<boolean>(false);

  // Phase 18: Admin / User Management. Visible only to ADMIN — the backend
  // independently enforces this with a real 403 for anyone else, this flag
  // only controls whether the panel renders.
  isAdmin = this.authService.getStoredUser()?.role === 'ADMIN';
  currentUserId = this.authService.getStoredUser()?.userId ?? null;
  users = signal<ManagedUser[]>([]);
  roleOptions = signal<RoleOption[]>([]);
  usersLoading = signal(false);
  usersError = signal<string | null>(null);
  savingUserId = signal<number | null>(null);

  // Edit modal state — role/status changes go through an explicit
  // edit → confirm → save flow instead of firing the API the instant a
  // control changes, per the "confirm before an important action" brief.
  // The underlying PATCH /api/users/:id call and its fields are unchanged.
  editingUser = signal<ManagedUser | null>(null);
  draftRoleId = signal<number | null>(null);
  draftIsActive = signal<boolean>(true);
  confirmStep = signal(false);

  toasts = signal<{ id: number; type: 'success' | 'error'; text: string }[]>([]);
  private toastSeq = 0;

  settings = {
    profile: {
      name: 'Admin User',
      email: 'admin@buriramsugar.com',
      role: 'System Administrator',
      phone: '081-234-5678'
    },
    notifications: {
      email: true,
      sms: false,
      system: true,
      harvesting_alerts: true,
      weather_alerts: false
    },
    preferences: {
      theme: 'light',
      language: 'th',
      compactMode: false
    }
  };

  ngOnInit() {
    // Load from local storage if exists
    const saved = localStorage.getItem('scms_settings');
    if (saved) {
      try {
        this.settings = JSON.parse(saved);
      } catch (e) {}
    }

    if (this.isAdmin) this.loadUsers();
  }

  async loadUsers() {
    this.usersLoading.set(true);
    this.usersError.set(null);
    try {
      const [users, roles] = await Promise.all([this.userService.list(), this.userService.roles()]);
      this.users.set(users);
      this.roleOptions.set(roles);
    } catch (err) {
      console.error('Error loading users:', err);
      this.usersError.set('ไม่สามารถโหลดรายชื่อผู้ใช้งานได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      this.usersLoading.set(false);
    }
  }

  openEdit(user: ManagedUser) {
    this.editingUser.set(user);
    this.draftRoleId.set(user.RoleID);
    this.draftIsActive.set(user.IsActive);
    this.confirmStep.set(false);
  }

  closeEdit() {
    this.editingUser.set(null);
    this.confirmStep.set(false);
  }

  get draftHasChanges(): boolean {
    const user = this.editingUser();
    if (!user) return false;
    return this.draftRoleId() !== user.RoleID || this.draftIsActive() !== user.IsActive;
  }

  get draftRoleName(): string {
    return this.roleOptions().find((r) => r.RoleID === this.draftRoleId())?.RoleName || '-';
  }

  requestSave() {
    if (!this.draftHasChanges) {
      this.closeEdit();
      return;
    }
    this.confirmStep.set(true);
  }

  async confirmSave() {
    const user = this.editingUser();
    if (!user) return;
    const changes: { roleId?: number; isActive?: boolean } = {};
    if (this.draftRoleId() !== user.RoleID) changes.roleId = this.draftRoleId()!;
    if (this.draftIsActive() !== user.IsActive) changes.isActive = this.draftIsActive();

    this.savingUserId.set(user.UserID);
    try {
      const updated = await this.userService.update(user.UserID, changes);
      this.users.update((list) => list.map((u) => (u.UserID === updated.UserID ? updated : u)));
      this.pushToast('success', `บันทึกการเปลี่ยนแปลงของ ${updated.Username} เรียบร้อยแล้ว`);
      this.closeEdit();
    } catch (err: any) {
      console.error('Error updating user:', err);
      this.pushToast('error', err?.error?.error || 'ไม่สามารถบันทึกการเปลี่ยนแปลงได้');
      this.confirmStep.set(false);
    } finally {
      this.savingUserId.set(null);
    }
  }

  pushToast(type: 'success' | 'error', text: string) {
    const id = ++this.toastSeq;
    this.toasts.update((list) => [...list, { id, type, text }]);
    setTimeout(() => this.dismissToast(id), 4000);
  }

  dismissToast(id: number) {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  saveSettings() {
    this.isSaving.set(true);
    this.saveSuccess.set(false);
    
    // Simulate API call
    setTimeout(() => {
      localStorage.setItem('scms_settings', JSON.stringify(this.settings));
      this.isSaving.set(false);
      this.saveSuccess.set(true);
      
      // Hide success message after 3 seconds
      setTimeout(() => this.saveSuccess.set(false), 3000);
    }, 800);
  }
}
