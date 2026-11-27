import { ChangeDetectorRef, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { MrHungryApiService } from '../services/mr-hungry-api.service';
import { CartStateService } from '../services/cart-state.service';
import { getLoggedInUser } from '../auth-session';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './cart.html',
  styleUrl: './cart.css'
})
export class Cart {
  paymentMethod: 'counter' | 'gcash' = 'counter';
  paymentProof = '';
  gcashQrUrl = 'assets/gcash-qr.png';
  qrLoadFailed = false;
  isSubmitting = false;
  message = '';
  errorMessage = '';
  lastOrderId: number | null = null;

  constructor(
    public cartState: CartStateService,
    private api: MrHungryApiService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  get isLoggedIn(): boolean {
    return Boolean(getLoggedInUser()?.id);
  }

  onPaymentMethodChange(): void {
    this.errorMessage = '';
    if (this.paymentMethod === 'counter') {
      this.paymentProof = '';
    }
    this.cdr.detectChanges();
  }

  onQrImageError(): void {
    this.qrLoadFailed = true;
    this.cdr.detectChanges();
  }

  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  updateQuantity(index: number, delta: number): void {
    this.cartState.updateQuantity(index, delta);
    this.cdr.detectChanges();
  }

  removeItem(index: number): void {
    this.cartState.removeItem(index);
    this.cdr.detectChanges();
  }

  clearCart(): void {
    this.cartState.clearCart();
    this.cdr.detectChanges();
  }

  placeOrder(): void {
    this.message = '';
    this.errorMessage = '';

    const user = getLoggedInUser();
    if (!user?.id) {
      this.errorMessage = 'Please log in first before placing your order.';
      this.cdr.detectChanges();
      return;
    }

    if (this.cartState.items.length === 0) {
      this.errorMessage = 'No items to place order. Go back to Menu to add dishes.';
      this.cdr.detectChanges();
      return;
    }

    const trimmedRef = this.paymentProof.trim();
    if (this.paymentMethod === 'gcash' && !trimmedRef) {
      this.errorMessage = 'Please enter your GCash reference number after paying via QR.';
      this.cdr.detectChanges();
      return;
    }

    const payloadItems = this.cartState.items
      .map((item) => ({
        id: Number(item.id),
        name: item.name,
        quantity: Math.max(1, Number(item.quantity) || 1)
      }))
      .filter((item) => Number.isInteger(item.id) && item.id > 0);

    if (payloadItems.length === 0) {
      this.errorMessage = 'Invalid cart items found. Please re-add from Menu.';
      this.cdr.detectChanges();
      return;
    }

    const orderTotal = this.cartState.totalAmount;

    this.isSubmitting = true;
    this.cdr.detectChanges();

    this.api
      .createOrder({
        customerId: Number(user.id),
        paymentMethod: this.paymentMethod,
        paymentProof: this.paymentMethod === 'gcash' ? trimmedRef : null,
        items: payloadItems
      })
      .pipe(
        timeout(10000),
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (res: any) => {
          this.lastOrderId = res?.order?.id ?? null;
          const finalAmount = Number(res?.order?.totalAmount ?? orderTotal);
          this.message = `Order placed successfully! Order #${res?.order?.id ?? ''} — Total: ₱${finalAmount.toFixed(2)}`;
          this.paymentProof = '';
          this.isSubmitting = false;
          this.cartState.clearCart();
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.errorMessage =
            err?.name === 'TimeoutError'
              ? 'Request timed out. Check if backend server (port 5000) is running.'
              : err?.error?.message || `Failed to place order (${err?.status || 'error'}).`;
          this.cdr.detectChanges();
        }
      });
  }
}