// Assinatura do Android pra loja: usa a chave de upload que mora FORA da pasta do lab
// (~/.nutrk-keys, a pasta do lab sincroniza com a nuvem). Lida por variável de ambiente:
//   NUTRK_UPLOAD_STORE=$HOME/.nutrk-keys/upload.jks NUTRK_UPLOAD_PASS="$(cat $HOME/.nutrk-keys/upload.pass)"
// Sem as variáveis, o release sai com a chave de debug (só serve pra teste local).
const { withAppBuildGradle } = require("expo/config-plugins");

module.exports = function withUploadSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (g.includes("NUTRK_UPLOAD_STORE")) return c;
    g = g.replace(
      /(signingConfigs \{\s*debug \{[\s\S]*?\n        \})/,
      `$1
        if (System.getenv('NUTRK_UPLOAD_STORE')) {
            release {
                storeFile file(System.getenv('NUTRK_UPLOAD_STORE'))
                storePassword System.getenv('NUTRK_UPLOAD_PASS')
                keyAlias 'nutrk-upload'
                keyPassword System.getenv('NUTRK_UPLOAD_PASS')
            }
        }`,
    );
    g = g.replace(
      // Só o release de buildTypes (o bloco release de signingConfigs vem antes e não pode casar).
      /(buildTypes \{[\s\S]*?\n        release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      "$1signingConfig System.getenv('NUTRK_UPLOAD_STORE') ? signingConfigs.release : signingConfigs.debug",
    );
    c.modResults.contents = g;
    return c;
  });
};
