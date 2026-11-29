import { ChangeDetectorRef, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { API_URL } from '../config';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: '../auth/auth.css'
})
export class ForgotPassword {
  email = '';
  isSubmitting = false;
  sent = false;
  message = '';
  errorMessage = '';

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  submit(): void {
    this.message = '';
    this.errorMessage = '';

    const cleanEmail = this.email.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      this.errorMessage = 'Please enter a valid email address.';
      return;
    }

    this.isSubmitting = true;

    this.http.post<any>(`${API_URL}/api/auth/forgot-password`, { email: cleanEmail }).subscribe({
      next: (res) => {
        this.message = res?.message || 'If that email is registered, a reset link has been sent.';
        this.sent = true;
        this.isSubmitting = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Could not send the request. Please try again.';
        this.isSubmitting = false;
        this.cdr.detectChanges();
      }
    });
  }
}