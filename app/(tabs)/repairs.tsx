import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { fetchRepairs, Repair } from '@/src/services/repair.service';
import { useColorScheme } from '@/hooks/use-color-scheme';

function formatRepairDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString();
}

export default function RepairsScreen() {
  const router = useRouter();
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<Repair['status'] | null>(null);
  const latestRequestRef = useRef(0);
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark'; 


  useEffect(() => {
    loadRepairs(1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setHasMore(true);
      loadRepairs(1, true);
    }, 600);

    return () => clearTimeout(t);
  }, [search, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps



  const loadRepairs = async (pageNumber = 1, refresh = false) => {
    if (loadingMore || (!hasMore && pageNumber !== 1)) return;
    const requestId = ++latestRequestRef.current;

    try {
      if (pageNumber === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      const data = await fetchRepairs({
        page: pageNumber,
        search: search || undefined,
        status: statusFilter || undefined,
      });

      if (requestId !== latestRequestRef.current) return;

      setRepairs((prev) =>
        pageNumber === 1 ? data.data : [...prev, ...data.data]
      );

      setPage(data.current_page);
      setHasMore(data.current_page < data.last_page);
    } catch {
      if (requestId !== latestRequestRef.current) return;
      Alert.alert('Error', 'Failed to load repairs');
    } finally {
      if (requestId !== latestRequestRef.current) return;
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const openRepair = (id: number) => {
    router.push(`/repairs/${id}`);
  };

  const createRepair = () => {
    router.push('/repairs/new');
  };

  const renderStatus = (status?: Repair['status']) => {
    const map = {
      pending: styles.pending,
      in_progress: styles.inProgress,
      completed: styles.completed,
      delivered: styles.delivered,
      cancelled: styles.cancelled,
    };

    const safeStatus = status && map[status] ? status : 'pending';

    return (
      <Text style={[styles.status, map[safeStatus]]}>
        {safeStatus.replace('_', ' ').toUpperCase()}
      </Text>
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, isDark && styles.containerDark]}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View style={[styles.container, isDark && styles.containerDark]}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={[styles.title, {color: isDark ? '#f9fafb' : '#111827'}]}>Repairs</Text>

        <Pressable style={styles.addBtn} onPress={createRepair}>
          <Text style={styles.addText}>+ New</Text>
        </Pressable>
      </View>

      <TextInput
        style={[styles.search, isDark && styles.inputDark]}
        placeholder="Search repairs..."
        placeholderTextColor={isDark ? '#9ca3af' : '#6b7280'}
        value={search}
        onChangeText={setSearch}
      />

      <View style={styles.filterRow}>
        {['pending', 'in_progress', 'completed', 'delivered'].map((s) => (
          <Pressable
            key={s}
            style={[
              styles.chip,
              isDark && styles.chipDark,
              statusFilter === s && styles.chipActive,
            ]}
            onPress={() =>
              setStatusFilter((prev) => (prev === s ? null : s as any))
            }
          >
            <Text
              style={[
                styles.chipText,
                isDark && styles.textPrimaryDark,
                statusFilter === s && styles.chipTextActive,
              ]}
            >
              {s.replace('_', ' ').toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={repairs}
        keyExtractor={(item) => item.id.toString()}
        refreshing={refreshing}
        onRefresh={async() => {
          setRefreshing(true);
          setPage(1);
          setHasMore(true);
          await loadRepairs(1, true);
          setRefreshing(false);
        }}
        onEndReached={() => {
          if (hasMore && !loadingMore) {
            loadRepairs(page + 1);
          }
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null
        }
        ListEmptyComponent={
          !loading ? (
            <Text style={styles.empty}>No repairs found</Text>
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            style={[styles.card, isDark && styles.cardDark]}
            onPress={() => openRepair(item.id)}
          >
            <View style={styles.row}>
              <Text style={[styles.device, isDark && styles.textPrimaryDark]} numberOfLines={1}>
                {item.device_model}
              </Text>
              {renderStatus(item.status)}
            </View>

            <Text style={[styles.customer, isDark && styles.textSecondaryDark]}>
              {item.customer_name} • {item.customer_phone}
            </Text>

            <Text style={[styles.issue, isDark && styles.textMutedDark]} numberOfLines={2}>
              {item.problem_description}
            </Text>

            {formatRepairDate(item.created_at) && (
              <Text style={[styles.date, isDark && styles.textMutedDark]}>
                {formatRepairDate(item.created_at)}
              </Text>
            )}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  containerDark: {
    backgroundColor: '#0b1220',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  addBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addText: {
    color: '#fff',
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#eee',
  },
  cardDark: {
    backgroundColor: '#111827',
    borderColor: '#374151',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  device: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  customer: {
    marginTop: 4,
    fontSize: 14,
    color: '#444',
  },
  issue: {
    marginTop: 4,
    fontSize: 13,
    color: '#666',
  },
  date: {
    marginTop: 12,
    fontSize: 12,
    color: '#6b7280',
  },
  status: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pending: {
    backgroundColor: '#e5e7eb',
    color: '#111',
  },
  inProgress: {
    backgroundColor: '#fde68a',
    color: '#92400e',
  },
  completed: {
    backgroundColor: '#bbf7d0',
    color: '#166534',
  },
  delivered: {
    backgroundColor: '#bbf7d0',
    color: '#166534',
  },
  cancelled: {
    backgroundColor: '#fecaca',
    color: '#7f1d1d',
  },
  empty: {
    textAlign: 'center',
    marginTop: 40,
    color: '#666',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fff',
  },
  chipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  chipDark: {
    backgroundColor: '#111827',
    borderColor: '#4b5563',
  },
  chipText: {
    fontSize: 12,
    color: '#333',
  },
  chipTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  search: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  inputDark: {
    backgroundColor: '#111827',
    borderColor: '#4b5563',
    color: '#f9fafb',
  },
  textPrimaryDark: {
    color: '#f9fafb',
  },
  textSecondaryDark: {
    color: '#d1d5db',
  },
  textMutedDark: {
    color: '#9ca3af',
  },

});
