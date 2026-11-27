import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { getLoggedInUser } from '../auth-session';

interface OrderItemRow {
  id?: number;
  order_id?: number;
  item_id?: number;
  item_name?: string;
  name?: string;
  quantity: number;
  price: number | string;
}

interface AdminOrderRow {
  id: number;
  customer_id: number;
  total_amount: number | string;
  payment_method: string;
  payment_proof: string | null;
  status: string;
  created_at?: string;
  items?: OrderItemRow[];
}

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  created_at?: string;
}

interface CategoryRow {
  id: number;
  name: string;
  created_at?: string;
}

interface MenuItemRow {
  id: number;
  category_id: number;
  category_name?: string;
  name: string;
  description: string | null;
  price: number | string;
  image_url: string | null;
  is_available: number | boolean;
  created_at?: string;
}

interface LoginLogRow {
  id: number;
  user_id: number | null;
  email: string;
  role: string | null;
  status: string;
  message: string | null;
  created_at: string;
}

interface OrderLogRow {
  id: number;
  order_id: number;
  action: string;
  details: string | null;
  created_at: string;
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin.html',
  styleUrl: './admin.css'
})
export class Admin implements OnInit {
  private readonly apiBase = 'http://localhost:5000';

  activeTab: 'orders' | 'menu' | 'users' | 'logs' = 'orders';
  statusFilter = 'all';
  paymentFilter = 'all';

  orders: AdminOrderRow[] = [];
  selectedOrder: AdminOrderRow | null = null;
  users: AdminUserRow[] = [];
  categories: CategoryRow[] = [];
  menuItems: MenuItemRow[] = [];
  loginLogs: LoginLogRow[] = [];
  orderLogs: OrderLogRow[] = [];

  // Category form
  newCategoryName = '';

  // Staff form
  staffForm = { name: '', email: '', password: '' };

  // Menu item form (Add / Edit)
  editingItemId: number | null = null;
  itemForm = {
    category_id: 1,
    name: '',
    description: '',
    price: 0,
    image_url: '',
    is_available: true
  };

  loading = false;
  message = '';
  errorMessage = '';

  readonly orderStatuses = ['received', 'preparing', 'ready', 'completed', 'cancelled'];

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const user = getLoggedInUser();

    if (!user?.id) {
      this.router.navigate(['/login']);
      return;
    }

    if (String(user.role || '').toLowerCase() !== 'admin') {
      this.router.navigate(['/']);
      return;
    }

    this.loadAll();
  }

  toAmount(value: unknown): number {
    const num = Number(value);
    return Number.isFinite(num) ? num : 0;
  }

  isAvailable(val: number | boolean): boolean {
    return val === true || val === 1 || Number(val) === 1;
  }

  get filteredOrders(): AdminOrderRow[] {
    return this.orders.filter((order) => {
      const matchesStatus =
        this.statusFilter === 'all' ||
        String(order.status || '').toLowerCase() === this.statusFilter;

      const matchesPayment =
        this.paymentFilter === 'all' ||
        String(order.payment_method || '').toLowerCase() === this.paymentFilter;

      return matchesStatus && matchesPayment;
    });
  }

  get completedSalesTotal(): number {
    return this.orders
      .filter((o) => String(o.status || '').toLowerCase() === 'completed')
      .reduce((sum, o) => sum + this.toAmount(o.total_amount), 0);
  }

  get completedOrdersCount(): number {
    return this.orders.filter((o) => String(o.status || '').toLowerCase() === 'completed').length;
  }

  get pendingGcashCount(): number {
    return this.orders.filter(
      (o) =>
        String(o.payment_method || '').toLowerCase() === 'gcash' &&
        ['received', 'preparing'].includes(String(o.status || '').toLowerCase())
    ).length;
  }

  loadAll(): void {
    this.loading = true;
    this.errorMessage = '';
    this.cdr.detectChanges();

    this.http.get<AdminOrderRow[]>(`${this.apiBase}/api/admin/orders`).subscribe({
      next: (rows) => {
        this.orders = Array.isArray(rows) ? rows : [];
        if (this.orders.length > 0) {
          const currentId = this.selectedOrder?.id;
          this.selectedOrder = this.orders.find((o) => o.id === currentId) || this.orders[0];
        } else {
          this.selectedOrder = null;
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err?.error?.message || 'Failed to load orders.';
        this.cdr.detectChanges();
      }
    });

    this.http.get<AdminUserRow[]>(`${this.apiBase}/api/admin/users`).subscribe({
      next: (rows) => {
        this.users = Array.isArray(rows) ? rows : [];
        this.cdr.detectChanges();
      },
      error: () => {}
    });

    this.http.get<CategoryRow[]>(`${this.apiBase}/api/categories`).subscribe({
      next: (rows) => {
        this.categories = Array.isArray(rows) ? rows : [];
        if (this.categories.length > 0 && !this.editingItemId) {
          this.itemForm.category_id = this.categories[0].id;
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });

    this.http.get<MenuItemRow[]>(`${this.apiBase}/api/menu-items`).subscribe({
      next: (rows) => {
        this.menuItems = Array.isArray(rows) ? rows : [];
        this.cdr.detectChanges();
      },
      error: () => {}
    });

    this.http
      .get<{ loginLogs: LoginLogRow[]; orderLogs: OrderLogRow[] }>(`${this.apiBase}/api/admin/logs`)
      .subscribe({
        next: (data) => {
          this.loginLogs = Array.isArray(data?.loginLogs) ? data.loginLogs : [];
          this.orderLogs = Array.isArray(data?.orderLogs) ? data.orderLogs : [];
          this.cdr.detectChanges();
        },
        error: () => {}
      });
  }

  selectOrder(order: AdminOrderRow): void {
    this.selectedOrder = order;
    this.cdr.detectChanges();
  }

  updateOrderStatus(order: AdminOrderRow, newStatus: string): void {
    this.message = '';
    this.errorMessage = '';

    this.http
      .patch<{ message: string; status: string }>(
        `${this.apiBase}/api/orders/${order.id}/status`,
        { status: newStatus }
      )
      .subscribe({
        next: () => {
          order.status = newStatus;
          this.message = `Order #${order.id} status updated to "${newStatus}".`;
          this.loadAll();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Failed to update order status.';
          this.cdr.detectChanges();
        }
      });
  }

  toggleUserStatus(user: AdminUserRow): void {
    this.message = '';
    this.errorMessage = '';

    const nextStatus =
      String(user.status || '').toLowerCase() === 'disabled' ? 'active' : 'disabled';

    this.http
      .patch<{ message: string; status: string }>(
        `${this.apiBase}/api/users/${user.id}/status`,
        { status: nextStatus }
      )
      .subscribe({
        next: () => {
          user.status = nextStatus;
          this.message = `${user.name} (${user.email}) is now ${nextStatus}.`;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Failed to update account status.';
          this.cdr.detectChanges();
        }
      });
  }

  createStaff(): void {
    this.message = '';
    this.errorMessage = '';

    const payload = {
      name: this.staffForm.name.trim(),
      email: this.staffForm.email.trim(),
      password: this.staffForm.password
    };

    if (!payload.name || !payload.email || !payload.password) {
      this.errorMessage = 'Please fill in the staff name, email, and password.';
      return;
    }

    this.http.post(`${this.apiBase}/api/admin/staff`, payload).subscribe({
      next: () => {
        this.message = `Staff account created for ${payload.name}.`;
        this.staffForm = { name: '', email: '', password: '' };
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Failed to create staff account.';
        this.cdr.detectChanges();
      }
    });
  }

  addCategory(): void {
    const trimmed = this.newCategoryName.trim();
    if (!trimmed) return;

    this.message = '';
    this.errorMessage = '';

    this.http.post(`${this.apiBase}/api/admin/categories`, { name: trimmed }).subscribe({
      next: () => {
        this.newCategoryName = '';
        this.message = `Category "${trimmed}" added.`;
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Failed to add category.';
        this.cdr.detectChanges();
      }
    });
  }

  deleteCategory(cat: CategoryRow): void {
    this.message = '';
    this.errorMessage = '';

    this.http.delete(`${this.apiBase}/api/admin/categories/${cat.id}`).subscribe({
      next: () => {
        this.message = `Category "${cat.name}" deleted.`;
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Failed to delete category.';
        this.cdr.detectChanges();
      }
    });
  }

  startEditItem(item: MenuItemRow): void {
    this.editingItemId = item.id;
    this.itemForm = {
      category_id: Number(item.category_id),
      name: item.name,
      description: item.description || '',
      price: this.toAmount(item.price),
      image_url: item.image_url || '',
      is_available: this.isAvailable(item.is_available)
    };
  }

  resetItemForm(): void {
    this.editingItemId = null;
    this.itemForm = {
      category_id: this.categories[0]?.id || 1,
      name: '',
      description: '',
      price: 0,
      image_url: '',
      is_available: true
    };
  }

  saveMenuItem(): void {
    this.message = '';
    this.errorMessage = '';

    const payload = {
      category_id: Number(this.itemForm.category_id),
      name: this.itemForm.name.trim(),
      description: this.itemForm.description.trim(),
      price: this.toAmount(this.itemForm.price),
      image_url: this.itemForm.image_url.trim() || null,
      is_available: this.itemForm.is_available ? 1 : 0
    };

    if (!payload.name || payload.price < 0) {
      this.errorMessage = 'Please provide a valid item name and price.';
      return;
    }

    const req$ = this.editingItemId
      ? this.http.put(`${this.apiBase}/api/admin/menu-items/${this.editingItemId}`, payload)
      : this.http.post(`${this.apiBase}/api/admin/menu-items`, payload);

    req$.subscribe({
      next: () => {
        this.message = this.editingItemId ? 'Menu item updated.' : 'Menu item added.';
        this.resetItemForm();
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Failed to save menu item.';
        this.cdr.detectChanges();
      }
    });
  }

  quickUpdatePrice(item: MenuItemRow, newPriceInput: string): void {
    const nextPrice = Number(newPriceInput);
    if (!Number.isFinite(nextPrice) || nextPrice < 0) {
      this.errorMessage = 'Invalid price value.';
      return;
    }

    this.message = '';
    this.errorMessage = '';

    this.http
      .patch(`${this.apiBase}/api/admin/menu-items/${item.id}/price`, { price: nextPrice })
      .subscribe({
        next: () => {
          item.price = nextPrice;
          this.message = `Updated price for "${item.name}" to ₱${nextPrice.toFixed(2)}.`;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Failed to update price.';
          this.cdr.detectChanges();
        }
      });
  }

  toggleAvailability(item: MenuItemRow): void {
    const nextAvail = !this.isAvailable(item.is_available);

    this.message = '';
    this.errorMessage = '';

    this.http
      .patch(`${this.apiBase}/api/admin/menu-items/${item.id}/availability`, {
        is_available: nextAvail
      })
      .subscribe({
        next: () => {
          item.is_available = nextAvail ? 1 : 0;
          this.message = `"${item.name}" is now ${nextAvail ? 'Available' : 'Unavailable'}.`;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Failed to update availability.';
          this.cdr.detectChanges();
        }
      });
  }

  deleteMenuItem(item: MenuItemRow): void {
    this.message = '';
    this.errorMessage = '';

    this.http.delete(`${this.apiBase}/api/admin/menu-items/${item.id}`).subscribe({
      next: () => {
        this.message = `Deleted "${item.name}".`;
        if (this.editingItemId === item.id) {
          this.resetItemForm();
        }
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Failed to delete menu item.';
        this.cdr.detectChanges();
      }
    });
  }
}