
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';

type ToothCalendarProps = {
  childId: string;
  theme: {
    dark: string;
    purple: string;
    lightPurple: string;
    border: string;
    card: string;
  };
};

type ToothEvent = {
  id: string;
  tooth_number: number;
  status: 'waiting' | 'grown' | 'lost';
  event_date: string;
};

const TOOTH_NAMES: Record<number, string> = {
  1: 'Üst sağ arka azı dişi',
  2: 'Üst sağ yan azı dişi',
  3: 'Üst sağ köpek dişi',
  4: 'Üst sağ yan kesici diş',
  5: 'Üst sağ ön kesici diş',
  6: 'Üst sol ön kesici diş',
  7: 'Üst sol yan kesici diş',
  8: 'Üst sol köpek dişi',
  9: 'Üst sol yan azı dişi',
  10: 'Üst sol arka azı dişi',
  11: 'Alt sol arka azı dişi',
  12: 'Alt sol yan azı dişi',
  13: 'Alt sol köpek dişi',
  14: 'Alt sol yan kesici diş',
  15: 'Alt sol ön kesici diş',
  16: 'Alt sağ ön kesici diş',
  17: 'Alt sağ yan kesici diş',
  18: 'Alt sağ köpek dişi',
  19: 'Alt sağ yan azı dişi',
  20: 'Alt sağ arka azı dişi',
};

const STATUS_INFO = {
  grown: {
    label: 'Diş çıktı',
    emoji: '🦷',
    color: '#16A36A',
  },
  lost: {
    label: 'Diş düştü',
    emoji: '🧚',
    color: '#E58A45',
  },
  waiting: {
    label: 'Bekliyor',
    emoji: '⏳',
    color: '#9299A8',
  },
};

export default function ToothCalendar({
  childId,
  theme,
}: ToothCalendarProps) {
  const [events, setEvents] = useState<ToothEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('tooth_events')
      .select('id, tooth_number, status, event_date')
      .eq('child_id', childId)
      .order('event_date', { ascending: false });

    if (error) {
      console.log('Tooth calendar error:', error);
      Alert.alert(
        'Hata',
        'Diş geçmişi yüklenemedi. Lütfen tekrar dene.'
      );
      setLoading(false);
      return;
    }

    setEvents((data || []) as ToothEvent[]);
    setLoading(false);
  }, [childId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatTime = (date: string) => {
    return new Date(date).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getMonthName = (date: string) => {
    return new Date(date).toLocaleDateString('tr-TR', {
      month: 'long',
      year: 'numeric',
    });
  };

  const groupedEvents = events.reduce<Record<string, ToothEvent[]>>(
    (groups, event) => {
      const month = getMonthName(event.event_date);

      if (!groups[month]) {
        groups[month] = [];
      }

      groups[month].push(event);
      return groups;
    },
    {}
  );

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={theme.purple} />
        <Text style={{ color: theme.dark, marginTop: 10 }}>
          Diş geçmişi yükleniyor...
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
          <Text style={styles.headerEmoji}>📅</Text>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.dark }]}>
            Diş Gelişim Takvimi
          </Text>
          <Text style={[styles.subtitle, { color: theme.dark }]}>
            Küçük gülüşün büyük değişimleri
          </Text>
        </View>

        <TouchableOpacity onPress={loadEvents} style={styles.refreshButton}>
          <Text style={{ fontSize: 20 }}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryEmoji}>🦷</Text>
          <Text style={[styles.summaryNumber, { color: '#16A36A' }]}>
            {events.filter((event) => event.status === 'grown').length}
          </Text>
          <Text style={[styles.summaryLabel, { color: theme.dark }]}>
            Çıkan
          </Text>
        </View>

        <View style={styles.summaryDivider} />

        <View style={styles.summaryItem}>
          <Text style={styles.summaryEmoji}>🧚</Text>
          <Text style={[styles.summaryNumber, { color: '#E58A45' }]}>
            {events.filter((event) => event.status === 'lost').length}
          </Text>
          <Text style={[styles.summaryLabel, { color: theme.dark }]}>
            Düşen
          </Text>
        </View>

        <View style={styles.summaryDivider} />

        <View style={styles.summaryItem}>
          <Text style={styles.summaryEmoji}>📖</Text>
          <Text style={[styles.summaryNumber, { color: theme.purple }]}>
            {events.length}
          </Text>
          <Text style={[styles.summaryLabel, { color: theme.dark }]}>
            Toplam kayıt
          </Text>
        </View>
      </View>

      {events.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>🌱</Text>
          <Text style={[styles.emptyTitle, { color: theme.dark }]}>
            Hikâyen yeni başlıyor!
          </Text>
          <Text style={[styles.emptyText, { color: theme.dark }]}>
            Bir diş çıktığında veya düştüğünde takviminde burada
            görünecek. İlk güzel anını bekliyoruz!
          </Text>
        </View>
      ) : (
        <View style={styles.timeline}>
          {Object.entries(groupedEvents).map(([month, monthEvents]) => (
            <View key={month} style={styles.monthGroup}>
              <View style={styles.monthHeader}>
                <View style={styles.monthDot} />
                <Text style={[styles.monthTitle, { color: theme.dark }]}>
                  {month}
                </Text>
              </View>

              {monthEvents.map((event, index) => {
                const info = STATUS_INFO[event.status];

                return (
                  <View key={event.id} style={styles.eventRow}>
                    <View style={styles.timelineLine}>
                      <View
                        style={[
                          styles.eventDot,
                          { backgroundColor: info.color },
                        ]}
                      />
                      {index !== monthEvents.length - 1 && (
                        <View style={styles.verticalLine} />
                      )}
                    </View>

                    <View
                      style={[
                        styles.eventCard,
                        { borderColor: theme.border },
                      ]}
                    >
                      <View style={styles.eventTop}>
                        <Text style={styles.eventEmoji}>
                          {info.emoji}
                        </Text>

                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.eventTitle,
                              { color: theme.dark },
                            ]}
                          >
                            {event.tooth_number}. diş - {info.label}
                          </Text>
                          <Text
                            style={[
                              styles.eventDescription,
                              { color: theme.dark },
                            ]}
                          >
                            {TOOTH_NAMES[event.tooth_number] ||
                              'Diş bilgisi'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.dateRow}>
                        <Text style={styles.dateIcon}>🗓️</Text>
                        <Text
                          style={[
                            styles.dateText,
                            { color: theme.dark },
                          ]}
                        >
                          {formatDate(event.event_date)}
                        </Text>
                        <Text
                          style={[
                            styles.timeText,
                            { color: theme.dark },
                          ]}
                        >
                          {formatTime(event.event_date)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <Text style={[styles.footer, { color: theme.dark }]}>
        💜 Her küçük değişim, büyümenin güzel bir hatırası.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    marginTop: 18,
    marginBottom: 10,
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
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#EEE7FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerEmoji: {
    fontSize: 23,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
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
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#F8F6FF',
    borderRadius: 16,
    paddingVertical: 15,
    marginBottom: 20,
  },
  summaryItem: {
    alignItems: 'center',
    flex: 1,
  },
  summaryEmoji: {
    fontSize: 19,
    marginBottom: 5,
  },
  summaryNumber: {
    fontSize: 22,
    fontWeight: '900',
  },
  summaryLabel: {
    fontSize: 10,
    marginTop: 3,
    opacity: 0.7,
  },
  summaryDivider: {
    width: 1,
    height: 42,
    backgroundColor: '#E4DDF3',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 15,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    opacity: 0.7,
  },
  timeline: {
    paddingTop: 3,
  },
  monthGroup: {
    marginBottom: 18,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
  },
  monthDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#A78BFA',
    marginRight: 9,
  },
  monthTitle: {
    fontSize: 14,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  eventRow: {
    flexDirection: 'row',
    minHeight: 100,
  },
  timelineLine: {
    width: 22,
    alignItems: 'center',
  },
  eventDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    marginTop: 15,
    zIndex: 1,
  },
  verticalLine: {
    position: 'absolute',
    top: 25,
    bottom: 0,
    width: 2,
    backgroundColor: '#E6E0F1',
  },
  eventCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  eventTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eventEmoji: {
    fontSize: 25,
    marginRight: 10,
  },
  eventTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  eventDescription: {
    fontSize: 10,
    opacity: 0.65,
    marginTop: 4,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F0EDF5',
  },
  dateIcon: {
    fontSize: 12,
    marginRight: 5,
  },
  dateText: {
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  timeText: {
    fontSize: 10,
    opacity: 0.6,
  },
  footer: {
    fontSize: 10,
    textAlign: 'center',
    opacity: 0.6,
    marginTop: 12,
  },
});
