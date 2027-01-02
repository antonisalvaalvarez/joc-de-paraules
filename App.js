// Joc de paraules: primer es juga, després hi ha una estona de YouTube.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState, BackHandler, KeyboardAvoidingView, Pressable, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import * as Pantalla from 'expo-screen-orientation';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CLAU, JS_JOC, JS_PARTIDA_NOVA, JS_PAUSA, JS_SURT_GRAN, JS_YOUTUBE, URL_JOC, URL_YOUTUBE,
  jsVeus, novaSessio, permesaJoc, permesaYouTube, restant,
} from './logica';

const GROC = '#ffca28';
const BLAU = '#14205c';
const VERMELL = '#ee3f3a';

function SenseInternet({ tornar }) {
  return (
    <View style={[StyleSheet.absoluteFill, estils.avis]}>
      <Text style={estils.avisText}>No hi ha internet</Text>
      <Pressable style={estils.boto} onPress={tornar} accessibilityRole="button">
        <Text style={estils.botoText}>Torna-ho a provar</Text>
      </Pressable>
    </View>
  );
}

// Pantalla 1: el joc. Es queda sempre muntada, a sota de YouTube.
function Joc({ webRef, demanaYouTube }) {
  const [error, setError] = useState(false);
  const [intent, setIntent] = useState(0); // canviar-lo torna a carregar la web

  // El joc guarda una còpia per funcionar sense xarxa, per això ho comprovem a part.
  useEffect(() => {
    fetch(`${URL_JOC}manifest.webmanifest?t=${Date.now()}`, { method: 'HEAD' })
      .catch(() => setError(true));
  }, [intent]);

  const [carregat, setCarregat] = useState(false);
  const [veus, setVeus] = useState(null);

  // Demana les veus al mòbil. Al principi el motor pot tornar una llista buida.
  useEffect(() => {
    let viu = true;
    let espera;
    const busca = async (intents) => {
      const v = await Speech.getAvailableVoicesAsync().catch(() => []);
      if (!viu) return;
      setVeus(v);
      if (!v.length && intents > 0) espera = setTimeout(() => busca(intents - 1), 1000);
    };
    busca(5);
    // En tornar a l'app (per exemple, després d'instal·lar una veu) ho tornem a mirar.
    const estat = AppState.addEventListener('change', (e) => { if (e === 'active') busca(0); });
    return () => { viu = false; clearTimeout(espera); estat.remove(); };
  }, []);

  useEffect(() => {
    if (carregat && veus) webRef.current?.injectJavaScript(jsVeus(veus));
  }, [carregat, veus, webRef]);

  const missatge = (e) => {
    if (!permesaJoc(e.nativeEvent.url)) return;
    try {
      const dades = JSON.parse(e.nativeEvent.data);
      if (dades.tipus === 'youtube') demanaYouTube(dades.mins);
      if (dades.tipus === 'calla') Speech.stop();
      if (dades.tipus === 'parla') {
        Speech.speak(String(dades.text), { language: dades.lang, voice: dades.veu, rate: dades.rate });
      }
    } catch {}
  };

  return (
    <View style={estils.ple}>
      <WebView
        key={intent}
        ref={webRef}
        source={{ uri: URL_JOC }}
        javaScriptEnabled
        domStorageEnabled
        injectedJavaScriptBeforeContentLoaded={JS_JOC}
        injectedJavaScript={JS_JOC}
        onMessage={missatge}
        onLoadStart={() => setCarregat(false)}
        onLoadEnd={() => setCarregat(true)}
        // '*' perquè la llibreria no obri mai res en una altra app: decidim nosaltres.
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(r) => permesaJoc(r.url)}
        setSupportMultipleWindows={false}
        onError={() => setError(true)}
        onRenderProcessGone={() => setIntent((n) => n + 1)}
      />
      {error && <SenseInternet tornar={() => { setError(false); setIntent((n) => n + 1); }} />}
    </View>
  );
}

// Pantalla 2: YouTube amb temps limitat.
function YouTube({ sessio, acaba }) {
  useKeepAwake(); // la pantalla només es manté encesa aquí
  const web = useRef(null);
  const [ara, setAra] = useState(Date.now());
  const [error, setError] = useState(false);
  const [intent, setIntent] = useState(0);
  const queda = restant(sessio, ara);
  const ultimMinut = queda <= 60000;
  const [sortint, setSortint] = useState(false);
  const gran = useRef(false); // hi ha un vídeo a pantalla completa?
  const gir = useRef(null);
  const { width, height } = useWindowDimensions();
  const estret = width > height; // en horitzontal, la barra ocupa menys

  // A YouTube la pantalla gira encara que el mòbil tingui el gir bloquejat.
  const gira = useCallback((mode, espera = 0) => {
    clearTimeout(gir.current);
    gir.current = setTimeout(() => Pantalla.lockAsync(mode).catch(() => {}), espera);
  }, []);
  useEffect(() => {
    gira(Pantalla.OrientationLock.ALL_BUT_UPSIDE_DOWN);
    return () => {
      clearTimeout(gir.current);
      Pantalla.unlockAsync().catch(() => {}); // el joc torna a seguir el mòbil
    };
  }, [gira]);

  const missatge = (e) => {
    if (!permesaYouTube(e.nativeEvent.url)) return;
    try {
      const d = JSON.parse(e.nativeEvent.data);
      if (d.tipus !== 'gran') return;
      gran.current = d.si;
      // Una mica d'espera: el WebView també toca l'orientació en entrar i sortir.
      gira(d.si && d.apaisat
        ? Pantalla.OrientationLock.LANDSCAPE
        : Pantalla.OrientationLock.ALL_BUT_UPSIDE_DOWN, 150);
    } catch {}
  };

  // Per acabar: primer es treu la pantalla completa (sortint) i després es desmunta.
  // Si es desmuntés directament, el vídeo es podria quedar a sobre del joc.
  const surt = useCallback(() => setSortint(true), []);
  useEffect(() => {
    if (!sortint) return undefined;
    web.current?.injectJavaScript(JS_PAUSA);
    const t = setTimeout(acaba, 250);
    return () => clearTimeout(t);
  }, [sortint, acaba]);

  // A l'últim minut surt de la pantalla completa perquè es vegi l'avís.
  useEffect(() => {
    if (ultimMinut) web.current?.injectJavaScript(JS_SURT_GRAN);
  }, [ultimMinut]);

  useEffect(() => {
    const rellotge = setInterval(() => setAra(Date.now()), 500);
    const estat = AppState.addEventListener('change', (e) => {
      if (e === 'active') setAra(Date.now());
      else web.current?.injectJavaScript(JS_PAUSA); // que no soni en segon pla
    });
    // El botó enrere va enrere dins de YouTube i mai tanca la pantalla.
    const enrere = BackHandler.addEventListener('hardwareBackPress', () => {
      if (gran.current) web.current?.injectJavaScript(JS_SURT_GRAN);
      else web.current?.goBack();
      return true;
    });
    return () => { clearInterval(rellotge); estat.remove(); enrere.remove(); };
  }, []);

  useEffect(() => { if (queda <= 0) surt(); }, [queda, surt]);

  // Xarxa de seguretat: si el bloqueig arriba tard, desfem la navegació.
  const vigila = (nav) => {
    if (/^https?:/i.test(nav.url) && !permesaYouTube(nav.url)) {
      web.current?.stopLoading();
      if (nav.canGoBack) web.current?.goBack();
      else setIntent((n) => n + 1);
    }
  };

  return (
    <KeyboardAvoidingView style={estils.ple} behavior="padding">
      <View style={estils.ple}>
        <WebView
          key={intent}
          ref={web}
          source={{ uri: URL_YOUTUBE }}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(r) => permesaYouTube(r.url)}
          onNavigationStateChange={vigila}
          setSupportMultipleWindows={false}
          allowsFullscreenVideo={!sortint}
          injectedJavaScriptBeforeContentLoaded={JS_YOUTUBE}
          injectedJavaScript={JS_YOUTUBE}
          onMessage={missatge}
          mediaPlaybackRequiresUserAction={false}
          onError={(e) => {
            // Un enllaç bloquejat (intent://, etc.) no és falta d'internet.
            if (permesaYouTube(e.nativeEvent.url)) setError(true);
          }}
          onRenderProcessGone={() => setIntent((n) => n + 1)}
        />
        {error && <SenseInternet tornar={() => { setError(false); setIntent((n) => n + 1); }} />}
      </View>
      <View style={[estils.barra, estret && estils.barraEstreta]}>
        <View style={estils.barraInfo}>
          {ultimMinut && <Text style={estils.queda}>Queda 1 minut!</Text>}
          <View style={estils.fons}>
            <View
              style={[estils.temps, {
                width: `${Math.min(100, (queda / sessio.total) * 100)}%`,
                backgroundColor: ultimMinut ? VERMELL : GROC,
              }]}
            />
          </View>
        </View>
        <Pressable style={[estils.boto, estret && estils.botoEstret]} onPress={surt} accessibilityRole="button">
          <Text style={estils.botoText}>Torna al joc</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export default function App() {
  const joc = useRef(null);
  const [llest, setLlest] = useState(false);
  const [sessio, setSessio] = useState(null);

  // Torna al joc: esborra l'hora final, desmunta YouTube i comença partida nova.
  const acaba = useCallback(() => {
    AsyncStorage.removeItem(CLAU).catch(() => {});
    setSessio(null);
    joc.current?.injectJavaScript(JS_PARTIDA_NOVA);
  }, []);

  const demanaYouTube = useCallback((minuts) => {
    const s = novaSessio(minuts);
    Speech.stop();
    AsyncStorage.setItem(CLAU, JSON.stringify(s)).catch(() => {});
    setSessio(s);
  }, []);

  // En obrir l'app: si quedava temps, continua a YouTube.
  useEffect(() => {
    AsyncStorage.getItem(CLAU)
      .then((text) => {
        const s = JSON.parse(text);
        if (s && restant(s) > 0) setSessio(s);
        else if (s) AsyncStorage.removeItem(CLAU);
      })
      .catch(() => {})
      .finally(() => setLlest(true));
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[estils.ple, { backgroundColor: sessio ? '#fff' : GROC }]}>
        <StatusBar style="dark" />
        {llest && (
          <View style={estils.ple}>
            <Joc webRef={joc} demanaYouTube={demanaYouTube} />
            {sessio && (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }]}>
                <YouTube sessio={sessio} acaba={acaba} />
              </View>
            )}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const estils = StyleSheet.create({
  ple: { flex: 1 },
  avis: { backgroundColor: GROC, alignItems: 'center', justifyContent: 'center', gap: 20 },
  avisText: { color: BLAU, fontSize: 28, fontWeight: 'bold' },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, backgroundColor: BLAU },
  barraEstreta: { paddingVertical: 4 },
  botoEstret: { paddingVertical: 6 },
  barraInfo: { flex: 1, gap: 6 },
  queda: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  fons: { height: 16, borderRadius: 8, overflow: 'hidden', backgroundColor: '#ffffff30' },
  temps: { height: '100%' },
  boto: { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12, borderWidth: 2, borderColor: BLAU },
  botoText: { color: BLAU, fontSize: 17, fontWeight: 'bold' },
});
