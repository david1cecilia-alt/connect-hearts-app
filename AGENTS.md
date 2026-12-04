- The project is no longer edited in Lovable: it deploys from `main` to Vercel and uses its own Supabase project. Keep `main` in a working state.
- Never commit secrets. VAPID keys and the push webhook secret live in Supabase Vault; the service role key only in Vercel.

- Keep private-account authorization in database-enforced allowlists and server-only invitation flows, because UI-only access controls are insufficient.
- Keep home-screen installation manifest-only until offline support is explicitly requested, because shared data requires an internet connection.
- Resolve personal character imagery by its owning profile and retain existing persisted character IDs, so both partners see the same outfit without changing shared-data behavior.
