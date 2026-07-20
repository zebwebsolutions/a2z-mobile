import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ScrollView,
  Platform,
  Modal,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSalesStore } from '@/src/stores/sales.store';
import { submitOrder } from '@/src/services/order.service'; 
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Picker } from '@react-native-picker/picker';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function CheckoutScreen() {
  const router = useRouter();
  const { cart, total, clearCart } = useSalesStore();
  const insets = useSafeAreaInsets(); 

  const safeTotal = Number(total() || 0);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerType, setCustomerType] = useState<'vip' | 'good' | 'normal' | 'bad'>('normal');
  const [receiptLanguage, setReceiptLanguage] = useState<'en' | 'ar'>('en');
  const [discount, setDiscount] = useState('');
  const [loading, setLoading] = useState(false);
  const [processingMethod, setProcessingMethod] = useState<'cash' | 'card' | null>(null);
  const placeholderTextColor = '#6b7280';
  const [showCustomerTypeModal, setShowCustomerTypeModal] = useState(false);
  const [showReceiptLanguageModal, setShowReceiptLanguageModal] = useState(false);
  const isIOS = Platform.OS === 'ios';
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const customerTypeLabelMap: Record<'vip' | 'good' | 'normal' | 'bad', string> = {
    vip: 'VIP',
    good: 'Good',
    normal: 'Normal',
    bad: 'Bad',
  };
  const receiptLanguageLabelMap: Record<'en' | 'ar', string> = {
    en: 'English',
    ar: 'Arabic',
  };

  const validate = () => {
    if (!customerName.trim()) {
      Alert.alert('Missing info', 'Customer name is required');
      return false;
    }

    if (!customerPhone.trim()) {
      Alert.alert('Missing info', 'Customer phone is required');
      return false;
    }

    if (cart.length === 0) {
      Alert.alert('Empty cart', 'Add at least one product');
      return false;
    }

    return true;
  };

  const numericDiscount = Math.max(0, Number(discount) || 0);
  const finalTotal = Math.max(0, safeTotal - numericDiscount);

  const checkout = async (paymentMethod: 'cash' | 'card') => {
    if (loading || !validate()) return;

    if (discount.trim() && (!Number.isFinite(Number(discount)) || Number(discount) < 0)) {
      Alert.alert('Invalid discount', 'Enter a valid non-negative discount amount');
      return;
    }

    if (numericDiscount > safeTotal) {
      Alert.alert('Invalid discount', 'Discount cannot exceed the cart subtotal');
      return;
    }

    try {
      setProcessingMethod(paymentMethod);
      setLoading(true);

      const result = await submitOrder({
        payment_method: paymentMethod,
        total: finalTotal,
        discount: numericDiscount,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_address: customerAddress.trim(),
        customer_type: customerType,
        receipt_language: receiptLanguage,
        items: cart.map(item => ({
          type: item.type,
          id: item.id,
          price: item.price,
          qty: item.qty,
        })),
      });

      clearCart();

      router.replace({
        pathname: '/receipt',
        params: {
          order_id: result.order_id,
          total: safeTotal,
          payment_method: paymentMethod,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_address: customerAddress.trim(),
          customer_type: customerType,
          receipt_language: receiptLanguage,
          discount: numericDiscount,
          items: JSON.stringify(
            cart.map(i => ({
              name: i.name,
              qty: i.qty,
              price: i.price,
            }))
          ),
        },
      });

    } catch (e: any) {
      Alert.alert(
        'Checkout failed',
        e?.response?.data?.message || 'Insufficient stock'
      );
    } finally {
      setLoading(false);
      setProcessingMethod(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.title}>Checkout</Text>

      <Text style={[styles.label, {color: isDark ? '#f9fafb' : '#111827'}]}>Customer Name *</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor={placeholderTextColor}
        placeholder="Enter customer name"
        value={customerName}
        onChangeText={setCustomerName}
      />

      <Text style={[styles.label, {color: isDark ? '#f9fafb' : '#111827'}]}>Customer Phone *</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor={placeholderTextColor}
        placeholder="Enter customer phone"
        keyboardType="phone-pad"
        value={customerPhone}
        onChangeText={setCustomerPhone}
      />

      <Text style={[styles.label, {color: isDark ? '#f9fafb' : '#111827'}]}>Customer Address</Text>
      <TextInput
        style={[styles.input, styles.addressInput]}
        placeholderTextColor={placeholderTextColor}
        placeholder="Enter customer address"
        value={customerAddress}
        onChangeText={setCustomerAddress}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
      />

      <Text style={[styles.label, {color: isDark ? '#f9fafb' : '#111827'}]}>Customer Type</Text>
      {isIOS ? (
        <>
          <Pressable
            style={styles.iosDropdownButton}
            onPress={() => setShowCustomerTypeModal(true)}
          >
            <Text style={styles.iosDropdownText}>{customerTypeLabelMap[customerType]}</Text>
            <Ionicons name="chevron-down" size={18} color="#6b7280" />
          </Pressable>
          <Modal
            visible={showCustomerTypeModal}
            transparent
            animationType="fade"
            onRequestClose={() => setShowCustomerTypeModal(false)}
          >
            <Pressable
              style={styles.modalOverlay}
              onPress={() => setShowCustomerTypeModal(false)}
            >
              <View style={styles.dropdownModal}>
                <Text style={styles.dropdownTitle}>Select Customer Type</Text>
                {(['vip', 'good', 'normal', 'bad'] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.dropdownItem,
                      customerType === type && styles.dropdownItemSelected,
                    ]}
                    onPress={() => {
                      setCustomerType(type);
                      setShowCustomerTypeModal(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownItemText,
                        customerType === type && styles.dropdownItemTextSelected,
                      ]}
                    >
                      {customerTypeLabelMap[type]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Pressable>
          </Modal>
        </>
      ) : (
        <View style={styles.pickerWrapper}>
          <Picker
            selectedValue={customerType}
            onValueChange={(value) => setCustomerType(value)}
            style={styles.picker}
            itemStyle={styles.pickerItem}
          >
            <Picker.Item label="VIP" value="vip" />
            <Picker.Item label="Good" value="good" />
            <Picker.Item label="Normal" value="normal" />
            <Picker.Item label="Bad" value="bad" />
          </Picker>
          <View pointerEvents="none" style={styles.pickerIcon}>
            <Ionicons name="chevron-down" size={18} color="#6b7280" />
          </View>
        </View>
      )}

      <Text style={[styles.label, {color: isDark ? '#f9fafb' : '#111827'}]}>Discount (KD)</Text>
      <TextInput
        style={styles.input}
        placeholderTextColor={placeholderTextColor}
        placeholder="0.00"
        keyboardType="decimal-pad"
        value={discount}
        onChangeText={setDiscount}
      />

      <Text style={[styles.label, {color: isDark ? '#f9fafb' : '#111827'}]}>Receipt Language</Text>
      {isIOS ? (
        <>
          <Pressable
            style={styles.iosDropdownButton}
            onPress={() => setShowReceiptLanguageModal(true)}
          >
            <Text style={styles.iosDropdownText}>{receiptLanguageLabelMap[receiptLanguage]}</Text>
            <Ionicons name="chevron-down" size={18} color="#6b7280" />
          </Pressable>
          <Modal
            visible={showReceiptLanguageModal}
            transparent
            animationType="fade"
            onRequestClose={() => setShowReceiptLanguageModal(false)}
          >
            <Pressable
              style={styles.modalOverlay}
              onPress={() => setShowReceiptLanguageModal(false)}
            >
              <View style={styles.dropdownModal}>
                <Text style={styles.dropdownTitle}>Select Receipt Language</Text>
                {(['en', 'ar'] as const).map((lang) => (
                  <TouchableOpacity
                    key={lang}
                    style={[
                      styles.dropdownItem,
                      receiptLanguage === lang && styles.dropdownItemSelected,
                    ]}
                    onPress={() => {
                      setReceiptLanguage(lang);
                      setShowReceiptLanguageModal(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownItemText,
                        receiptLanguage === lang && styles.dropdownItemTextSelected,
                      ]}
                    >
                      {receiptLanguageLabelMap[lang]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Pressable>
          </Modal>
        </>
      ) : (
        <View style={styles.pickerWrapper}>
          <Picker
            selectedValue={receiptLanguage}
            onValueChange={(value) => setReceiptLanguage(value)}
            style={styles.picker}
            itemStyle={styles.pickerItem}
          >
            <Picker.Item label="English" value="en" />
            <Picker.Item label="Arabic" value="ar" />
          </Picker>
          <View pointerEvents="none" style={styles.pickerIcon}>
            <Ionicons name="chevron-down" size={18} color="#6b7280" />
          </View>
        </View>
      )}

      <View style={[styles.summary, {borderColor: isDark ? '#f9fafb' : '#111827'}]}>
        <Text style={[styles.total, {color: isDark ? '#f9fafb' : '#111827'}]}>
          Total: {finalTotal.toFixed(2)} KWD
        </Text>
      </View>

      <Pressable
        style={[
          styles.button,
          styles.cash,
          loading && processingMethod !== 'cash' ? styles.buttonDisabled : null,
        ]}
        disabled={loading}
        onPress={() => checkout('cash')}
      >
        <Text style={styles.buttonText}>
          {processingMethod === 'cash' ? 'Processing...' : 'Cash Payment'}
        </Text>
      </Pressable>

      <Pressable
        style={[
          styles.button,
          styles.card,
          loading && processingMethod !== 'card' ? styles.buttonDisabled : null,
        ]}
        disabled={loading}
        onPress={() => checkout('card')}
      >
        <Text style={styles.buttonText}>
          {processingMethod === 'card' ? 'Processing...' : 'Card Payment'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}


const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 16,
    color: '#111827',
  },
  label: {
    fontSize: 14,
    marginTop: 12,
    marginBottom: 6,
    color: '#111827',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#fff',
  },
  addressInput: {
    minHeight: 80,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
    position: 'relative',
  },
  picker: {
    height: 50,
    color: '#111827',
    paddingRight: 36,
  },
  pickerItem: {
    color: '#111827',
    fontSize: 16,
  },
  pickerIcon: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    ...Platform.select({
      android: {
        display: 'none',
      },
    }),
  },
  iosDropdownButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: '#fff',
  },
  iosDropdownText: {
    fontSize: 16,
    color: '#111827',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dropdownModal: {
    width: '100%',
    maxHeight: '70%',
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
  },
  dropdownTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  dropdownItemSelected: {
    backgroundColor: '#eff6ff',
  },
  dropdownItemText: {
    fontSize: 16,
    color: '#111827',
  },
  dropdownItemTextSelected: {
    color: '#2563eb',
    fontWeight: '600',
  },
  summary: {
    marginVertical: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#d1d5db',
  },
  total: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  button: {
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  cash: {
    backgroundColor: '#16a34a',
  },
  card: {
    backgroundColor: '#2563eb',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});
