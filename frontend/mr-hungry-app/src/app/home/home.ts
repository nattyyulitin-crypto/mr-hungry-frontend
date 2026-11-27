import { Component, DoCheck } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthUser, getLoggedInUser } from '../auth-session';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './home.html',
  styleUrls: ['./home.css']
})
export class Home implements DoCheck {
  currentUser: AuthUser | null = null;

  constructor() {
    this.currentUser = getLoggedInUser();
  }

  ngDoCheck(): void {
    this.currentUser = getLoggedInUser();
  }
}