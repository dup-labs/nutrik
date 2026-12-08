# Notas para o revisor (Apple e Google)

> Aviso: isto não é aconselhamento jurídico. A política de privacidade e o enquadramento da assinatura B2B devem ser revisados por advogado antes de submeter. O enquadramento nas guidelines da Apple é uma interpretação nossa e **o revisor decide**: preparar plano B (abaixo).

Colar nos campos "App Review Information > Notes" (Apple) e "App access" (Google). Credenciais são placeholders: criar as contas em produção, com dados fictícios, e não expirar a senha.

## Texto para a Apple (App Review Notes), em inglês

Atualizado em 2026-12-07 para a casca Expo. As credenciais do paciente vão nos campos "Sign-In Information"; as duas contas usam a mesma senha (`~/.nutrk-keys/review.pass`), então a nota não leva senha. Quem digita a senha nos campos é o Dup.

```
Nūtrk is a nutrition, workout and mental wellbeing companion. Patients follow meal and workout plans created by their nutritionist or personal trainer, log meals (optional photo), water, workouts, mood and sleep, chat with their professional and join small invite-only friend groups.

The app is a native shell (Expo / React Native) around our authenticated web app at https://app.nutrk.io, with native features: push notifications, haptics, native offline screen with retry, camera/photo picker for meal photos, system browser for external links and OAuth, and deep links (io.nutrk.app://).

DEMO ACCOUNTS (no 2FA, no email confirmation required)
Patient: the account in the Sign-In Information fields (review@nutrk.io).
Professional: review-pro@nutrk.io (same password as the patient account)
The patient is already linked to the professional, has an active meal plan and workout plan, and belongs to a friend group.

HOW TO TEST
1. Sign in as the patient with email and password.
2. Home: daily goals. Meals: open a meal, mark it done, optionally attach a photo (camera or library).
3. Training: open today's workout, log sets and loads. Water and Mind: log water, mood, sleep, breathing.
4. Chat: message the professional. Friends: open the demo group, see the ranking and the group chat.
5. Profile > Settings > Delete account: in-app account deletion (Guideline 5.1.1(v)). Please do not delete the demo accounts; to test deletion, sign up with a new email.
6. Professional account: patients list, plan editing, messages, agenda.

IN-APP PURCHASE / PAYMENTS
The app offers no in-app purchases and sells nothing to patients; it is free for patients. Professionals (nutritionists and personal trainers) hold a B2B subscription to the professional dashboard, contracted and managed outside the app on our website. In the iOS app there is no price, no purchase button, no link and no call to action to buy or to leave the app to pay (Guideline 3.1.1). Professionals who already have an account simply sign in (3.1.3(b)). If you consider that insufficient, please tell us what you need and we will adjust.

PRIVACY
Privacy policy: https://app.nutrk.io/privacidade · Terms: https://app.nutrk.io/termos · Account deletion: https://app.nutrk.io/excluir-conta
Health data is typed by the user; we do not use HealthKit. No tracking and no ads (no ATT prompt). Camera and photo access are requested only when attaching a photo.

MEDICAL DISCLAIMER
Nūtrk does not diagnose, treat or give automated medical advice. Plans are created by licensed professionals (CRN/CREF in Brazil). This is stated in the Terms and in the listing.

USER-GENERATED CONTENT (Guideline 1.2)
Chat exists only between a patient and the professional they linked to by invite code, and inside small invite-only friend groups. Any message or user can be reported or blocked (long-press a message, or open a member's profile). Blocking closes the chat on both sides and hides the blocked user's content. Reports reach our moderation team at app@nutrk.io and are reviewed within 24 hours. The terms forbid objectionable content.

Contact: app@nutrk.io
```

## Texto para o Google (App access / declarações)

- **App access:** "Restricted. Instruções:" mesmas credenciais de paciente e profissional acima + passo a passo 1 a 6 (em inglês ou português).
- **Funcionalidades de saúde:** sem Health Connect, ver `play-health-declaration.md`.
- **Pagamentos (política de Payments):** o app Android também não vende nada ao paciente. A assinatura B2B do profissional é contratada fora do app, sem botão de compra no app Android. Pela política do Google Play, serviços vendidos fora do app e consumidos pelo profissional como acesso a conta já existente não exigem Play Billing enquanto não há compra de bem digital dentro do app. **Decidido:** no Android vale a mesma regra do iOS (sem preço, sem CTA, sem link de compra), como no m00d, polr e pblshr.
- **Segurança de dados e exclusão:** URL de exclusão `https://app.nutrk.io/excluir-conta`.

## Por que não há IAP (argumento)

1. O paciente (usuário principal do app) não paga nada.
2. O profissional contrata uma ferramenta de trabalho (software B2B) no site, por assinatura com cobrança pelo Stripe; o app é um cliente da conta que ele já tem.
3. Guideline **3.1.1**: o app não oferece compra por outros meios nem direciona o usuário a pagar fora (nenhum botão, link ou preço no iOS).
4. Guideline **3.1.3(b) Multiplatform Services** e **3.1.3(c) Enterprise Services** dão cobertura parcial a esse modelo (acesso a conta contratada fora). Atenção: 3.1.3(c) fala em venda a organizações para seus funcionários/alunos e 3.1.3(b) em exigir IAP se vender dentro do app; o profissional autônomo é o ponto mais discutível. Esta é a fragilidade do enquadramento.

### Se a Apple rejeitar por 3.1.1

Plano B, em ordem:
1. Responder no Resolution Center com o argumento acima e perguntando o que ajustar.
2. Remover a área do profissional da casca iOS (o app iOS vira só paciente; profissional usa web). A Apple costuma aceitar isso.
3. Brasil: desde junho de 2026 a Apple permite, na storefront brasileira, apontar para pagamento externo (texto sem link sem comissão; botão/link externo com comissão de 15% segundo a imprensa). Exige entitlement e termos específicos. Confirmar valores e requisitos em developer.apple.com antes de decidir.
4. Último recurso: oferecer IAP de assinatura para o profissional (15% no Small Business Program).

## Recursos nativos usados (para provar valor além de "site empacotado", Guideline 4.2)

Push notifications (APNs/FCM), haptics, status bar e safe areas, splash, teclado nativo, detecção de rede com tela offline nativa, navegador nativo (SFSafariViewController/Custom Tabs) para OAuth e links externos, deep links e universal/app links, câmera/galeria para foto da refeição, Sign in with Apple, botão voltar do Android.

## Checklist de promessas que o revisor vai testar

- [ ] Sign in with Apple: ainda desligado (`NEXT_PUBLIC_APPLE_SIGNIN`); no iPhone só aparece login por e-mail.
- [ ] Excluir conta dentro do app apaga o usuário de ponta a ponta (5.1.1(v)).
- [ ] Nenhum preço/CTA de compra no iOS (nem em e-mails de trial dentro do app).
- [x] Denunciar/bloquear conteúdo e usuário nas turmas e no chat (1.2): `lib/moderation/` no web.
- [ ] Links de privacidade e termos abrem dentro do app e no Connect/Console.
- [ ] Texto de permissão de câmera/fotos em pt-BR e coerente com o uso.
