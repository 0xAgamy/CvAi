import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Navbar {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly hostElement = inject(ElementRef<HTMLElement>);

  readonly user = this.auth.user; // signal
  readonly menuOpen = signal(false);
  readonly profileMenuOpen = signal(false);

  toggleMenu() {
    this.menuOpen.update((open) => !open);
  }

  closeMenu() {
    this.menuOpen.set(false);
  }

  toggleProfileMenu() {
    this.profileMenuOpen.update((open) => !open);
  }

  closeProfileMenu() {
    this.profileMenuOpen.set(false);
  }

  /** Up to two letters from the display name, for the avatar fallback. */
  initialsFor(name: string): string {
    return (name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('') || '?').toUpperCase();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.profileMenuOpen() && !this.hostElement.nativeElement.contains(event.target)) {
      this.closeProfileMenu();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeProfileMenu();
    this.closeMenu();
  }

  async logout() {
    this.auth.logout();
    this.closeMenu();
    this.closeProfileMenu();
    await this.router.navigate(['/']);
  }
}