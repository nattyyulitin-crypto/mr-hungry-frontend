import { Component, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { clearLoggedInUser, getLoggedInUser, isLoggedInAdmin } from './auth-session';
import { CartStateService } from './services/cart-state.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  profileMenuOpen = false;

  constructor(
    public cartState: CartStateService,
    private router: Router,
    private host: ElementRef
  ) {}

  get currentUser() {
    return getLoggedInUser();
  }

  get isLoggedIn(): boolean {
    return Boolean(this.currentUser?.id);
  }

  get isAdmin(): boolean {
    return isLoggedInAdmin();
  }

  get isStaff(): boolean {
    return String(this.currentUser?.role || '').trim().toLowerCase() === 'staff';
  }

  get showCart(): boolean {
    return this.isLoggedIn && !this.isAdmin && !this.isStaff;
  }

  get initial(): string {
    const source = this.currentUser?.name || this.currentUser?.email || 'U';
    return String(source).charAt(0).toUpperCase();
  }

  toggleProfileMenu(): void {
    this.profileMenuOpen = !this.profileMenuOpen;
  }

  closeProfileMenu(): void {
    this.profileMenuOpen = false;
  }

  // Close the account menu when the user clicks anywhere else
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.profileMenuOpen) return;
    const wrap = this.host.nativeElement.querySelector('.profile-wrap');
    if (wrap && !wrap.contains(event.target as Node)) {
      this.profileMenuOpen = false;
    }
  }

  logout(): void {
    clearLoggedInUser();
    this.cartState.clearCart();
    this.profileMenuOpen = false;
    this.router.navigate(['/login']);
  }
}