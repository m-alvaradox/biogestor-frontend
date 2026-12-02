import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap, tap } from 'rxjs';

import { AuthUser, LoginCredentials, LoginResponse } from './auth.models';

export type { LoginCredentials } from './auth.models';

const AUTH_URL = '/api/v1/auth';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly accessToken = signal<string | null>(null);
  private readonly currentUser = signal<AuthUser | null>(null);

  readonly user = this.currentUser.asReadonly();

  readonly isAuthenticated = computed(
    () => this.accessToken() !== null && this.currentUser() !== null,
  );

  login(credentials: LoginCredentials): Observable<void> {
    return this.prepareCsrf().pipe(
      switchMap(() =>
        this.http.post<LoginResponse>(`${AUTH_URL}/login/`, credentials, { withCredentials: true }),
      ),
      tap((response) => {
        this.accessToken.set(response.access);
        this.currentUser.set(response.user);
      }),
      map(() => undefined),
    );
  }

  logout(): Observable<void> {
    return this.prepareCsrf().pipe(
      switchMap(() => this.http.post<void>(`${AUTH_URL}/logout/`, null, { withCredentials: true })),
      tap(() => this.clearSession()),
    );
  }

  getAccessToken(): string | null {
    return this.accessToken();
  }

  clearSession(): void {
    this.accessToken.set(null);
    this.currentUser.set(null);
  }

  private prepareCsrf(): Observable<void> {
    return this.http
      .get<{ csrf_token: string }>(`${AUTH_URL}/csrf/`, { withCredentials: true })
      .pipe(map(() => undefined));
  }
}
