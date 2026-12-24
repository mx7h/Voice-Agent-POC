import { api } from "./axios";
import type { User } from "@/types";

const signIn = async (path: string, body: unknown): Promise<User> => {
  const { data } = await api.post<User>(path, body);
  return data;
};

export const authApi = {
  // `user` is null for guests; `googleClientId` is null when Google sign-in is not set up.
  me: async (): Promise<{ user: User | null; googleClientId: string | null }> => {
    const { data } = await api.get<{ user: User | null; googleClientId: string | null }>(
      "/auth/me",
    );
    return data;
  },

  register: (account: { name: string; email: string; password: string }) =>
    signIn("/auth/register", account),

  signInWithPassword: (account: { email: string; password: string }) =>
    signIn("/auth/login", account),

  // The address may already have an account with a password. Then either that password is needed
  // to connect Google to it, or `startFresh` to leave that account behind.
  signInWithGoogle: (login: { credential: string; password?: string; startFresh?: boolean }) =>
    signIn("/auth/google", login),

  // Signs out every other device.
  changePassword: (passwords: { currentPassword: string; newPassword: string }) =>
    signIn("/auth/password", passwords),

  signOut: async () => {
    await api.post("/auth/logout");
  },
};
