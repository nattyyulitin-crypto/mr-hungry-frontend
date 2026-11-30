import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { API_URL } from '../config';
import { getLoggedInUser } from '../auth-session';
import { CartStateService } from '../services/cart-state.service';

interface ApiMenuItem {
  id: number;
  name: string;
  description: string | null;
  price: number | string;
  category_name?: string;
  image_url: string | null;
  is_available: number | boolean;
}

interface DishCard {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
  available: boolean;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home implements OnInit, OnDestroy {
  readonly highlights = [
    { icon: '💸', label: 'No commission' },
    { icon: '👀', label: 'Guest mode' },
    { icon: '⏱️', label: 'Live tracking' },
    { icon: '💳', label: 'Pay your way' },
    { icon: '📍', label: 'Live map' },
    { icon: '🧾', label: 'Digital receipt' }
  ];

  readonly values = [
    { icon: '🍽️', title: 'Order at your table', text: 'Pick dishes and send your order from your own phone.' },
    { icon: '⏱️', title: 'Know your wait', text: 'Staff set a waiting time and you follow every status.' },
    { icon: '📍', title: 'Find us easily', text: 'See the restaurant and your own position on the map.' }
  ];

  readonly placeholders = ['🍔', '🍚', '🍟'];

  featured: DishCard[] = [];
  heroDishes: DishCard[] = [];
  bannerDishes: DishCard[] = [];
  toast = '';

  private toastTimer: any = null;

  constructor(
    private http: HttpClient,
    private router: Router,
    private cart: CartStateService,
    private cdr: ChangeDetectorRef
  ) {}

  get user() {
    return getLoggedInUser();
  }

  get role(): string {
    return String(this.user?.role || '').toLowerCase();
  }

  get isGuest(): boolean {
    return !this.user?.id;
  }

  get firstName(): string {
    return String(this.user?.name || '').split(' ')[0];
  }

  ngOnInit(): void {
    this.http.get<ApiMenuItem[]>(`${API_URL}/api/menu-items`).subscribe({
      next: (rows) => {
        const all = (Array.isArray(rows) ? rows : [])
          .map((row) => this.toCard(row))
          .filter((dish) => dish.available);

        const withImage = all.filter((dish) => dish.imageUrl);
        const withoutImage = all.filter((dish) => !dish.imageUrl);
        const ordered = [...withImage, ...withoutImage];

        this.featured = ordered.slice(0, 4);
        this.heroDishes = withImage.slice(0, 3);

        const rest = ordered.slice(4, 6);
        this.bannerDishes = rest.length ? rest : ordered.slice(0, 2);

        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  ngOnDestroy(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
  }

  private toCard(row: ApiMenuItem): DishCard {
    const price = Number(row.price);
    return {
      id: Number(row.id),
      name: String(row.name || '').trim(),
      description: String(row.description || '').trim(),
      price: Number.isFinite(price) ? price : 0,
      category: String(row.category_name || '').trim() || 'Dish',
      imageUrl: row.image_url ? String(row.image_url) : null,
      available: Number(row.is_available) === 1 || row.is_available === true
    };
  }

  emoji(dish: DishCard): string {
    const text = `${dish.name} ${dish.category}`.toLowerCase();
    const rules: [RegExp, string][] = [
      [/burger/, '🍔'],
      [/wing|chicken/, '🍗'],
      [/sisig|rice|tapa|silog/, '🍚'],
      [/pasta|spaghetti|carbonara/, '🍝'],
      [/fries|sides/, '🍟'],
      [/sundae|ice cream|dessert/, '🍨'],
      [/salad/, '🥗'],
      [/sandwich|hungarian|sausage/, '🥪'],
      [/quesadilla|taco|nachos/, '🌮'],
      [/drink|tea|cooler|coffee|macchiato|juice|soda/, '🥤']
    ];

    for (const [pattern, icon] of rules) {
      if (pattern.test(text)) return icon;
    }
    return '🍽️';
  }

  addToCart(dish: DishCard, event: Event): void {
    event.stopPropagation();

    if (this.isGuest) {
      this.router.navigate(['/login']);
      return;
    }
    if (this.role !== 'customer') {
      this.router.navigate(['/menu']);
      return;
    }
    if (!dish.available) return;

    this.cart.addItem({ id: dish.id, name: dish.name, price: dish.price, category: dish.category }, 1);
    this.showToast(`${dish.name} added to cart`);
  }

  openMenu(): void {
    this.router.navigate(['/menu']);
  }

  private showToast(text: string): void {
    this.toast = text;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = '';
      this.cdr.detectChanges();
    }, 2500);
  }
}