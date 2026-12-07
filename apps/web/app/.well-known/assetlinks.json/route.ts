// Digital Asset Links — App Links do Android (https://app.nutrk.io/... abre o
// app sem perguntar). Route handler pelo mesmo motivo do AASA: garantir
// application/json e manter os dois arquivos juntos.
//
// Fingerprints (2026-12-07): a 1ª é a chave de assinatura do Google Play (App signing key,
// a que vale pra quem instala da loja); a 2ª é a chave de upload (~/.nutrk-keys/upload.jks),
// pra builds instaladas direto. Ver docs/mobile/auth-setup.md.
//
// Ao contrário do AASA, aqui não há regra de path: quais paths abrem o app é
// decidido pelos intent-filters (apps/mobile/app.json → android.intentFilters). Lá, /auth/callback
// NÃO deve entrar (mesmo motivo do AASA).

const assetlinks = [
  {
    relation: [
      "delegate_permission/common.handle_all_urls",
      "delegate_permission/common.get_login_creds",
    ],
    target: {
      namespace: "android_app",
      package_name: "io.nutrk.app",
      sha256_cert_fingerprints: [
        "C4:02:3F:69:3B:77:A7:EC:A0:7D:11:D7:FD:AD:81:84:3A:36:A3:0E:8C:AC:6E:98:AD:D9:8D:9B:5D:C7:29:0D",
        "05:EA:A3:0D:13:66:DF:46:28:FC:57:15:42:01:D7:A2:9F:B9:5F:94:6B:58:07:C6:65:0B:9F:CE:D1:AE:0D:87",
      ],
    },
  },
];

export const dynamic = "force-static";

export function GET() {
  return Response.json(assetlinks, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
