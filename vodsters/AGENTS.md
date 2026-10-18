<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- KYC is toggled by `KYC_ENABLED` in src/lib/kyc-config.ts (currently off): when off, uploads need only no active identity ban (`upload_confirmations` table kept but unused) — keeps KYC code/data intact for re-enabling.
- Site theme is controlled by the shared ThemeProvider and semantic CSS tokens so every page switches consistently without filtering media.
