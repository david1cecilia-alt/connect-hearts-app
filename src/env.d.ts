/// <reference types="vite/client" />

// Variables de los dos miembros (ver .env.example).
interface ImportMetaEnv {
  readonly VITE_MEMBER_A_EMAIL?: string;
  readonly VITE_MEMBER_A_NAME?: string;
  readonly VITE_MEMBER_A_FEMININE?: string;
  readonly VITE_MEMBER_B_EMAIL?: string;
  readonly VITE_MEMBER_B_NAME?: string;
  readonly VITE_MEMBER_B_FEMININE?: string;
  readonly VITE_VAPID_PUBLIC_KEY?: string;
}
