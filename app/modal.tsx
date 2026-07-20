import { View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useScanStore } from '@/src/stores/scan.store';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function ModalScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const setBarcode = useScanStore((s) => s.setBarcode);
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const navigatingRef = useRef(false);

  const params = useLocalSearchParams<{ returnTo?: string | string[] }>();
  const returnTo = Array.isArray(params.returnTo)
    ? params.returnTo[0]
    : params.returnTo;

  // FIX: Reset scanned state every time screen comes into focus
  // Without this, returning to the scanner after a scan leaves it frozen
  useEffect(() => {
    if (isFocused) {
      setScanned(false);
      navigatingRef.current = false;
    }
  }, [isFocused]);

  if (!permission) {
    return <View />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={{ marginBottom: 10 }}>
          Camera permission is required
        </Text>
        <Pressable onPress={requestPermission} style={styles.button}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </Pressable>
      </View>
    );
  }

  // FIX: Don't render CameraView at all when not focused
  // On Android, mounting CameraView when the screen isn't active causes crashes
  if (!isFocused) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFillObject}
        // FIX: Explicitly set facing — Android needs this to avoid mount crash
        facing="back"
        // FIX: active prop tied to focus + scanned state
        // Stops the camera the moment a barcode is scanned, prevents double-scan crashes
        active={isFocused && !scanned}
        barcodeScannerSettings={{
          // Wider 1D support helps iPad/AVFoundation decode more retail labels.
          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'codabar'],
        }}
        // FIX: Use Alert instead of alert() — native alert() can crash Android
        // during camera lifecycle events
        onMountError={(error) => {
          Alert.alert(
            'Camera Error',
            'Camera failed to start. Please check permissions and try again.',
            [{ text: 'OK', onPress: () => router.back() }]
          );
        }}
        onBarcodeScanned={({ data, type }) => {
          if (scanned || navigatingRef.current) return;
          const raw = String(data ?? '').trim();
          if (!raw) return;
          // For 1D retail codes, remove separators to improve matching against DB values.
          const normalized =
            type === 'qr' || type === 'pdf417' || type === 'datamatrix' || type === 'aztec'
              ? raw
              : raw.replace(/\s+/g, '').replace(/[-_.]/g, '');
          if (!normalized) return;
          navigatingRef.current = true;
          setScanned(true);

          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

          // Give camera lifecycle one frame to settle before route transition.
          setTimeout(() => {
            setBarcode(normalized);
            if (returnTo === 'back' || !returnTo || returnTo === '/sales') {
              router.back();
              return;
            }

            router.replace(returnTo as any);
          }, 120);
        }}
      />

      <View pointerEvents="none" style={styles.overlay}>
        <View style={styles.scanFrame}>
          <View style={styles.scanLine} />
        </View>
        <Text style={styles.overlayText}>Align barcode inside the frame</Text>
      </View>

      <Pressable
        onPress={() => router.back()}
        style={[styles.topBack, { top: insets.top + 8 }]}
      >
        <Ionicons name="chevron-back" size={18} color="#fff" />
        <Text style={styles.topBackText}>Back</Text>
      </Pressable>

      <Pressable onPress={() => router.back()} style={styles.cancel}>
        <Text style={styles.cancelText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    backgroundColor: '#000',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
  },
  cancel: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    backgroundColor: '#000',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 30,
  },
  cancelText: {
    color: '#fff',
    fontSize: 16,
  },
  topBack: {
    position: 'absolute',
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  topBackText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 2,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: '82%',
    height: 170,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center',
  },
  scanLine: {
    height: 2,
    width: '100%',
    backgroundColor: '#34d399',
    opacity: 0.9,
  },
  overlayText: {
    color: '#fff',
    marginTop: 14,
    fontSize: 14,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
});
