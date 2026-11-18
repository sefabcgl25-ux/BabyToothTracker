
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { supabase } from '../lib/supabase';

type Theme = {
  dark: string;
  purple: string;
  lightPurple: string;
  border: string;
  card: string;
};

type Props = {
  childId: string;
  childName: string;
  theme: Theme;
};

type Task = {
  key: string;
  title: string;
  description: string;
  emoji: string;
  points: number;
};

type Accessory = {
  key: string;
  stars: number;
  emoji: string;
  name: string;
};

const tasks: Task[] = [
  {
    key: 'morning_brush',
    title: 'Sabah dişlerini fırçala',
    description: 'Güne temiz ve sağlıklı bir gülümsemeyle başla.',
    emoji: '🌞',
    points: 10,
  },
  {
    key: 'evening_brush',
    title: 'Akşam dişlerini fırçala',
    description: 'Uyumadan önce dişlerini temizlemeyi unutma.',
    emoji: '🌙',
    points: 10,
  },
  {
    key: 'drink_water',
    title: 'Su iç',
    description: 'Gün boyunca yeterince su içmeye çalış.',
    emoji: '💧',
    points: 5,
  },
  {
    key: 'healthy_food',
    title: 'Sağlıklı beslen',
    description: 'Bugün sağlıklı bir yiyecek seç.',
    emoji: '🍎',
    points: 5,
  },
  {
    key: 'tooth_care',
    title: 'Dişlerine iyi bak',
    description: 'Diş sağlığın için güzel bir alışkanlık kazan.',
    emoji: '🦷',
    points: 5,
  },
];

const accessories: Accessory[] = [
  {
    key: 'bow',
    stars: 25,
    emoji: '🎀',
    name: 'Sevimli fiyonk',
  },
  {
    key: 'crown',
    stars: 50,
    emoji: '👑',
    name: 'Altın taç',
  },
  {
    key: 'glasses',
    stars: 100,
    emoji: '🕶️',
    name: 'Havalı gözlük',
  },
  {
    key: 'star',
    stars: 200,
    emoji: '🌟',
    name: 'Parlayan yıldız',
  },
];

const getToday = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

export default function ToothCareGame({
  childId,
  childName,
  theme,
}: Props) {
  const [completedTasks, setCompletedTasks] = useState<string[]>([]);
  const [totalStars, setTotalStars] = useState(0);
  const [equippedAccessory, setEquippedAccessory] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [savingTask, setSavingTask] = useState<string | null>(null);
  const [savingAccessory, setSavingAccessory] = useState(false);

  const today = getToday();

  useEffect(() => {
    loadTasks();
  }, [childId]);

  const loadTasks = async () => {
    try {
      setLoading(true);

      const { data: taskData, error: taskError } = await supabase
        .from('tooth_game_tasks')
        .select('task_key')
        .eq('child_id', childId)
        .eq('task_date', today);

      if (taskError) throw taskError;

      const { data: progressData, error: progressError } =
        await supabase
          .from('tooth_game_progress')
          .select('total_stars, equipped_accessory')
          .eq('child_id', childId)
          .maybeSingle();

      if (progressError) throw progressError;

      setCompletedTasks(
        (taskData || []).map(item => item.task_key)
      );

      setTotalStars(progressData?.total_stars || 0);

      setEquippedAccessory(
        progressData?.equipped_accessory || null
      );
    } catch (error: any) {
      Alert.alert(
        'Yükleme hatası',
        error.message || 'Oyun bilgileri yüklenemedi.'
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleTask = async (task: Task) => {
    if (savingTask !== null || savingAccessory) return;

    const isCompleted = completedTasks.includes(task.key);
    const newCompletedState = !isCompleted;

    try {
      setSavingTask(task.key);

      const { data, error } = await supabase.rpc(
        'toggle_tooth_game_task',
        {
          p_child_id: childId,
          p_task_key: task.key,
          p_task_date: today,
          p_points: task.points,
          p_completed: newCompletedState,
        }
      );

      if (error) throw error;

      if (newCompletedState) {
        setCompletedTasks(previous =>
          previous.includes(task.key)
            ? previous
            : [...previous, task.key]
        );
      } else {
        setCompletedTasks(previous =>
          previous.filter(key => key !== task.key)
        );
      }

      if (typeof data === 'number') {
        setTotalStars(data);
      } else {
        setTotalStars(previous =>
          Math.max(
            0,
            previous +
              (isCompleted ? -task.points : task.points)
          )
        );
      }
    } catch (error: any) {
      Alert.alert(
        'Kayıt hatası',
        error.message || 'Görev güncellenemedi.'
      );
    } finally {
      setSavingTask(null);
    }
  };

  const selectAccessory = async (accessory: Accessory) => {
    if (savingAccessory || savingTask !== null) return;

    if (totalStars < accessory.stars) {
      Alert.alert(
        'Henüz açılmadı ⭐',
        `${accessory.name} aksesuarını açmak için ${accessory.stars} yıldıza ihtiyacın var.`
      );
      return;
    }

    const newAccessory =
      equippedAccessory === accessory.key ? null : accessory.key;

    try {
      setSavingAccessory(true);

      const { error } = await supabase
        .from('tooth_game_progress')
        .update({
          equipped_accessory: newAccessory,
          updated_at: new Date().toISOString(),
        })
        .eq('child_id', childId);

      if (error) throw error;

      setEquippedAccessory(newAccessory);

      Alert.alert(
        newAccessory ? 'Harika! 🎉' : 'Aksesuar çıkarıldı',
        newAccessory
          ? `${accessory.name} artık diş dostunun üzerinde!`
          : 'Diş dostunun aksesuarı çıkarıldı.'
      );
    } catch (error: any) {
      Alert.alert(
        'Kayıt hatası',
        error.message || 'Aksesuar kaydedilemedi.'
      );
    } finally {
      setSavingAccessory(false);
    }
  };

  const earnedPoints = tasks
    .filter(task => completedTasks.includes(task.key))
    .reduce((total, task) => total + task.points, 0);

  const progress = (completedTasks.length / tasks.length) * 100;

  const morningCompleted =
    completedTasks.includes('morning_brush');

  const eveningCompleted =
    completedTasks.includes('evening_brush');

  const happiness =
    50 +
    (morningCompleted ? 25 : 0) +
    (eveningCompleted ? 25 : 0);

  const mascot =
    happiness === 100
      ? '🥰'
      : happiness === 75
        ? '😊'
        : '🦷';

  const selectedAccessory = accessories.find(
    item => item.key === equippedAccessory
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.purple} />
        <Text style={[styles.loadingText, { color: theme.dark }]}>
          Oyun hazırlanıyor...
        </Text>
      </View>
    );
  }

  return (
    <View>
      {/* MASKOT */}
      <View
        style={[
          styles.mascotCard,
          {
            backgroundColor: theme.lightPurple,
            borderColor: theme.border,
          },
        ]}
      >
        <View style={styles.mascotArea}>
          <Text style={styles.mascot}>{mascot}</Text>

          {selectedAccessory && (
            <Text style={styles.equippedAccessory}>
              {selectedAccessory.emoji}
            </Text>
          )}
        </View>

        <Text style={[styles.greeting, { color: theme.dark }]}>
          Merhaba {childName}! 💗
        </Text>

        <Text style={[styles.mascotDescription, { color: theme.dark }]}>
          Bugünkü diş bakım görevlerini tamamla ve minik yıldızlarını kazan!
        </Text>

        <View style={styles.happinessBox}>
          <View style={styles.happinessHeading}>
            <Text style={[styles.happinessTitle, { color: theme.dark }]}>
              😊 Diş dostunun mutluluğu
            </Text>

            <Text style={[styles.happinessPercent, { color: theme.purple }]}>
              %{happiness}
            </Text>
          </View>

          <View style={styles.happinessTrack}>
            <View
              style={[
                styles.happinessFill,
                {
                  width: `${happiness}%`,
                  backgroundColor: theme.purple,
                },
              ]}
            />
          </View>

          <Text style={styles.happinessHint}>
            {happiness === 100
              ? 'Diş dostun çok mutlu! 🥰'
              : 'Sabah ve akşam dişlerini fırçalayarak onu mutlu et!'}
          </Text>
        </View>

        <View style={styles.scoreContainer}>
          <View style={styles.scoreBox}>
            <Text style={styles.scoreEmoji}>⭐</Text>
            <Text style={[styles.scoreNumber, { color: theme.dark }]}>
              {totalStars}
            </Text>
            <Text style={[styles.scoreLabel, { color: theme.dark }]}>
              Toplam yıldız
            </Text>
          </View>

          <View style={styles.scoreDivider} />

          <View style={styles.scoreBox}>
            <Text style={styles.scoreEmoji}>🏆</Text>
            <Text style={[styles.scoreNumber, { color: theme.dark }]}>
              {earnedPoints}
            </Text>
            <Text style={[styles.scoreLabel, { color: theme.dark }]}>
              Bugünkü puan
            </Text>
          </View>
        </View>
      </View>

      {/* AKSESUAR SEÇİMİ */}
      <View
        style={[
          styles.accessoryCard,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
          },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          🎁 Diş dostunun aksesuarları
        </Text>

        <Text style={styles.accessoryHint}>
          Yıldız biriktir, aksesuarları aç ve diş dostunu süsle!
        </Text>

        <View style={styles.accessoryList}>
          {accessories.map(accessory => {
            const unlocked = totalStars >= accessory.stars;
            const selected = equippedAccessory === accessory.key;

            return (
              <TouchableOpacity
                key={accessory.key}
                activeOpacity={0.8}
                disabled={savingAccessory || savingTask !== null}
                onPress={() => selectAccessory(accessory)}
                style={[
                  styles.accessoryItem,
                  {
                    borderColor: selected
                      ? theme.purple
                      : theme.border,
                    backgroundColor: selected
                      ? theme.lightPurple
                      : '#FFF8FC',
                    opacity: unlocked ? 1 : 0.55,
                  },
                ]}
              >
                <Text style={styles.accessoryEmoji}>
                  {unlocked ? accessory.emoji : '🔒'}
                </Text>

                <Text style={[styles.accessoryName, { color: theme.dark }]}>
                  {accessory.name}
                </Text>

                <Text style={[styles.accessoryCost, { color: theme.purple }]}>
                  ⭐ {accessory.stars}
                </Text>

                <Text style={styles.accessoryStatus}>
                  {selected
                    ? 'Takılı ✓'
                    : unlocked
                      ? 'Seç'
                      : 'Kilitli'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {savingAccessory && (
          <View style={styles.savingAccessory}>
            <ActivityIndicator size="small" color={theme.purple} />
            <Text style={styles.accessoryHint}>
              Aksesuar kaydediliyor...
            </Text>
          </View>
        )}

        <Text style={styles.accessoryFooter}>
          Seçili aksesuara tekrar dokunarak çıkarabilirsin.
        </Text>
      </View>

      {/* GÜNLÜK İLERLEME */}
      <View style={styles.progressSection}>
        <View style={styles.progressHeading}>
          <Text style={[styles.sectionTitle, { color: theme.dark }]}>
            Günlük ilerleme
          </Text>

          <Text style={[styles.progressPercent, { color: theme.purple }]}>
            %{Math.round(progress)}
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progress}%`,
                backgroundColor: theme.purple,
              },
            ]}
          />
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: theme.dark }]}>
        🌈 Bugünün görevleri
      </Text>

      {tasks.map(task => {
        const completed = completedTasks.includes(task.key);
        const isSaving = savingTask === task.key;

        return (
          <TouchableOpacity
            key={task.key}
            activeOpacity={0.8}
            disabled={savingTask !== null || savingAccessory}
            onPress={() => toggleTask(task)}
            style={[
              styles.taskCard,
              {
                backgroundColor: completed
                  ? theme.lightPurple
                  : theme.card,
                borderColor: completed
                  ? theme.purple
                  : theme.border,
              },
            ]}
          >
            <View style={styles.taskEmojiBox}>
              <Text style={styles.taskEmoji}>{task.emoji}</Text>
            </View>

            <View style={styles.taskTextArea}>
              <Text
                style={[
                  styles.taskTitle,
                  { color: theme.dark },
                  completed && styles.completedText,
                ]}
              >
                {task.title}
              </Text>

              <Text style={styles.taskDescription}>
                {task.description}
              </Text>

              <Text style={[styles.taskPoints, { color: theme.purple }]}>
                ⭐ {task.points} puan
              </Text>
            </View>

            <View
              style={[
                styles.checkCircle,
                {
                  backgroundColor: completed
                    ? theme.purple
                    : '#FFFFFF',
                  borderColor: theme.purple,
                },
              ]}
            >
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text
                  style={[
                    styles.checkText,
                    { color: completed ? '#FFFFFF' : theme.purple },
                  ]}
                >
                  {completed ? '✓' : '+'}
                </Text>
              )}
            </View>
          </TouchableOpacity>
        );
      })}

      {completedTasks.length === tasks.length && (
        <View
          style={[
            styles.successCard,
            { backgroundColor: theme.lightPurple },
          ]}
        >
          <Text style={styles.successEmoji}>🎉</Text>

          <Text style={[styles.successTitle, { color: theme.dark }]}>
            Harikasın {childName}!
          </Text>

          <Text style={[styles.successDescription, { color: theme.dark }]}>
            Bugünün tüm görevlerini tamamladın. Diş dostun seninle gurur
            duyuyor!
          </Text>
        </View>
      )}

      {/* ÖNERİ */}
      <View style={styles.tipCard}>
        <Text style={styles.tipEmoji}>💡</Text>

        <View style={{ flex: 1 }}>
          <Text style={[styles.tipTitle, { color: theme.dark }]}>
            Minik diş dostunun önerisi
          </Text>

          <Text style={styles.tipText}>
            Dişlerini günde iki kez, sabah ve akşam, yaşına uygun
            miktarda florürlü diş macunuyla fırçalamayı alışkanlık haline
            getir.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.refreshButton}
        onPress={async () => {
          await loadTasks();
          Alert.alert(
            'Yenilendi! 🎉',
            'Görevlerin ve yıldızların güncel durumu yüklendi.'
          );
        }}
        disabled={savingTask !== null || savingAccessory || loading}
      >
        <Text style={[styles.refreshText, { color: theme.purple }]}>
          ↻ Görevleri yenile
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  mascotCard: {
    borderRadius: 25,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    marginBottom: 18,
  },
  mascotArea: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  mascot: {
    fontSize: 75,
  },
  equippedAccessory: {
    position: 'absolute',
    top: -5,
    right: 2,
    fontSize: 37,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  mascotDescription: {
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
    opacity: 0.8,
  },
  happinessBox: {
    width: '100%',
    marginTop: 18,
  },
  happinessHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  happinessTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  happinessPercent: {
    fontSize: 13,
    fontWeight: '900',
  },
  happinessTrack: {
    height: 10,
    borderRadius: 10,
    backgroundColor: '#EDE5EE',
    overflow: 'hidden',
  },
  happinessFill: {
    height: '100%',
    borderRadius: 10,
  },
  happinessHint: {
    color: '#95889A',
    fontSize: 10,
    marginTop: 7,
    textAlign: 'center',
  },
  scoreContainer: {
    flexDirection: 'row',
    width: '100%',
    marginTop: 20,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: 'rgba(150,120,150,0.18)',
  },
  scoreBox: {
    flex: 1,
    alignItems: 'center',
  },
  scoreEmoji: {
    fontSize: 25,
  },
  scoreNumber: {
    fontSize: 25,
    fontWeight: '900',
    marginTop: 4,
  },
  scoreLabel: {
    fontSize: 10,
    marginTop: 3,
    fontWeight: '600',
  },
  scoreDivider: {
    width: 1,
    backgroundColor: 'rgba(150,120,150,0.2)',
  },
  accessoryCard: {
    borderRadius: 21,
    borderWidth: 1,
    padding: 16,
    marginBottom: 22,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '900',
    marginBottom: 13,
  },
  accessoryHint: {
    fontSize: 11,
    lineHeight: 17,
    color: '#95889A',
    marginBottom: 12,
  },
  accessoryList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  accessoryItem: {
    width: '47%',
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
  },
  accessoryEmoji: {
    fontSize: 30,
  },
  accessoryName: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 6,
    textAlign: 'center',
  },
  accessoryCost: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 5,
  },
  accessoryStatus: {
    fontSize: 10,
    color: '#95889A',
    marginTop: 5,
    fontWeight: '700',
  },
  savingAccessory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  accessoryFooter: {
    fontSize: 10,
    color: '#95889A',
    marginTop: 13,
    textAlign: 'center',
  },
  progressSection: {
    marginBottom: 25,
  },
  progressHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressPercent: {
    fontSize: 15,
    fontWeight: '900',
  },
  progressTrack: {
    height: 12,
    borderRadius: 10,
    backgroundColor: '#EDE5EE',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 10,
  },
  taskCard: {
    minHeight: 105,
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 11,
  },
  taskEmojiBox: {
    width: 53,
    height: 53,
    borderRadius: 17,
    backgroundColor: '#FFF8FC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  taskEmoji: {
    fontSize: 29,
  },
  taskTextArea: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  completedText: {
    textDecorationLine: 'line-through',
  },
  taskDescription: {
    fontSize: 10,
    color: '#95889A',
    lineHeight: 15,
    marginTop: 4,
  },
  taskPoints: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 6,
  },
  checkCircle: {
    width: 31,
    height: 31,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  checkText: {
    fontSize: 19,
    fontWeight: '900',
  },
  successCard: {
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 15,
  },
  successEmoji: {
    fontSize: 45,
  },
  successTitle: {
    fontSize: 19,
    fontWeight: '900',
    marginTop: 8,
  },
  successDescription: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 7,
  },
  tipCard: {
    flexDirection: 'row',
    backgroundColor: '#FFF8E9',
    borderRadius: 19,
    padding: 15,
    marginTop: 15,
    alignItems: 'flex-start',
  },
  tipEmoji: {
    fontSize: 25,
    marginRight: 11,
  },
  tipTitle: {
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 5,
  },
  tipText: {
    color: '#8C806E',
    fontSize: 11,
    lineHeight: 17,
  },
  refreshButton: {
    alignItems: 'center',
    padding: 16,
    marginBottom: 15,
  },
  refreshText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
