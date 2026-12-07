import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { Offline } from '@/components/Offline';
import { APP_UA_MARK, BG, INLINE_HOSTS, SCHEME, START_PATH, WEB_ORIGIN, WEB_URL } from '@/lib/config';
import { registerForPush } from '@/lib/push';

/*
 * O app é o próprio nūtrk (app.nutrk.io, que já tem cara de app no celular) dentro
 * de uma casca nativa que cuida do que o navegador não faz bem. Molde: pblshr/app-mobile.
 * - abertura com a marca e sem tela branca;
 * - sem zoom, sem "quique", sem menu de copiar ao segurar;
 * - gesto de voltar do iPhone e botão voltar do Android;
 * - links de fora abrem no navegador; login com Google/Apple abre no navegador do
 *   sistema (o Google não deixa logar dentro de app) e volta por io.nutrk.app://;
 * - links do e-mail (app.nutrk.io/...) e das notificações abrem a tela certa;
 * - sem internet: tela própria com "tentar de novo";
 * - push pela Expo: quem decide a hora de pedir é o site.
 *
 * Ponte com o site (apps/web/lib/native.ts): o site manda mensagens por
 * window.ReactNativeWebView.postMessage e recebe eventos `nutrk:*` na window.
 */

const BOOT_JS = `
(function () {
  window.__NUTRK_APP__ = true;
  var css = '*{-webkit-tap-highlight-color:transparent}';
  function ready() {
    var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
    var m = document.querySelector('meta[name=viewport]');
    if (m) m.setAttribute('content', 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
true;
`;

// O tipo de classe do react-native-webview vira `never` com os tipos do React 19; o componente é o mesmo.
type WebViewHandle = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebViewHandle> }>;

type BridgeMessage =
  | { type: 'haptic'; kind?: 'light' | 'medium' | 'success' | 'warning' }
  | { type: 'oauth'; url: string }
  | { type: 'open'; url: string }
  | { type: 'push'; ask?: boolean };

/**
 * io.nutrk.app://auth/callback?code=x ou https://app.nutrk.io/auth/callback?code=x
 * → "/auth/callback?code=x". Qualquer outra coisa → null (nunca devolve URL de fora).
 */
function toPath(raw: string): string | null {
  let rest: string;
  if (raw.startsWith(`${SCHEME}://`)) {
    rest = raw.slice(SCHEME.length + 3);
  } else {
    try {
      const u = new URL(raw);
      if (u.origin !== WEB_ORIGIN && u.host !== 'app.nutrk.io') return null;
      rest = u.pathname + u.search + u.hash;
    } catch {
      return null;
    }
  }
  return `/${rest.replace(/^\/+/, '')}`;
}

function isSafePath(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//');
}

export default function Home() {
  const web = useRef<WebViewHandle>(null);
  const insets = useSafeAreaInsets();
  const [source, setSource] = useState<{ uri: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const canGoBack = useRef(false);
  const booted = useRef(false);

  // Primeira tela: o link que abriu o app (e-mail, notificação) ou a inicial.
  useEffect(() => {
    (async () => {
      const initial = await Linking.getInitialURL().catch(() => null);
      const fromLink = initial ? toPath(initial) : null;
      const response = await Notifications.getLastNotificationResponseAsync().catch(() => null);
      const fromPush = response?.notification.request.content.data?.url;
      const path = fromLink ?? (isSafePath(fromPush) ? fromPush : START_PATH);
      setSource({ uri: WEB_URL + path });
    })();
  }, []);

  const go = useCallback((path: string) => {
    if (!isSafePath(path)) return;
    // navegação de verdade: /auth/callback precisa da request no servidor pra gravar a sessão
    web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(WEB_URL + path)}); true;`);
  }, []);

  // Link aberto com o app já rodando (e-mail, universal link, volta do login).
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      const path = toPath(url);
      if (path) go(path);
    });
    return () => sub.remove();
  }, [go]);

  // Toque numa notificação com o app aberto: vai pra tela que ela aponta (data.url).
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (isSafePath(url)) go(url);
    });
    return () => sub.remove();
  }, [go]);

  // Android: o botão voltar volta no site; na primeira tela, sai do app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  function dispatch(event: string, detail: unknown) {
    web.current?.injectJavaScript(
      `window.dispatchEvent(new CustomEvent(${JSON.stringify(event)}, { detail: ${JSON.stringify(detail)} })); true;`,
    );
  }

  async function oauth(url: string) {
    // o provedor volta por io.nutrk.app://auth/callback?code=...; o webview troca o code por sessão
    const result = await WebBrowser.openAuthSessionAsync(url, `${SCHEME}://auth/callback`);
    if (result.type === 'success') {
      const path = toPath(result.url);
      if (path) go(path);
    } else {
      dispatch('nutrk:oauth-cancel', null);
    }
  }

  async function onMessage(e: { nativeEvent: { data: string } }) {
    let msg: BridgeMessage;
    try {
      msg = JSON.parse(e.nativeEvent.data) as BridgeMessage;
    } catch {
      return; // mensagem que não é do app
    }
    switch (msg.type) {
      case 'haptic':
        if (msg.kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        else if (msg.kind === 'warning') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        else if (msg.kind === 'medium') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'oauth':
        if (typeof msg.url === 'string' && msg.url.startsWith('https://')) void oauth(msg.url);
        break;
      case 'open':
        if (typeof msg.url === 'string' && /^https?:\/\//.test(msg.url)) {
          void WebBrowser.openBrowserAsync(msg.url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
        }
        break;
      case 'push': {
        const token = await registerForPush(Boolean(msg.ask));
        if (token) dispatch('nutrk:push-token', { token, platform: Platform.OS });
        break;
      }
    }
  }

  function onShouldStart(req: ShouldStartLoadRequest): boolean {
    const raw = req.url;
    if (/^(about|blob|data|javascript):/.test(raw)) return true;
    if (raw.startsWith(`${SCHEME}://`)) {
      const path = toPath(raw);
      if (path) go(path);
      return false;
    }
    let u: URL;
    try {
      u = new URL(raw);
    } catch {
      return false;
    }
    if (u.protocol === 'mailto:' || u.protocol === 'tel:') {
      void Linking.openURL(raw);
      return false;
    }
    // recursos dentro da página (iframes de vídeo de exercício etc.) carregam normalmente
    if (req.isTopFrame === false) return true;
    if (INLINE_HOSTS.has(u.host) || u.host.endsWith('.supabase.co')) return true;
    void WebBrowser.openBrowserAsync(raw, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
    return false;
  }

  function onNavigation(nav: WebViewNavigation) {
    canGoBack.current = nav.canGoBack;
  }

  function onLoadEnd() {
    if (booted.current) return;
    booted.current = true;
    SplashScreen.hideAsync().catch(() => undefined);
  }

  if (failed) {
    return (
      <Offline
        onRetry={() => {
          setFailed(false);
          setSource({ uri: `${WEB_URL}${START_PATH}${START_PATH.includes('?') ? '&' : '?'}r=${Date.now()}` });
        }}
      />
    );
  }

  // iOS: a página ocupa a tela toda e usa as margens seguras do próprio CSS (env(safe-area-inset-*)).
  // Android: o WebView não informa essas margens, então a casca reserva o espaço.
  const pad = Platform.OS === 'android' ? { paddingTop: insets.top, paddingBottom: insets.bottom } : null;

  return (
    <View style={[styles.root, pad]}>
      {source && (
        <WebView
          ref={web}
          source={source}
          style={styles.web}
          applicationNameForUserAgent={APP_UA_MARK}
          injectedJavaScriptBeforeContentLoaded={BOOT_JS}
          onShouldStartLoadWithRequest={onShouldStart}
          onNavigationStateChange={onNavigation}
          onLoadEnd={onLoadEnd}
          onMessage={onMessage}
          onError={() => {
            SplashScreen.hideAsync().catch(() => undefined);
            setFailed(true);
          }}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => web.current?.reload()}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          allowsBackForwardNavigationGestures
          bounces={false}
          overScrollMode="never"
          pullToRefreshEnabled={false}
          setBuiltInZoomControls={false}
          setSupportMultipleWindows={false}
          allowsInlineMediaPlayback
          sharedCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          mediaPlaybackRequiresUserAction
          allowFileAccess={false}
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView
          textInteractionEnabled
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  web: { flex: 1, backgroundColor: BG },
});
