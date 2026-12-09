import type { FileRecord } from "@paysplit/db";

/** What the API needs from the outside world. Real implementations live in adapters.ts; tests pass fakes. */
export type ClerkMember = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  publicMetadata: unknown;
};

export type NewAvatar = Omit<FileRecord, "id" | "purpose" | "createdAt">;

export type Services = {
  /** The Clerk user id behind a session token, or null if the token is missing, expired or forged. */
  verifySession(token: string): Promise<string | null>;
  getMember(userId: string): Promise<ClerkMember | null>;
  /** Mirrors the current photo URL into Clerk so every signed-in page can show it without a database call. */
  setAvatarUrl(userId: string, url: string | null): Promise<void>;
  avatars: {
    find(ownerId: string): Promise<FileRecord | null>;
    save(avatar: NewAvatar): Promise<FileRecord>;
    remove(ownerId: string): Promise<void>;
  };
  storage: {
    put(pathname: string, data: Buffer, contentType: string): Promise<{ url: string }>;
    remove(url: string): Promise<void>;
  };
};
