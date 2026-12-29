export interface AuthUser {
  id: string;
  fullName: string;
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  avatar: string | null;
  status: "active" | "blocked";
}

export interface SignupData {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export type Result = { success: boolean; message: string };

export interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Practising without an account: progress stays on this device only. */
  isGuest: boolean;
  continueAsGuest: () => void;
  signup: (data: SignupData) => Promise<Result>;
  login: (identifier: string, password: string) => Promise<Result>;
  /** Returns false when the server response had no session token. */
  startVerifiedSession: (remoteUser: Record<string, unknown>, sessionToken?: string) => boolean;
  logout: () => void;
  updateProfile: (updates: Partial<Pick<AuthUser, "fullName" | "avatar">>) => Promise<Result>;
  /** Deletes the account on the server, then everything about it on this device. */
  deleteAccount: () => Promise<Result>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<Result>;
}
