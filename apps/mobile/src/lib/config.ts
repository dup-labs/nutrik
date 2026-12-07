import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Endereço do nūtrk que o app abre. Produção: app.nutrk.io (app.json → extra.webUrl).
 * Em desenvolvimento dá pra apontar pro servidor local:
 *   EXPO_PUBLIC_WEB_URL=http://localhost:3000 npx expo run:ios
 *   EXPO_PUBLIC_WEB_URL=http://10.0.2.2:3000 npx expo run:android   (emulador)
 */
export const WEB_URL: string =
  process.env.EXPO_PUBLIC_WEB_URL || (Constants.expoConfig?.extra?.webUrl as string | undefined) || 'https://app.nutrk.io';

export const WEB_ORIGIN = new URL(WEB_URL).origin;

/**
 * Marca no User-Agent: "NutrkApp/2 ios" | "NutrkApp/2 android". O site lê isso
 * (apps/web/lib/native.ts e native-server.ts) pra esconder compra e preço dentro
 * do app (regra das lojas) e ligar a ponte com a casca. Mudou aqui, muda lá.
 */
export const APP_UA_MARK = `NutrkApp/2 ${Platform.OS}`;

/** Scheme do deep link (app.json → scheme). O login com Google/Apple volta por aqui. */
export const SCHEME = 'io.nutrk.app';

/** Primeira tela. `EXPO_PUBLIC_START_PATH` só em teste local. */
export const START_PATH = process.env.EXPO_PUBLIC_START_PATH || '/';

/** Hosts que abrem dentro do app (o site e o login por e-mail). O resto abre no navegador. */
export const INLINE_HOSTS = new Set([new URL(WEB_URL).host, 'app.nutrk.io']);

/** Cor de fundo da casca (igual ao site): sem flash entre a abertura e a primeira página. */
export const BG = '#ffffff';
