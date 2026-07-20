import { View, Text, Pressable, FlatList, StyleSheet, Alert } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from '@react-navigation/native';

import { findProductByBarcode } from '@/src/services/barcode.service';
import { useSalesStore } from '@/src/stores/sales.store';
import { useScanStore } from '@/src/stores/scan.store';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function Sales() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const scannedBarcode = useScanStore((s) => s.barcode);

  const cart = useSalesStore((s) => s.cart);
  const addItem = useSalesStore((s) => s.addItem);
  const increment = useSalesStore((s) => s.increment);
  const decrement = useSalesStore((s) => s.decrement);
  const total = useSalesStore((s) => s.total());
  const clearScannedBarcode = useScanStore((s) => s.clear);

  const safeTotal = Number(total || 0);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'warning' } | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = (message: string, type: 'success' | 'warning' = 'success') => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setFeedback({ message, type });
    feedbackTimer.current = setTimeout(() => setFeedback(null), 1800);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    };
  }, []);

  const openScanner = () => {
    clearScannedBarcode();
    router.push({
      pathname: '/modal',
      params: { returnTo: 'back' },
    });
  };

  const goToCheckout = () => {
    router.push('/checkout');
  };

  useEffect(() => {
    if (!isFocused) return;
    if (!scannedBarcode) return;
    const barcode = String(scannedBarcode);
    let active = true;

    (async () => {
      try {
        const result = await findProductByBarcode(barcode);

        if (!active) return;

        if (!result) {
          Alert.alert('Not found', 'Barcode not found');
          return;
        }

        const success = addItem({
          id: result.id,
          name: result.name,
          barcode: result.barcode,
          price: Number(result.price),
          stock: result.stock,
          type: result.type || 'product',
        });

        if (success) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          showFeedback(`${result.name} added to cart`, 'success');
        } else {
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Warning
          );
          showFeedback('Stock limit reached', 'warning');
        }
      } catch {
        if (!active) return;
        showFeedback('Failed to scan product', 'warning');
      } finally {
        if (active) {
          clearScannedBarcode();
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isFocused, scannedBarcode, addItem, clearScannedBarcode]);

  return (
    <View style={[styles.container, isDark && styles.containerDark]}>
      {/* TITLE */}
      <Text style={[styles.title, isDark && styles.textPrimaryDark]}>New Sale</Text>

      {/* SCAN BUTTON */}
      <Pressable style={styles.scanButton} onPress={openScanner}>
        <Text style={styles.scanText}>Scan Barcode</Text>
      </Pressable>

      {feedback && (
        <View
          style={[
            styles.feedback,
            feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackWarning,
          ]}
        >
          <Text style={styles.feedbackText}>{feedback.message}</Text>
        </View>
      )}

      {/* CART */}
      <FlatList
        data={cart}
        keyExtractor={(item) => item.barcode}
        ListEmptyComponent={
          <Text style={[styles.empty, isDark && styles.textMutedDark]}>
            Scan a product to start a sale
          </Text>
        }
        renderItem={({ item }) => (
          <View style={[styles.cartItem, isDark && styles.cartItemDark]}>
            {/* LEFT: NAME + PRICE */}
            <View style={styles.itemInfo}>
              <Text
                style={[styles.itemName, isDark && styles.textPrimaryDark]}
                numberOfLines={2}
                ellipsizeMode="tail"
              >
                {item.name}
              </Text>
              <Text style={[styles.itemPrice, isDark && styles.textMutedDark]}>
                {item.price.toFixed(2)} KWD
              </Text>
            </View>

            {/* RIGHT: QTY CONTROLS */}
            <View style={styles.qtyRow}>
              <Pressable onPress={() => decrement(item.barcode)}>
                <Text style={[styles.qtyBtn, isDark && styles.textPrimaryDark]}>−</Text>
              </Pressable>

              <Text style={[styles.qty, isDark && styles.textPrimaryDark]}>{item.qty}</Text>

              <Pressable
                onPress={() => {
                  const ok = increment(item.barcode);

                  if (!ok) {
                    Haptics.notificationAsync(
                      Haptics.NotificationFeedbackType.Warning
                    );
                    showFeedback('Stock limit reached', 'warning');
                  } else {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    showFeedback(`${item.name} quantity updated`, 'success');
                  }
                }}
              >
                <Text style={[styles.qtyBtn, isDark && styles.textPrimaryDark]}>+</Text>
              </Pressable>
            </View>
          </View>
        )}

      />

      {/* CHECKOUT BAR */}
      <View style={[styles.checkoutBar, isDark && styles.checkoutBarDark]}>
        <Text style={[styles.total, isDark && styles.textPrimaryDark]}>
          Total: {safeTotal.toFixed(2)} KWD
        </Text>

        <Pressable
          style={[
            styles.checkoutBtn,
            !cart.length && styles.disabled,
          ]}
          disabled={!cart.length}
          onPress={goToCheckout}
        >
          <Text style={styles.checkoutText}>Checkout</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    paddingBottom: 120, // space for sticky bar
    backgroundColor: '#fff',
  },
  containerDark: {
    backgroundColor: '#0b1220',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
  },
  scanButton: {
    backgroundColor: '#2563eb',
    padding: 18,
    borderRadius: 14,
    alignItems: 'center',
    marginBottom: 16,
  },
  scanText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  feedback: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  feedbackSuccess: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
  },
  feedbackWarning: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
  },
  feedbackText: {
    color: '#111827',
    fontWeight: '600',
    fontSize: 13,
  },
  empty: {
    marginTop: 40,
    textAlign: 'center',
    color: '#666',
  },
  cartItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  itemInfo: {
    flex: 1,
    paddingRight: 12,
  },

  itemName: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
  },

  itemPrice: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },

  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,      // 👈 NEVER shrink qty controls
  },

  qtyBtn: {
    fontSize: 22,
    fontWeight: '700',
    paddingHorizontal: 12,
  },

  qty: {
    fontSize: 16,
    minWidth: 24,
    textAlign: 'center',
  },
  checkoutBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    padding: 16,
    borderTopWidth: 1,
    borderColor: '#eee',
  },
  checkoutBarDark: {
    backgroundColor: '#111827',
    borderColor: '#1f2937',
  },
  total: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  checkoutBtn: {
    backgroundColor: '#16a34a',
    padding: 18,
    borderRadius: 14,
    alignItems: 'center',
  },
  checkoutText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
  cartItemDark: {
    borderColor: '#1f2937',
  },
  textPrimaryDark: {
    color: '#f9fafb',
  },
  textMutedDark: {
    color: '#9ca3af',
  },
});
