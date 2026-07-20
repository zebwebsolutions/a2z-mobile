import { useRouter } from 'expo-router';
import { Alert } from 'react-native';
import { useState } from 'react';
import { api } from '@/src/services/api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProductForm, { clearCreateProductDraft } from '@/src/components/ProductForm';

export default function NewProductScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);

  const submit = async (formData: FormData) => {
    if (saving) return;

    try {
      setSaving(true);
      await api.post('/products', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Accept: 'application/json',
        },
        timeout: 60000,
        transformRequest: () => formData,
      });

      clearCreateProductDraft();

      Alert.alert('Success', 'Product added successfully', [
        { text: 'OK', onPress: () => router.replace('/(tabs)/products') },
      ]);
    } catch (e: any) {
      if (e?.code === 'ECONNABORTED') {
        Alert.alert(
          'Request timed out',
          'Upload took longer than expected. The product may still have been added. Please check Products list.',
          [{ text: 'Open Products', onPress: () => router.replace('/(tabs)/products') }]
        );
        return;
      }

      Alert.alert(
        'Failed',
        e?.response?.data?.message || 'Could not add product'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProductForm
      mode="create"
      loading={saving}
      paddingTop={insets.top}
      onSubmit={submit}
    />
  );
}
