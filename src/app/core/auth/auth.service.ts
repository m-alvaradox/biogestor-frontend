import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  Observable,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';

import { AuthUser, LoginCredentials, LoginResponse } from './auth.models';
import { PermissionRequirement, userAllows } from './permissions';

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

  private refreshInFlight: Observable<string> | null = null;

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

  refresh(): Observable<string> {
    this.refreshInFlight ??= this.prepareCsrf().pipe(
      switchMap(() =>
        this.http.post<{ access: string }>(`${AUTH_URL}/refresh/`, null, { withCredentials: true }),
      ),
      switchMap(({ access }) =>
        this.http
          .get<AuthUser>(`${AUTH_URL}/me/`, {
            headers: { Authorization: `Bearer ${access}` },
          })
          .pipe(
            tap((user) => {
              this.accessToken.set(access);
              this.currentUser.set(user);
            }),
            map(() => access),
          ),
      ),
      catchError((error: unknown) => {
        this.clearSession();
        return throwError(() => error);
      }),
      finalize(() => {
        this.refreshInFlight = null;
      }),
      shareReplay(1),
    );

    return this.refreshInFlight;
  }

  restoreSession(): Observable<boolean> {
    if (this.isAuthenticated()) {
      return of(true);
    }

    return this.refresh().pipe(
      map(() => true),
      catchError(() => {
        this.clearSession();
        return of(false);
      }),
    );
  }

  allows(requirement: PermissionRequirement): boolean {
    return userAllows(this.user(), requirement);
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
