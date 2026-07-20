import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import {
  fetchRepair,
  updateRepair,
} from '@/src/services/repair.service';
import { useColorScheme } from '@/hooks/use-color-scheme';

type RepairStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'delivered'
  | 'cancelled';

function formatRepairDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

export default function RepairDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';

  const [repair, setRepair] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadRepair();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadRepair = async () => {
    try {
      setLoading(true);
      const data = await fetchRepair(Number(id));
      setRepair(data);
    } catch {
      Alert.alert('Error', 'Unable to load repair');
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const changeStatus = async (status: RepairStatus) => {
    try {
      setSaving(true);
      const updated = await updateRepair(repair.id, { status });
      setRepair(updated);
    } catch {
      Alert.alert('Error', 'Failed to update status');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, isDark && styles.containerDark]}>
        <ActivityIndicator size="large" color={isDark ? '#fff' : '#2563eb'} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        isDark && styles.containerDark,
        { paddingTop: insets.top + 8 },
      ]}
    >
      <Pressable style={styles.topBack} onPress={() => router.back()}>
        <Ionicons name="chevron-back" size={18} color={isDark ? '#f9fafb' : '#111827'} />
        <Text style={[styles.topBackText, isDark && styles.textPrimaryDark]}>Back</Text>
      </Pressable>

      <Text style={[styles.title, isDark && styles.textPrimaryDark]}>Repair #{repair.id}</Text>

      {(formatRepairDate(repair.created_at) || formatRepairDate(repair.updated_at)) && (
        <View style={[styles.section, isDark && styles.sectionDark]}>
          {formatRepairDate(repair.created_at) && (
            <>
              <Text style={[styles.label, isDark && styles.labelDark]}>Created</Text>
              <Text style={[styles.value, isDark && styles.textPrimaryDark]}>
                {formatRepairDate(repair.created_at)}
              </Text>
            </>
          )}
          {formatRepairDate(repair.updated_at) && (
            <>
              <Text style={[styles.label, styles.updatedLabel, isDark && styles.labelDark]}>Updated</Text>
              <Text style={[styles.value, isDark && styles.textPrimaryDark]}>
                {formatRepairDate(repair.updated_at)}
              </Text>
            </>
          )}
        </View>
      )}

      {/* CUSTOMER */}
      <View style={[styles.section, isDark && styles.sectionDark]}>
        <Text style={[styles.label, isDark && styles.labelDark]}>Customer</Text>
        <Text style={[styles.value, isDark && styles.textPrimaryDark]}>{repair.customer_name}</Text>
        <Text style={[styles.value, isDark && styles.textPrimaryDark]}>{repair.customer_phone}</Text>
      </View>

      {/* DEVICE */}
      <View style={[styles.section, isDark && styles.sectionDark]}>
        <Text style={[styles.label, isDark && styles.labelDark]}>Device</Text>
        <Text style={[styles.value, isDark && styles.textPrimaryDark]}>{repair.device_model}</Text>
        {repair.imei && (
          <Text style={[styles.value, isDark && styles.textPrimaryDark]}>IMEI: {repair.imei}</Text>
        )}
      </View>

      {/* ISSUE */}
      <View style={[styles.section, isDark && styles.sectionDark]}>
        <Text style={[styles.label, isDark && styles.labelDark]}>Problem</Text>
        <Text style={[styles.value, isDark && styles.textPrimaryDark]}>
          {repair.problem_description}
        </Text>
      </View>

      {/* STATUS */}
      <View style={[styles.section, isDark && styles.sectionDark]}>
        <Text style={[styles.label, isDark && styles.labelDark]}>Status</Text>

        <View style={styles.statusRow}>
          {(
            [
              'pending',
              'in_progress',
              'completed',
              'delivered',
              'cancelled',
            ] as RepairStatus[]
          ).map((s) => (
            <Pressable
              key={s}
              disabled={saving}
              onPress={() => changeStatus(s)}
              style={[
                styles.statusBtn,
                isDark && styles.statusBtnDark,
                repair.status === s && styles.activeStatus,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  isDark && styles.labelDark,
                  repair.status === s && styles.activeText,
                ]}
              >
                {s.replace('_', ' ').toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* COST */}
      <View style={[styles.section, isDark && styles.sectionDark]}>
        <Text style={[styles.label, isDark && styles.labelDark]}>Total Cost</Text>
        <Text style={[styles.value, isDark && styles.textPrimaryDark]}>
          {Number(repair.total_cost || 0).toFixed(2)} KWD
        </Text>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 40,
    backgroundColor: '#f8fafc',
  },
  containerDark: {
    backgroundColor: '#0b1220',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 16,
  },
  topBack: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginBottom: 14,
  },
  topBackText: {
    marginLeft: 2,
    fontSize: 16,
    color: '#111',
    fontWeight: '600',
  },
  section: {
    marginBottom: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  sectionDark: {
    backgroundColor: '#111827',
    borderColor: '#374151',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
  },
  updatedLabel: {
    marginTop: 10,
  },
  value: {
    fontSize: 15,
    marginBottom: 2,
    color: '#111827',
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  statusBtnDark: {
    borderColor: '#4b5563',
  },
  activeStatus: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  activeText: {
    color: '#fff',
  },
  textPrimaryDark: {
    color: '#f9fafb',
  },
  labelDark: {
    color: '#d1d5db',
  },
});
