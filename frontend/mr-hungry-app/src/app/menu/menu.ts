import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { CartStateService } from '../services/cart-state.service';
import { getLoggedInUser } from '../auth-session';

export interface DishItem {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  available: boolean;
}

interface ApiCategory {
  id: number;
  name: string;
}

interface ApiMenuItem {
  id: number;
  category_id: number;
  category_name?: string;
  name: string;
  description: string | null;
  price: number | string;
  is_available: number | boolean;
}

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './menu.html',
  styleUrl: './menu.css'
})
export class Menu implements OnInit {
  private readonly apiBase = 'http://localhost:5000';

  categories: string[] = ['All'];
  selectedCategory = 'All';
  lastAddedName = '';
  authNotice = '';
  dishes: DishItem[] = [];

  constructor(
    private http: HttpClient,
    public cartState: CartStateService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadMenuFromApi();
  }

  loadMenuFromApi(): void {
    this.http.get<ApiCategory[]>(`${this.apiBase}/api/categories`).subscribe({
      next: (cats) => {
        const names = Array.isArray(cats)
          ? cats.map((c) => String(c.name || '').trim()).filter(Boolean)
          : [];
        this.categories = ['All', ...names];
        this.cdr.detectChanges();
      },
      error: () => {
        this.categories = ['All', 'Rice Meals', 'Burgers', 'Wings & Sides', 'Drinks'];
      }
    });

    this.http.get<ApiMenuItem[]>(`${this.apiBase}/api/menu-items`).subscribe({
      next: (items) => {
        if (!Array.isArray(items)) return;

        this.dishes = items.map((row) => {
          const parsedPrice = Number(row.price);
          const avail =
            row.is_available === true ||
            row.is_available === 1 ||
            Number(row.is_available) === 1;

          return {
            id: Number(row.id),
            name: String(row.name || '').trim(),
            description: String(row.description || '').trim(),
            price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
            category: String(row.category_name || '').trim() || 'Uncategorized',
            available: avail
          };
        });

        this.cdr.detectChanges();
      },
      error: () => {
        // Keep existing dishes array if backend request fails
      }
    });
  }

  get isLoggedIn(): boolean {
    return Boolean(getLoggedInUser()?.id);
  }

  get filteredDishes(): DishItem[] {
    if (this.selectedCategory === 'All') {
      return this.dishes;
    }
    return this.dishes.filter((d) => d.category === this.selectedCategory);
  }

  selectCategory(category: string): void {
    this.selectedCategory = category;
    this.cdr.detectChanges();
  }

  addToCart(dish: DishItem): void {
    this.authNotice = '';

    if (!this.isLoggedIn) {
      this.authNotice = 'Please sign in first to add items to your cart.';
      this.cdr.detectChanges();
      this.router.navigate(['/login']);
      return;
    }

    if (!dish.available) return;
    this.cartState.addItem(dish, 1);
    this.lastAddedName = dish.name;
    this.cdr.detectChanges();
  }

  proceedToCheckout(): void {
    this.authNotice = '';

    if (!this.isLoggedIn) {
      this.authNotice = 'Please sign in first before proceeding to checkout.';
      this.cdr.detectChanges();
      this.router.navigate(['/login']);
      return;
    }

    this.router.navigate(['/cart']);
  }

  goToLogin(): void {
    this.router.navigate(['/login']);
  }
} 