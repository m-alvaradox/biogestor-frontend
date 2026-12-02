export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  dept: string;
}

export interface LoginResponse {
  access: string;
  user: AuthUser;
}

export interface RefreshResponse {
  access: string;
}
