// Push pela Expo Push API (mesmo caminho do pblshr). Os tokens que a casca
// registra são "ExponentPushToken[...]"; a Expo entrega pelo FCM (Android) e
// pelo APNs (iOS) com as credenciais guardadas no projeto @obrunodup/nutrk do
// EAS — nenhuma chave da Apple ou do Firebase mora aqui.
//
//   EXPO_ACCESS_TOKEN  opcional: só se o "enhanced push security" for ligado no EAS

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export function pushConfigured(): boolean {
  return true;
}
