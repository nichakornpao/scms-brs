import { Component, OnInit } from '@angular/core';
import { RouterOutlet, RouterModule, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs/operators';
import { AuthService } from './services/api/auth.service';
import { LoginResponse } from './models/api.models';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterModule, CommonModule],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App implements OnInit {
  isLoginPage = false;
  isDarkTheme = false;
  currentUser: LoginResponse['user'] | null = null;
  // Sidebar is in-flow on desktop and an off-canvas overlay below the
  // responsive breakpoint (see app.scss); this only controls the overlay
  // state on narrow screens.
  isSidebarOpen = false;

  constructor(private router: Router, private auth: AuthService) {}

  ngOnInit() {
    this.isDarkTheme = this.getSavedTheme();
    this.applyTheme();
    this.currentUser = this.auth.getStoredUser();

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.isLoginPage = event.urlAfterRedirects.includes('/login');
      this.currentUser = this.auth.getStoredUser();
      this.isSidebarOpen = false; // close the mobile drawer on navigation
    });
  }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }

  closeSidebar() {
    this.isSidebarOpen = false;
  }

  logout() {
    this.auth.logout();
    this.currentUser = null;
  }

  onThemeToggle(event: Event) {
    this.isDarkTheme = (event.target as HTMLInputElement).checked;
    this.applyTheme();

    try {
      localStorage.setItem('scms-theme', this.isDarkTheme ? 'dark' : 'light');
    } catch {
      // Theme switching still works if the browser blocks local storage.
    }
  }

  private getSavedTheme(): boolean {
    try {
      const savedTheme = localStorage.getItem('scms-theme');
      if (savedTheme) {
        return savedTheme === 'dark';
      }
    } catch {
      // Fall through to the system preference.
    }

    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  }

  private applyTheme() {
    document.documentElement.classList.toggle('dark-theme', this.isDarkTheme);
    document.documentElement.style.colorScheme = this.isDarkTheme ? 'dark' : 'light';
  }
}
