
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { supabase } from '../lib/supabase';

type ReminderSettingsProps = {
  childId: string;
  theme: {
    dark: string;
    purple: string;
    lightPurple: string;
    border: string;
    card: string;
  };
};

type ReminderData = {
  morning_enabled: boolean;
  morning_time: string;
  evening_enabled: boolean;
  evening_time: string;
};

const SOURCE = 'baby_tooth_tracker';

const TIME_OPTIONS = [
  '06:00',
  '06:30',
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00',
  '21:30',
];

const DEFAULT_SETTINGS: ReminderData = {
  morning_enabled: true,
  morning_time: '08:00',
  evening_enabled: true,
  evening_time: '20:00',
};

export default function ReminderSettings({
  childId,
  theme,
}: ReminderSettingsProps) {
  const [settings, setSettings] = useState<ReminderData>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from('reminder_settings')
      .select(
        'morning_enabled, morning_time, evening_enabled, evening_time',
      )
      .eq('child_id', childId)
      .maybeSingle();

    if (error) {
      Alert.alert('Hata', 'Hatırlatma ayarları yüklenemedi.');
      setLoading(false);
      return;
    }

    if (data) {
      setSettings({
        morning_enabled: data.morning_enabled,
        morning_time: String(data.morning_time).slice(0, 5),
        evening_enabled: data.evening_enabled,
        evening_time: String(data.evening_time).slice(0, 5),
      });
    }

    setLoading(false);
  }, [childId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const prepareNotifications = async (): Promise<boolean> => {
    if (process.env.EXPO_OS === 'android') {
      await Notifications.setNotificationChannelAsync('tooth-reminders', {
        name: 'Diş fırçalama hatırlatmaları',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const permission = await Notifications.getPermissionsAsync();

    if (permission.granted) {
      return true;
    }

    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  };

  const cancelOurNotifications = async () => {
    const scheduled =
      await Notifications.getAllScheduledNotificationsAsync();

    const ourNotifications = scheduled.filter(
      notification => notification.content.data?.source === SOURCE,
    );

    await Promise.all(
      ourNotifications.map(notification =>
        Notifications.cancelScheduledNotificationAsync(
          notification.identifier,
        ),
      ),
    );
  };

  const scheduleReminder = async (
    title: string,
    body: string,
    time: string,
  ) => {
    const [hour, minute] = time.split(':').map(Number);

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: {
          source: SOURCE,
        },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: 'tooth-reminders',
      },
    });
  };

  const saveSettings = async (nextSettings: ReminderData) => {
    setSaving(true);

    try {
      const hasEnabledReminder =
        nextSettings.morning_enabled || nextSettings.evening_enabled;

      if (hasEnabledReminder) {
        const permissionGranted = await prepareNotifications();

        if (!permissionGranted) {
          Alert.alert(
            'Bildirim izni gerekli',
            'Hatırlatmaların çalışması için telefon ayarlarından bildirim izni vermelisin.',
          );
          setSaving(false);
          return;
        }
      }

      const { error } = await supabase
        .from('reminder_settings')
        .upsert(
          {
            child_id: childId,
            morning_enabled: nextSettings.morning_enabled,
            morning_time: nextSettings.morning_time,
            evening_enabled: nextSettings.evening_enabled,
            evening_time: nextSettings.evening_time,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'child_id' },
        );

      if (error) {
        throw error;
      }

      await cancelOurNotifications();

      if (nextSettings.morning_enabled) {
        await scheduleReminder(
          'Günaydın! 🦷',
          'Dişlerini fırçalama zamanı. Parlak gülüşünü unutma!',
          nextSettings.morning_time,
        );
      }

      if (nextSettings.evening_enabled) {
        await scheduleReminder(
          'İyi geceler! 🌙',
          'Uyumadan önce dişlerini fırçalamayı unutma!',
          nextSettings.evening_time,
        );
      }

      setSettings(nextSettings);
    } catch (error) {
      console.error('Reminder save error:', error);
      Alert.alert(
        'Hata',
        'Hatırlatma ayarları kaydedilemedi. Lütfen tekrar dene.',
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleReminder = async (type: 'morning' | 'evening') => {
    const nextSettings = {
      ...settings,
      morning_enabled:
        type === 'morning'
          ? !settings.morning_enabled
          : settings.morning_enabled,
      evening_enabled:
        type === 'evening'
          ? !settings.evening_enabled
          : settings.evening_enabled,
    };

    await saveSettings(nextSettings);
  };

  const changeTime = async (
    type: 'morning' | 'evening',
    direction: -1 | 1,
  ) => {
    const currentTime =
      type === 'morning'
        ? settings.morning_time
        : settings.evening_time;

    const currentIndex = TIME_OPTIONS.indexOf(currentTime);
    const safeIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex =
      (safeIndex + direction + TIME_OPTIONS.length) %
      TIME_OPTIONS.length;

    const nextSettings = {
      ...settings,
      [type === 'morning' ? 'morning_time' : 'evening_time']:
        TIME_OPTIONS[nextIndex],
    };

    await saveSettings(nextSettings);
  };

  const renderReminder = (
    type: 'morning' | 'evening',
    title: string,
    description: string,
    emoji: string,
  ) => {
    const isMorning = type === 'morning';
    const enabled = isMorning
      ? settings.morning_enabled
      : settings.evening_enabled;
    const time = isMorning
      ? settings.morning_time
      : settings.evening_time;

    return (
      <View
        style={[
          styles.reminderCard,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
          },
        ]}
      >
        <View style={styles.reminderTop}>
          <View style={styles.reminderInfo}>
            <Text style={styles.emoji}>{emoji}</Text>
            <View style={styles.reminderText}>
              <Text style={[styles.reminderTitle, { color: theme.dark }]}>
                {title}
              </Text>
              <Text style={styles.description}>{description}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.switchButton,
              {
                backgroundColor: enabled ? theme.purple : '#D9DDE5',
              },
            ]}
            onPress={() => toggleReminder(type)}
            disabled={saving}
          >
            <View
              style={[
                styles.switchCircle,
                { alignSelf: enabled ? 'flex-end' : 'flex-start' },
              ]}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.timeRow}>
          <Text style={[styles.timeLabel, { color: theme.dark }]}>
            Hatırlatma saati
          </Text>

          <View style={styles.timeControls}>
            <TouchableOpacity
              style={[
                styles.timeButton,
                { backgroundColor: theme.lightPurple },
              ]}
              onPress={() => changeTime(type, -1)}
              disabled={saving}
            >
              <Text style={[styles.timeButtonText, { color: theme.dark }]}>
                −
              </Text>
            </TouchableOpacity>

            <Text style={[styles.timeText, { color: theme.dark }]}>
              {time}
            </Text>

            <TouchableOpacity
              style={[
                styles.timeButton,
                { backgroundColor: theme.lightPurple },
              ]}
              onPress={() => changeTime(type, 1)}
              disabled={saving}
            >
              <Text style={[styles.timeButtonText, { color: theme.dark }]}>
                +
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.timeHint}>
          Saati değiştirmek için + veya − düğmelerini kullan.
        </Text>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator color={theme.purple} />
        <Text style={styles.loadingText}>Hatırlatmalar yükleniyor...</Text>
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
          <Text style={styles.headerEmoji}>🔔</Text>
        </View>

        <View style={styles.headerText}>
          <Text style={[styles.heading, { color: theme.dark }]}>
            Akıllı Hatırlatmalar
          </Text>
          <Text style={styles.subtitle}>
            Minik gülüşler için günlük hatırlatmalar
          </Text>
        </View>
      </View>

      {renderReminder(
        'morning',
        'Sabah fırçalama',
        'Güne temiz dişlerle başla!',
        '☀️',
      )}

      {renderReminder(
        'evening',
        'Akşam fırçalama',
        'Uyumadan önce dişlerini fırçala.',
        '🌙',
      )}

      {saving && (
        <View style={styles.savingRow}>
          <ActivityIndicator size="small" color={theme.purple} />
          <Text style={styles.savingText}>Ayarlar kaydediliyor...</Text>
        </View>
      )}

      <Text style={styles.footer}>
        Bildirimler telefonunda yerel olarak planlanır. Uygulama kapalıyken
        de çalışmaları beklenir.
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFF2D9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerEmoji: {
    fontSize: 25,
  },
  headerText: {
    flex: 1,
  },
  heading: {
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    color: '#8993A4',
    fontSize: 12,
    marginTop: 4,
  },
  reminderCard: {
    borderWidth: 1,
    borderRadius: 17,
    padding: 13,
    marginBottom: 12,
  },
  reminderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reminderInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  emoji: {
    fontSize: 27,
    marginRight: 10,
  },
  reminderText: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  description: {
    color: '#8993A4',
    fontSize: 11,
    marginTop: 3,
  },
  switchButton: {
    width: 48,
    height: 27,
    borderRadius: 20,
    padding: 3,
    justifyContent: 'center',
  },
  switchCircle: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 15,
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  timeControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timeButton: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeButtonText: {
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 24,
  },
  timeText: {
    fontSize: 17,
    fontWeight: '900',
    minWidth: 52,
    textAlign: 'center',
  },
  timeHint: {
    color: '#A0A8B5',
    fontSize: 10,
    marginTop: 8,
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    color: '#8993A4',
    fontSize: 12,
    marginTop: 8,
  },
  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  savingText: {
    color: '#8993A4',
    fontSize: 11,
    marginLeft: 8,
  },
  footer: {
    color: '#A0A8B5',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
});
