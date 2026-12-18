export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string | null;
  role: string;
  dept: string;
  is_superuser: boolean;
  permissions: string[];
}

export interface LoginResponse {
  access: string;
  user: AuthUser;
}
