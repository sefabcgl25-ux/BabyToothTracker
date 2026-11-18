
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';

type DevelopmentReportProps = {
  childId: string;
  childName: string;
  teeth: {
    id: number;
    status: 'waiting' | 'grown' | 'lost';
  }[];
  theme: {
    dark: string;
    purple: string;
    lightPurple: string;
    border: string;
    card: string;
  };
};

type EventRecord = {
  id: string;
  tooth_number: number;
  status: 'waiting' | 'grown' | 'lost';
  event_date: string;
};

type BrushingRecord = {
  id: string;
  session: 'morning' | 'evening';
  brushed_on: string;
};

export default function DevelopmentReport({
  childId,
  childName,
  teeth,
  theme,
}: DevelopmentReportProps) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [brushings, setBrushings] = useState<BrushingRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);

    const [eventResult, brushingResult] = await Promise.all([
      supabase
        .from('tooth_events')
        .select('id, tooth_number, status, event_date')
        .eq('child_id', childId)
        .order('event_date', { ascending: false }),

      supabase
        .from('brushing_logs')
        .select('id, session, brushed_on')
        .eq('child_id', childId)
        .order('brushed_on', { ascending: false }),
    ]);

    if (eventResult.error || brushingResult.error) {
      console.log(
        'Development report error:',
        eventResult.error || brushingResult.error
      );
      Alert.alert('Hata', 'Gelişim raporu yüklenemedi.');
      setLoading(false);
      return;
    }

    setEvents((eventResult.data || []) as EventRecord[]);
    setBrushings((brushingResult.data || []) as BrushingRecord[]);
    setLoading(false);
  }, [childId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const grownCount = teeth.filter(
    tooth => tooth.status === 'grown'
  ).length;

  const lostCount = teeth.filter(
    tooth => tooth.status === 'lost'
  ).length;

  const waitingCount = teeth.filter(
    tooth => tooth.status === 'waiting'
  ).length;

  const totalTeeth = teeth.length;

  const progress =
    totalTeeth > 0
      ? Math.round(((grownCount + lostCount) / totalTeeth) * 100)
      : 0;

  const today = new Date().toLocaleDateString('en-CA');

  const todayBrushings = brushings.filter(
    item => item.brushed_on === today
  );

  const morningCount = brushings.filter(
    item => item.session === 'morning'
  ).length;

  const eveningCount = brushings.filter(
    item => item.session === 'evening'
  ).length;

  const last7Days = new Date();
  last7Days.setDate(last7Days.getDate() - 6);

  const sevenDaysAgo = last7Days.toLocaleDateString('en-CA');

  const weeklyBrushings = brushings.filter(
    item =>
      item.brushed_on >= sevenDaysAgo &&
      item.brushed_on <= today
  ).length;

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const latestEvents = events.slice(0, 5);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={theme.purple} />
        <Text style={{ color: theme.dark, marginTop: 10 }}>
          Gelişim raporu hazırlanıyor...
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Text style={{ fontSize: 25 }}>📊</Text>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.dark }]}>
            Gelişim Raporu
          </Text>
          <Text style={[styles.subtitle, { color: theme.dark }]}>
            {childName}'in küçük gülüş hikâyesi
          </Text>
        </View>

        <TouchableOpacity
          onPress={loadReport}
          style={styles.refreshButton}
        >
          <Text style={{ fontSize: 21 }}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.progressCard}>
        <View style={styles.progressTop}>
          <View>
            <Text style={styles.progressLabel}>
              Diş gelişimi
            </Text>
            <Text style={styles.progressNumber}>
              %{progress}
            </Text>
          </View>

          <Text style={{ fontSize: 42 }}>🦷</Text>
        </View>

        <View style={styles.progressBackground}>
          <View
            style={[
              styles.progressFill,
              { width: `${progress}%` },
            ]}
          />
        </View>

        <Text style={styles.progressDescription}>
          {grownCount + lostCount} / {totalTeeth} diş için gelişim kaydı
        </Text>
      </View>

      <Text style={[styles.sectionTitle, { color: theme.dark }]}>
        🦷 Diş Durumu
      </Text>

      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: '#E6F7EF' }]}>
          <Text style={styles.statEmoji}>🦷</Text>
          <Text style={[styles.statNumber, { color: '#168B59' }]}>
            {grownCount}
          </Text>
          <Text style={styles.statLabel}>Çıkan</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: '#FFF1E5' }]}>
          <Text style={styles.statEmoji}>🧚</Text>
          <Text style={[styles.statNumber, { color: '#D17B35' }]}>
            {lostCount}
          </Text>
          <Text style={styles.statLabel}>Düşen</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: '#F0EDFF' }]}>
          <Text style={styles.statEmoji}>⏳</Text>
          <Text style={[styles.statNumber, { color: '#8B70D6' }]}>
            {waitingCount}
          </Text>
          <Text style={styles.statLabel}>Bekleyen</Text>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: theme.dark }]}>
        🪥 Fırçalama Alışkanlığı
      </Text>

      <View style={styles.brushingCard}>
        <View style={styles.brushingRow}>
          <View style={styles.brushingInfo}>
            <Text style={styles.brushingEmoji}>☀️</Text>
            <View>
              <Text style={[styles.brushingLabel, { color: theme.dark }]}>
                Sabah
              </Text>
              <Text style={[styles.brushingHint, { color: theme.dark }]}>
                Toplam kayıt
              </Text>
            </View>
          </View>

          <Text style={[styles.brushingNumber, { color: theme.purple }]}>
            {morningCount}
          </Text>
        </View>

        <View style={styles.brushingDivider} />

        <View style={styles.brushingRow}>
          <View style={styles.brushingInfo}>
            <Text style={styles.brushingEmoji}>🌙</Text>
            <View>
              <Text style={[styles.brushingLabel, { color: theme.dark }]}>
                Akşam
              </Text>
              <Text style={[styles.brushingHint, { color: theme.dark }]}>
                Toplam kayıt
              </Text>
            </View>
          </View>

          <Text style={[styles.brushingNumber, { color: theme.purple }]}>
            {eveningCount}
          </Text>
        </View>

        <View style={styles.brushingDivider} />

        <View style={styles.brushingRow}>
          <View style={styles.brushingInfo}>
            <Text style={styles.brushingEmoji}>📅</Text>
            <View>
              <Text style={[styles.brushingLabel, { color: theme.dark }]}>
                Son 7 gün
              </Text>
              <Text style={[styles.brushingHint, { color: theme.dark }]}>
                Fırçalama kaydı
              </Text>
            </View>
          </View>

          <Text style={[styles.brushingNumber, { color: theme.purple }]}>
            {weeklyBrushings}
          </Text>
        </View>
      </View>

      <View style={styles.todayCard}>
        <Text style={[styles.todayTitle, { color: theme.dark }]}>
          Bugünkü fırçalama
        </Text>

        <View style={styles.todayRow}>
          <View style={styles.todayItem}>
            <Text style={{ fontSize: 22 }}>☀️</Text>
            <Text style={[styles.todayLabel, { color: theme.dark }]}>
              Sabah
            </Text>
            <Text style={styles.todayStatus}>
              {todayBrushings.some(item => item.session === 'morning')
                ? '✓ Yapıldı'
                : '○ Bekliyor'}
            </Text>
          </View>

          <View style={styles.todayItem}>
            <Text style={{ fontSize: 22 }}>🌙</Text>
            <Text style={[styles.todayLabel, { color: theme.dark }]}>
              Akşam
            </Text>
            <Text style={styles.todayStatus}>
              {todayBrushings.some(item => item.session === 'evening')
                ? '✓ Yapıldı'
                : '○ Bekliyor'}
            </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: theme.dark }]}>
        📖 Son Diş Gelişmeleri
      </Text>

      {latestEvents.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={{ fontSize: 30 }}>🌱</Text>
          <Text style={[styles.emptyTitle, { color: theme.dark }]}>
            İlk gelişim kaydını bekliyoruz
          </Text>
          <Text style={[styles.emptyText, { color: theme.dark }]}>
            Dişlerde değişiklik oldukça raporunda burada görünecek.
          </Text>
        </View>
      ) : (
        <View style={styles.eventsCard}>
          {latestEvents.map(event => (
            <View key={event.id} style={styles.eventRow}>
              <Text style={{ fontSize: 23 }}>
                {event.status === 'grown' ? '🦷' : '🧚'}
              </Text>

              <View style={{ flex: 1 }}>
                <Text style={[styles.eventTitle, { color: theme.dark }]}>
                  {event.tooth_number}. diş{' '}
                  {event.status === 'grown' ? 'çıktı' : 'düştü'}
                </Text>
                <Text style={[styles.eventDate, { color: theme.dark }]}>
                  {formatDate(event.event_date)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.footer}>
        <Text style={styles.footerEmoji}>💜</Text>
        <Text style={[styles.footerText, { color: theme.dark }]}>
          Her çocuğun gelişim yolculuğu kendine özeldir. Bu rapor
          kayıtlarını takip etmek içindir; tıbbi değerlendirme değildir.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    marginTop: 18,
    marginBottom: 12,
  },
  loading: {
    padding: 30,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#EEE7FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 11,
    opacity: 0.65,
    marginTop: 4,
  },
  refreshButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F0EBFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressCard: {
    backgroundColor: '#7660C9',
    borderRadius: 18,
    padding: 17,
    marginBottom: 22,
  },
  progressTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },
  progressLabel: {
    color: '#FFFFFF',
    fontSize: 12,
    opacity: 0.9,
    fontWeight: '600',
  },
  progressNumber: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    marginTop: 3,
  },
  progressBackground: {
    height: 9,
    borderRadius: 8,
    backgroundColor: '#A99BE0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
  },
  progressDescription: {
    color: '#FFFFFF',
    fontSize: 10,
    marginTop: 9,
    opacity: 0.9,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 12,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 22,
  },
  statCard: {
    flex: 1,
    borderRadius: 15,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statEmoji: {
    fontSize: 21,
    marginBottom: 5,
  },
  statNumber: {
    fontSize: 25,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 10,
    color: '#5D6270',
    marginTop: 3,
    fontWeight: '600',
  },
  brushingCard: {
    backgroundColor: '#F8F6FF',
    borderRadius: 16,
    paddingHorizontal: 14,
    marginBottom: 13,
  },
  brushingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  brushingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brushingEmoji: {
    fontSize: 23,
  },
  brushingLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  brushingHint: {
    fontSize: 10,
    opacity: 0.6,
    marginTop: 3,
  },
  brushingNumber: {
    fontSize: 23,
    fontWeight: '900',
  },
  brushingDivider: {
    height: 1,
    backgroundColor: '#E8E2F3',
  },
  todayCard: {
    backgroundColor: '#FFF8E9',
    borderRadius: 16,
    padding: 14,
    marginBottom: 22,
  },
  todayTitle: {
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 12,
  },
  todayRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  todayItem: {
    alignItems: 'center',
    gap: 5,
  },
  todayLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  todayStatus: {
    color: '#8A6A31',
    fontSize: 10,
    fontWeight: '700',
  },
  eventsCard: {
    backgroundColor: '#F8F6FF',
    borderRadius: 16,
    paddingHorizontal: 13,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#EAE5F3',
  },
  eventTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  eventDate: {
    fontSize: 10,
    opacity: 0.65,
    marginTop: 4,
  },
  emptyCard: {
    backgroundColor: '#F8F6FF',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 10,
  },
  emptyText: {
    fontSize: 11,
    opacity: 0.65,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 17,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
  },
  footerEmoji: {
    fontSize: 18,
  },
  footerText: {
    flex: 1,
    fontSize: 10,
    opacity: 0.65,
    lineHeight: 16,
  },
});
