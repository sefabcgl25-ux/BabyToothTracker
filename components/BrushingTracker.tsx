
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';

import { supabase } from '../lib/supabase';

type BrushingSession = 'morning' | 'evening';

type BrushingLog = {
  id: string;
  session: BrushingSession;
  brushed_on: string;
  created_at: string;
};

type BrushingTrackerProps = {
  childId: string;
  theme: {
    dark: string;
    purple: string;
    lightPurple: string;
    border: string;
    card: string;
  };
};

const getLocalDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const formatDate = (dateString: string) => {
  const [year, month, day] = dateString.split('-');
  return `${day}.${month}.${year}`;
};

const badges = [
  {
    id: 1,
    title: 'İlk Fırçalama',
    description: 'İlk fırçalama kaydını oluştur!',
    emoji: '🪥',
    target: 1,
  },
  {
    id: 2,
    title: 'Minik Başlangıç',
    description: '7 fırçalama kaydına ulaş!',
    emoji: '🌱',
    target: 7,
  },
  {
    id: 3,
    title: 'Fırçalama Yıldızı',
    description: '30 fırçalama kaydına ulaş!',
    emoji: '⭐',
    target: 30,
  },
];

const brushingSteps = [
  {
    emoji: '🪥',
    title: 'Fırçamızı hazırlayalım!',
    description:
      'Yumuşak kıllı diş fırçamızı ve yaşımıza uygun florürlü diş macunumuzu alalım.',
    color: '#FFF0D9',
  },
  {
    emoji: '😁',
    title: 'Ön dişlerimizi fırçalayalım!',
    description:
      'Dişlerimizin ön tarafını küçük ve nazik dairelerle fırçalayalım.',
    color: '#FCE8F0',
  },
  {
    emoji: '🦷',
    title: 'Arka dişleri unutmayalım!',
    description:
      'Dişlerimizin iç taraflarını ve çiğneme yüzeylerini de temizleyelim.',
    color: '#E8F2FF',
  },
  {
    emoji: '👅',
    title: 'Dilimize de merhaba!',
    description:
      'Dilimizin üzerini de nazikçe temizleyelim.',
    color: '#F0EAFE',
  },
  {
    emoji: '✨',
    title: 'Harika iş çıkardık!',
    description:
      'Fırçalamayı yaklaşık iki dakika sürdürelim. Fazla macunu tükürelim ve bir büyüğümüzden yardım alalım.',
    color: '#E8F7E8',
  },
];

export default function BrushingTracker({
  childId,
  theme,
}: BrushingTrackerProps) {
  const [logs, setLogs] = useState<BrushingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<BrushingSession | null>(null);

  const [secondsLeft, setSecondsLeft] = useState(120);
  const [timerRunning, setTimerRunning] = useState(false);

  const today = getLocalDate(new Date());

  // Kendi hazırladığın öğretici diş fırçalama videosu
  const player = useVideoPlayer(
    require('../assets/brushing-guide.mp4'),
    videoPlayer => {
      videoPlayer.loop = true;
      videoPlayer.muted = false;
    }
  );

  useEffect(() => {
    player.play();

    return () => {
      player.pause();
    };
  }, [player]);

  useEffect(() => {
    if (!timerRunning) return;

    const interval = setInterval(() => {
      setSecondsLeft(previous => {
        if (previous <= 1) {
          clearInterval(interval);
          setTimerRunning(false);
          Alert.alert(
            '🎉 Harika iş çıkardın!',
            'İki dakikalık fırçalama tamamlandı. Dişlerin şimdi ışıl ışıl!'
          );
          return 0;
        }

        return previous - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [timerRunning]);

  const loadLogs = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('brushing_logs')
        .select('id, session, brushed_on, created_at')
        .eq('child_id', childId)
        .order('brushed_on', { ascending: false });

      if (error) throw error;

      setLogs((data || []) as BrushingLog[]);
    } catch (error: any) {
      Alert.alert(
        'Yükleme hatası',
        error.message || 'Fırçalama kayıtları yüklenemedi.'
      );
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const todayLogs = logs.filter(log => log.brushed_on === today);

  const isCompleted = (session: BrushingSession) =>
    todayLogs.some(log => log.session === session);

  const saveBrushing = async (session: BrushingSession) => {
    if (saving) return;

    const existingLog = todayLogs.find(
      log => log.session === session
    );

    try {
      setSaving(session);

      if (existingLog) {
        const { error } = await supabase
          .from('brushing_logs')
          .delete()
          .eq('id', existingLog.id)
          .eq('child_id', childId);

        if (error) throw error;

        setLogs(previous =>
          previous.filter(log => log.id !== existingLog.id)
        );
      } else {
        const { data, error } = await supabase
          .from('brushing_logs')
          .insert({
            child_id: childId,
            session,
            brushed_on: today,
          })
          .select('id, session, brushed_on, created_at')
          .single();

        if (error) throw error;

        setLogs(previous => [
          data as BrushingLog,
          ...previous,
        ]);

        const newTotal = logs.length + 1;
        const oldBadge = badges.find(
          badge => badge.target === newTotal
        );

        if (oldBadge) {
          Alert.alert(
            `${oldBadge.emoji} Yeni rozet kazandın!`,
            `${oldBadge.title} rozetini kazandınız. Harika gidiyorsunuz!`
          );
        }
      }
    } catch (error: any) {
      Alert.alert(
        'Kayıt hatası',
        error.message || 'Fırçalama kaydedilemedi.'
      );
    } finally {
      setSaving(null);
    }
  };

  const startTimer = () => {
    if (secondsLeft === 0) {
      setSecondsLeft(120);
    }

    setTimerRunning(true);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(120);
  };

  const formatTimer = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(
      remainingSeconds
    ).padStart(2, '0')}`;
  };

  const recentLogs = logs.slice(0, 7);
  const completedCount = logs.length;

  const timerProgress = (120 - secondsLeft) / 120;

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
      <View style={styles.heading}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.dark }]}>
            🪥 Diş Fırçalama
          </Text>
          <Text style={styles.subtitle}>
            Her gün sağlıklı gülüşlere bir adım!
          </Text>
        </View>

        <View
          style={[
            styles.countBadge,
            { backgroundColor: theme.lightPurple },
          ]}
        >
          <Text style={[styles.countNumber, { color: theme.purple }]}>
            {completedCount}
          </Text>
          <Text style={styles.countLabel}>Kayıt</Text>
        </View>
      </View>

      {/* ÖĞRETİCİ VİDEO */}

      <View style={styles.videoCard}>
        <Text style={styles.videoTitle}>
          🎬 Dişlerimizi Nasıl Fırçalarız?
        </Text>

        <Text style={styles.videoSubtitle}>
          Haydi videomuzu izleyelim ve doğru fırçalamayı öğrenelim!
        </Text>

        <VideoView
  player={player}
  style={styles.video}
  nativeControls
  contentFit="contain"
/>

        <View style={styles.videoNote}>
          <Text style={styles.videoNoteText}>
            💗 Videoyu izleyerek dişlerimizi doğru şekilde fırçalamayı öğrenebiliriz.
          </Text>
        </View>
      </View>

      {/* ÇOCUKLARA ÖZEL REHBER */}

      <View style={styles.guideSection}>
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          📖 Dişlerimizi Nasıl Fırçalarız?
        </Text>

        <Text style={styles.guideIntro}>
          Haydi, beş kolay adımda dişlerimizi tertemiz yapalım!
        </Text>

        {brushingSteps.map((step, index) => (
          <View
            key={index}
            style={[
              styles.guideStep,
              { backgroundColor: step.color },
            ]}
          >
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>
                {index + 1}
              </Text>
            </View>

            <Text style={styles.stepEmoji}>
              {step.emoji}
            </Text>

            <View style={styles.stepTextArea}>
              <Text style={styles.stepTitle}>
                {step.title}
              </Text>
              <Text style={styles.stepDescription}>
                {step.description}
              </Text>
            </View>
          </View>
        ))}

        <View style={styles.parentTip}>
          <Text style={styles.parentTipTitle}>
            💡 Anne ve babaya küçük not
          </Text>
          <Text style={styles.parentTipText}>
            Dişler günde iki kez, yaklaşık iki dakika fırçalanmalıdır.
            Çocuğun yaşına uygun florürlü diş macunu kullanılmalı ve
            fırçalama ebeveyn gözetiminde yapılmalıdır.
          </Text>
        </View>
      </View>

      {/* İKİ DAKİKALIK ZAMANLAYICI */}

      <View style={styles.timerCard}>
        <Text style={styles.timerTitle}>
          ⏱️ İki Dakikalık Fırçalama
        </Text>

        <Text style={styles.timerSubtitle}>
          Fırçalamaya başlayalım, zamanımızı takip edelim!
        </Text>

        <View style={styles.timerCircle}>
          <Text style={styles.timerEmoji}>🪥</Text>
          <Text style={styles.timerText}>
            {formatTimer(secondsLeft)}
          </Text>
          <Text style={styles.timerRemaining}>
            {secondsLeft === 0
              ? 'Tamamlandı!'
              : 'Kalan süre'}
          </Text>
        </View>

        <View style={styles.progressBackground}>
          <View
            style={[
              styles.progressFill,
              { width: `${timerProgress * 100}%` },
            ]}
          />
        </View>

        <View style={styles.timerButtons}>
          <TouchableOpacity
            style={styles.timerMainButton}
            onPress={
              timerRunning
                ? () => setTimerRunning(false)
                : startTimer
            }
          >
            <Text style={styles.timerMainButtonText}>
              {timerRunning
                ? '⏸ Duraklat'
                : secondsLeft === 0
                ? '🔄 Yeniden başlat'
                : secondsLeft === 120
                ? '▶ Başla'
                : '▶ Devam et'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.timerResetButton}
            onPress={resetTimer}
          >
            <Text style={styles.timerResetText}>
              Sıfırla
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* GÜNLÜK TAKİP */}

      <View style={styles.todayArea}>
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          Bugünkü fırçalama
        </Text>

        <TouchableOpacity
          activeOpacity={0.8}
          disabled={saving !== null || loading}
          onPress={() => saveBrushing('morning')}
          style={[
            styles.sessionButton,
            {
              backgroundColor: isCompleted('morning')
                ? '#E9F7E7'
                : '#FFF8E9',
              borderColor: isCompleted('morning')
                ? '#A8D6A1'
                : '#F1DEB5',
            },
          ]}
        >
          <Text style={styles.sessionEmoji}>🌞</Text>

          <View style={styles.sessionTextArea}>
            <Text style={styles.sessionTitle}>Sabah</Text>
            <Text style={styles.sessionDescription}>
              {isCompleted('morning')
                ? 'Bugünkü sabah fırçalama tamamlandı!'
                : 'Sabah fırçalama kaydı oluştur'}
            </Text>
          </View>

          {saving === 'morning' ? (
            <ActivityIndicator color="#5C9A56" />
          ) : (
            <View
              style={[
                styles.checkCircle,
                isCompleted('morning') && styles.checkedCircle,
              ]}
            >
              <Text style={styles.checkText}>
                {isCompleted('morning') ? '✓' : '+'}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          disabled={saving !== null || loading}
          onPress={() => saveBrushing('evening')}
          style={[
            styles.sessionButton,
            {
              backgroundColor: isCompleted('evening')
                ? '#E9F7E7'
                : '#F0F2FF',
              borderColor: isCompleted('evening')
                ? '#A8D6A1'
                : '#D9DDF7',
            },
          ]}
        >
          <Text style={styles.sessionEmoji}>🌙</Text>

          <View style={styles.sessionTextArea}>
            <Text style={styles.sessionTitle}>Akşam</Text>
            <Text style={styles.sessionDescription}>
              {isCompleted('evening')
                ? 'Bugünkü akşam fırçalama tamamlandı!'
                : 'Akşam fırçalama kaydı oluştur'}
            </Text>
          </View>

          {saving === 'evening' ? (
            <ActivityIndicator color="#5C9A56" />
          ) : (
            <View
              style={[
                styles.checkCircle,
                isCompleted('evening') && styles.checkedCircle,
              ]}
            >
              <Text style={styles.checkText}>
                {isCompleted('evening') ? '✓' : '+'}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <Text style={styles.smallHint}>
          Tamamlanan bir kayda tekrar dokunarak kaydı kaldırabilirsin.
        </Text>
      </View>

      {/* ROZETLER */}

      <View style={styles.badgeSection}>
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          🏆 Diş Perisi Rozetleri
        </Text>

        <View style={styles.badgeList}>
          {badges.map(badge => {
            const earned = completedCount >= badge.target;

            return (
              <View
                key={badge.id}
                style={[
                  styles.badgeItem,
                  {
                    backgroundColor: earned
                      ? '#FFF6DF'
                      : '#F7F5F8',
                    borderColor: earned
                      ? '#F0D89B'
                      : '#EBE5ED',
                  },
                ]}
              >
                <View
                  style={[
                    styles.badgeEmojiArea,
                    {
                      backgroundColor: earned
                        ? '#FFE8A8'
                        : '#ECE8EF',
                    },
                  ]}
                >
                  <Text style={styles.badgeEmoji}>
                    {earned ? badge.emoji : '🔒'}
                  </Text>
                </View>

                <View style={styles.badgeTextArea}>
                  <Text style={styles.badgeTitle}>
                    {badge.title}
                  </Text>
                  <Text style={styles.badgeDescription}>
                    {earned
                      ? 'Rozet kazanıldı!'
                      : badge.description}
                  </Text>
                </View>

                {earned && (
                  <Text style={styles.earnedMark}>✓</Text>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* GEÇMİŞ KAYITLARI */}

      <View style={styles.historySection}>
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          📅 Son Fırçalama Kayıtları
        </Text>

        {loading ? (
          <ActivityIndicator
            color={theme.purple}
            style={{ marginVertical: 18 }}
          />
        ) : recentLogs.length === 0 ? (
          <Text style={styles.emptyText}>
            Henüz fırçalama kaydı yok. İlk kaydınızı oluşturabilirsiniz. 💗
          </Text>
        ) : (
          recentLogs.map(log => (
            <View key={log.id} style={styles.historyRow}>
              <Text style={styles.historyEmoji}>
                {log.session === 'morning' ? '🌞' : '🌙'}
              </Text>

              <Text style={styles.historyDate}>
                {formatDate(log.brushed_on)}
              </Text>

              <Text style={styles.historySession}>
                {log.session === 'morning' ? 'Sabah' : 'Akşam'}
              </Text>

              <Text style={styles.historyCheck}>✓</Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 23,
    borderWidth: 1,
    padding: 16,
    marginBottom: 18,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 11,
    color: '#A18E9A',
    marginTop: 5,
  },
  countBadge: {
    minWidth: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countNumber: {
    fontSize: 21,
    fontWeight: '900',
  },
  countLabel: {
    fontSize: 9,
    color: '#927C91',
    fontWeight: '700',
  },
  videoCard: {
    backgroundColor: '#FFF2F8',
    borderRadius: 20,
    padding: 13,
    marginBottom: 22,
    overflow: 'hidden',
  },
  videoTitle: {
    color: '#765A8B',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
  },
  videoSubtitle: {
    color: '#A18E9A',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 13,
    lineHeight: 17,
  },
  video: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    borderRadius: 14,
    overflow: 'hidden',
  },
  videoNote: {
    backgroundColor: '#FFFFFF',
    borderRadius: 13,
    padding: 11,
    marginTop: 11,
  },
  videoNoteText: {
    color: '#806B8E',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 17,
  },
  guideSection: {
    marginBottom: 22,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '900',
    marginBottom: 11,
  },
  guideIntro: {
    fontSize: 11,
    color: '#A18E9A',
    marginBottom: 12,
    lineHeight: 17,
  },
  guideStep: {
    minHeight: 82,
    borderRadius: 16,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
  },
  stepNumber: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    color: '#806B8E',
    fontWeight: '900',
    fontSize: 12,
  },
  stepEmoji: {
    fontSize: 29,
    marginHorizontal: 10,
  },
  stepTextArea: {
    flex: 1,
  },
  stepTitle: {
    color: '#665873',
    fontSize: 12,
    fontWeight: '900',
  },
  stepDescription: {
    color: '#897B8D',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  parentTip: {
    backgroundColor: '#F3EEFA',
    borderRadius: 15,
    padding: 13,
    marginTop: 5,
  },
  parentTipTitle: {
    color: '#765A8B',
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 6,
  },
  parentTipText: {
    color: '#81758A',
    fontSize: 10,
    lineHeight: 16,
  },
  timerCard: {
    backgroundColor: '#F0F2FF',
    borderRadius: 20,
    padding: 15,
    alignItems: 'center',
    marginBottom: 22,
  },
  timerTitle: {
    fontSize: 15,
    color: '#665E9A',
    fontWeight: '900',
  },
  timerSubtitle: {
    color: '#918BAE',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 6,
  },
  timerCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#FFFFFF',
    borderWidth: 5,
    borderColor: '#DCD8FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 17,
  },
  timerEmoji: {
    fontSize: 25,
  },
  timerText: {
    color: '#7568A9',
    fontSize: 29,
    fontWeight: '900',
    marginTop: 2,
  },
  timerRemaining: {
    color: '#A39BB7',
    fontSize: 10,
    fontWeight: '700',
  },
  progressBackground: {
    height: 9,
    width: '100%',
    backgroundColor: '#DDD9F0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#A98BC9',
    borderRadius: 10,
  },
  timerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 15,
  },
  timerMainButton: {
    backgroundColor: '#9279B9',
    borderRadius: 14,
    paddingHorizontal: 19,
    paddingVertical: 12,
  },
  timerMainButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  timerResetButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  timerResetText: {
    color: '#806B8E',
    fontSize: 12,
    fontWeight: '800',
  },
  todayArea: {
    marginBottom: 20,
  },
  sessionButton: {
    minHeight: 76,
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    marginBottom: 9,
  },
  sessionEmoji: {
    fontSize: 29,
    marginRight: 12,
  },
  sessionTextArea: {
    flex: 1,
  },
  sessionTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#665873',
  },
  sessionDescription: {
    fontSize: 10,
    color: '#988B9B',
    marginTop: 4,
  },
  checkCircle: {
    width: 29,
    height: 29,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#C9B9C9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkedCircle: {
    backgroundColor: '#73B96C',
    borderColor: '#73B96C',
  },
  checkText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  smallHint: {
    fontSize: 10,
    color: '#A493A0',
    lineHeight: 15,
    marginTop: 2,
  },
  badgeSection: {
    marginBottom: 20,
  },
  badgeList: {
    gap: 8,
  },
  badgeItem: {
    minHeight: 68,
    borderRadius: 15,
    borderWidth: 1,
    padding: 9,
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeEmojiArea: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeEmoji: {
    fontSize: 24,
  },
  badgeTextArea: {
    flex: 1,
    marginLeft: 11,
  },
  badgeTitle: {
    color: '#665873',
    fontSize: 12,
    fontWeight: '900',
  },
  badgeDescription: {
    color: '#A18E9A',
    fontSize: 10,
    marginTop: 4,
  },
  earnedMark: {
    color: '#5C9A56',
    fontSize: 20,
    fontWeight: '900',
    marginHorizontal: 5,
  },
  historySection: {
    marginBottom: 3,
  },
  historyRow: {
    minHeight: 39,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1EAF0',
  },
  historyEmoji: {
    fontSize: 17,
    width: 30,
  },
  historyDate: {
    flex: 1,
    fontSize: 11,
    color: '#76677B',
    fontWeight: '700',
  },
  historySession: {
    fontSize: 11,
    color: '#988B9B',
    marginRight: 12,
  },
  historyCheck: {
    fontSize: 15,
    color: '#65A75D',
    fontWeight: '900',
  },
  emptyText: {
    color: '#A18E9A',
    fontSize: 11,
    lineHeight: 18,
    paddingVertical: 8,
  },
});
