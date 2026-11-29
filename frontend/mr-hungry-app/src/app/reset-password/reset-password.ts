import { ChangeDetectorRef, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL } from '../config';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: '../auth/auth.css'
})
export class ResetPassword {
  token = '';
  password = '';
  confirmPassword = '';
  showPassword = false;
  showConfirm = false;

  isSubmitting = false;
  done = false;
  message = '';
  errorMessage = '';

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
  }

  submit(): void {
    this.errorMessage = '';

    if (this.password.length < 8) {
      this.errorMessage = 'Password must be at least 8 characters.';
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match.';
      return;
    }

    this.isSubmitting = true;

    this.http
      .post<any>(`${API_URL}/api/auth/reset-password`, { token: this.token, password: this.password })
      .subscribe({
        next: (res) => {
          this.message = res?.message || 'Your password was changed.';
          this.done = true;
          this.isSubmitting = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Could not reset your password. Please try again.';
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }
      });
  }
}