import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

/** Sem internet (ou o site não respondeu): tela própria em vez do erro do navegador. */
export function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.root}>
      <Image source={require('../../assets/images/splash-icon.png')} style={styles.mark} />
      <Text style={styles.title}>sem conexão</Text>
      <Text style={styles.body}>o nūtrk precisa de internet pra abrir. confere a conexão e tenta de novo.</Text>
      <Pressable onPress={onRetry} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={styles.btnText}>tentar de novo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  mark: { width: 96, height: 96, marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#1b1c1d', letterSpacing: -0.4 },
  body: { fontSize: 16, lineHeight: 22, color: '#333333', textAlign: 'center', maxWidth: 290 },
  btn: { marginTop: 18, height: 50, paddingHorizontal: 28, borderRadius: 999, backgroundColor: '#fe5f33', alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
});
