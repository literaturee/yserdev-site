# NEXT Store — WebView + API de keys

Este projeto reaproveita o site existente sem trocar a página inicial.

- Interface enviada, atualizada para validar keys: `/apk/` (WebView abre `https://yserdev-site.vercel.app/apk/`).
- Gerador de keys: `/admin.html` (protegido pelo segredo administrativo guardado no servidor).
- API usada pelo APK: `POST /api/keys/validate`.
- Gerador server-side: `POST /api/keys/generate`.

## Banco e variáveis

É necessário um banco Postgres persistente. Depois de criar/vincular o banco no Vercel, configure `KEY_HASH_SECRET` e `ADMIN_API_SECRET` nas Environment Variables do projeto. O código reconhece `DATABASE_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL` ou `POSTGRES_URL_NON_POOLING` do provedor. Execute `db/schema.sql` no console SQL do banco. Crie os segredos fora do código com `openssl rand -hex 32`; nunca os inclua no APK ou no Git.

O deploy deve atualizar `/apk/` e as duas funções API no mesmo projeto. A home existente não é substituída. O identificador de dispositivo é gerado pelo WebView e salvo em localStorage; limpar os dados do app/reinstalar pode mudar esse identificador e exigir reset administrativo.

## APK Android

O projeto nativo está em `android-webview/`. `MainActivity` carrega o site por HTTPS, habilita JavaScript/DOM storage e não permite tráfego HTTP simples. Após instalar Android SDK Platform 35 e Gradle 8.9, compile com:

```sh
cd android-webview
./gradlew assembleDebug
```

APK debug: `android-webview/app/build/outputs/apk/debug/app-debug.apk`. Esse APK carrega o app remoto, então as atualizações do HTML entram pelo deploy do Vercel sem recompilar o APK. A API e o APK ainda dependem de publicação/configuração do banco para autenticação funcionar.
