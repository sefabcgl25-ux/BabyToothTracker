
import React, { useEffect, useState, useRef } from 'react';
import { VideoView, useVideoPlayer } from 'expo-video';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Pressable,
  StatusBar,
  StyleSheet,
  PanResponder,
  Image,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { useFonts, Baloo2_800ExtraBold, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';

import AuthScreen from './components/AuthScreen';
import ToothMemories from './components/ToothMemories';
import ChildJournal from './components/ChildJournal';
import BrushingTracker from './components/BrushingTracker';
import ReminderSettings from './components/ReminderSettings';
import ToothCalendar from './components/ToothCalendar';
import DevelopmentReport from './components/DevelopmentReport';

import ToothCareGame from './components/ToothCareGame';
import GrowthJournal from './components/GrowthJournal';
import { supabase } from './lib/supabase';

type ToothStatus = 'waiting' | 'grown' | 'lost';
type Gender = 'girl' | 'boy';


type Screen =
  | 'home'
  | 'map'
  | 'memories'
  | 'journal'
  | 'brushing'
  | 'reminders'
  | 'calendar'
  | 'report'
  | 'game'
  | 'growth';


type Tooth = {
  id: number;
  status: ToothStatus;
};

type ChildProfile = {
  id: string;
  child_name: string;
  birth_date: string | null;
  gender: Gender | null;
};

const initialTeeth: Tooth[] = Array.from(
  { length: 20 },
  (_, index) => ({
    id: index + 1,
    status: 'waiting',
  })
);

// Üst çene: Dişler ağız boşluğuna doğru bakar.
const upperToothPositions = [
  { x: 18, y: 43, r: -55 },
  { x: 22, y: 32, r: -42 },
  { x: 30, y: 22, r: -28 },
  { x: 40, y: 15, r: -14 },
  { x: 47, y: 12, r: -5 },
  { x: 53, y: 12, r: 5 },
  { x: 60, y: 15, r: 14 },
  { x: 70, y: 22, r: 28 },
  { x: 78, y: 32, r: 42 },
  { x: 82, y: 43, r: 55 },
];

// Alt çene: Dişler üst çeneye doğru bakar.
const lowerToothPositions = [
  { x: 18, y: 57, r: 55 },
  { x: 22, y: 68, r: 42 },
  { x: 30, y: 78, r: 28 },
  { x: 40, y: 85, r: 14 },
  { x: 47, y: 88, r: 5 },
  { x: 53, y: 88, r: -5 },
  { x: 60, y: 85, r: -14 },
  { x: 70, y: 78, r: -28 },
  { x: 78, y: 68, r: -42 },
  { x: 82, y: 57, r: -55 },
];

export default function App() {
  const [fontsLoaded] = useFonts({
    Baloo2_800ExtraBold,
    Baloo2_700Bold,
  });

  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [child, setChild] = useState<ChildProfile | null>(null);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [isAddChildVisible, setIsAddChildVisible] = useState(false);
  const [switchingChild, setSwitchingChild] = useState(false);
  const [loadingChild, setLoadingChild] = useState(false);

  const [childName, setChildName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);

  const [teeth, setTeeth] = useState<Tooth[]>(initialTeeth);
  const [savingChild, setSavingChild] = useState(false);
  const [updatingTooth, setUpdatingTooth] = useState<number | null>(null);
  const [savingGender, setSavingGender] = useState(false);

  const [currentScreen, setCurrentScreen] = useState<Screen>('home');

  const swipeResponder = useRef(
  PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) =>
      gesture.dx > 20 &&
      Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,

    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx > 80 && currentScreen !== 'home') {
        setCurrentScreen('home');
      }
    },
  })
).current;
  // Kız videosu: İlk oynatma sesli, sonraki tekrarlar sessiz.
  const girlVideoPlayer = useVideoPlayer(
    require('./assets/girl-home.mp4'),
    player => {
      player.loop = false;
      player.muted = false;

      player.addListener('playToEnd', () => {
        player.muted = true;
        player.currentTime = 0;
        player.play();
      });
    }
  );

  // Erkek videosu: İlk oynatma sesli, sonraki tekrarlar sessiz.
  const boyVideoPlayer = useVideoPlayer(
    require('./assets/boy-home.mp4'),
    player => {
      player.loop = false;
      player.muted = false;

      player.addListener('playToEnd', () => {
        player.muted = true;
        player.currentTime = 0;
        player.play();
      });
    }
  );

  useEffect(() => {
    if (session && child?.gender && currentScreen === 'home') {
      if (child.gender === 'girl') {
        boyVideoPlayer.pause();
        girlVideoPlayer.play();
      } else {
        girlVideoPlayer.pause();
        boyVideoPlayer.play();
      }
    } else {
      girlVideoPlayer.pause();
      boyVideoPlayer.pause();
    }
  }, [
    session,
    child?.gender,
    currentScreen,
    girlVideoPlayer,
    boyVideoPlayer,
  ]);

  // Oturum kontrolü.
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error(error.message);

      setSession(data.session);
      setCheckingSession(false);
    });

    const { data: authListener } =
      supabase.auth.onAuthStateChange((_event, currentSession) => {
        setSession(currentSession);
      });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Kullanıcı giriş yaptığında çocuk profillerini yükle.
  useEffect(() => {
    if (session) {
      loadChild();
    } else {
      setChild(null);
      setChildren([]);
      setTeeth(initialTeeth);
      setGender(null);
      setCurrentScreen('home');
      setIsAddChildVisible(false);
    }
  }, [session]);

  const loadChild = async () => {
    if (!session) return;

    try {
      setLoadingChild(true);

      const { data, error } = await supabase
        .from('child_profiles')
        .select('id, child_name, birth_date, gender')
        .eq('parent_id', session.user.id)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const profiles = (data || []) as ChildProfile[];

      setChildren(profiles);

      if (profiles.length === 0) {
        setChild(null);
        setTeeth(initialTeeth);
        setGender(null);
        return;
      }

      await selectChild(profiles[0]);
    } catch (error: any) {
      Alert.alert(
        'Yükleme hatası',
        error.message || 'Çocuk bilgileri yüklenemedi.'
      );
    } finally {
      setLoadingChild(false);
    }
  };

  // Seçilen çocuğun diş kayıtlarını yükle.
  const selectChild = async (profile: ChildProfile) => {
    try {
      setSwitchingChild(true);

      setChild(profile);
      setGender(profile.gender);
      setTeeth(initialTeeth);
      setCurrentScreen('home');

      const { data: records, error } = await supabase
        .from('tooth_records')
        .select('tooth_number, status')
        .eq('child_id', profile.id);

      if (error) throw error;

      const existingTeeth = records || [];

      const missingTeeth = initialTeeth
        .filter(
          tooth =>
            !existingTeeth.some(
              record => record.tooth_number === tooth.id
            )
        )
        .map(tooth => ({
          child_id: profile.id,
          tooth_number: tooth.id,
          status: 'waiting',
        }));

      if (missingTeeth.length > 0) {
        const { error: insertError } = await supabase
          .from('tooth_records')
          .upsert(missingTeeth, {
            onConflict: 'child_id,tooth_number',
            ignoreDuplicates: true,
          });

        if (insertError) throw insertError;
      }

      const { data: finalRecords, error: finalError } = await supabase
        .from('tooth_records')
        .select('tooth_number, status')
        .eq('child_id', profile.id);

      if (finalError) throw finalError;

      setTeeth(
        initialTeeth.map(tooth => {
          const record = finalRecords?.find(
            item => item.tooth_number === tooth.id
          );

          return {
            id: tooth.id,
            status: (record?.status || 'waiting') as ToothStatus,
          };
        })
      );
    } catch (error: any) {
      Alert.alert(
        'Çocuk yükleme hatası',
        error.message || 'Çocuğun diş kayıtları yüklenemedi.'
      );
    } finally {
      setSwitchingChild(false);
    }
  };

  // Yeni çocuk profili oluştur.
  const createChild = async () => {
    if (!session) return;

    if (!childName.trim()) {
      Alert.alert('Eksik bilgi', 'Çocuğun adını gir.');
      return;
    }

    if (!gender) {
      Alert.alert('Eksik bilgi', 'Çocuğun cinsiyetini seç.');
      return;
    }

    if (
      birthDate.trim() &&
      !/^\d{4}-\d{2}-\d{2}$/.test(birthDate.trim())
    ) {
      Alert.alert(
        'Tarih formatı',
        'Doğum tarihini YYYY-AA-GG biçiminde gir. Örnek: 2024-05-18'
      );
      return;
    }

    try {
      setSavingChild(true);

      const { data, error } = await supabase
        .from('child_profiles')
        .insert({
          parent_id: session.user.id,
          child_name: childName.trim(),
          birth_date: birthDate.trim() || null,
          gender,
        })
        .select('id, child_name, birth_date, gender')
        .single();

      if (error) throw error;

      const newProfile = data as ChildProfile;

      const toothRows = initialTeeth.map(tooth => ({
        child_id: newProfile.id,
        tooth_number: tooth.id,
        status: 'waiting',
      }));

      const { error: teethError } = await supabase
        .from('tooth_records')
        .insert(toothRows);

      if (teethError) throw teethError;

      setChildren(previous => [...previous, newProfile]);
      setChild(newProfile);
      setGender(newProfile.gender);
      setTeeth(initialTeeth);
      setCurrentScreen('home');
      setIsAddChildVisible(false);

      setChildName('');
      setBirthDate('');

      Alert.alert(
        'Harika! 💗',
        `${newProfile.child_name} için diş profili oluşturuldu.`
      );
    } catch (error: any) {
      Alert.alert(
        'Kayıt başarısız',
        error.message || 'Çocuk profili oluşturulamadı.'
      );
    } finally {
      setSavingChild(false);
    }
  };

  // Çocuğun cinsiyetini kaydet.
  const saveGender = async (selectedGender: Gender) => {
    if (!child) return;

    try {
      setSavingGender(true);

      const { error } = await supabase
        .from('child_profiles')
        .update({ gender: selectedGender })
        .eq('id', child.id);

      if (error) throw error;

      const updatedChild = {
        ...child,
        gender: selectedGender,
      };

      setGender(selectedGender);
      setChild(updatedChild);

      setChildren(previous =>
        previous.map(item =>
          item.id === updatedChild.id ? updatedChild : item
        )
      );

      Alert.alert('Harika! 💗', 'Tasarım tercihin kaydedildi.');
    } catch (error: any) {
      Alert.alert(
        'Kayıt hatası',
        error.message || 'Cinsiyet bilgisi kaydedilemedi.'
      );
    } finally {
      setSavingGender(false);
    }
  };

  // Diş durumunu değiştir ve Supabase'e kaydet.
  const updateTooth = async (id: number) => {
    if (!child || updatingTooth !== null) return;

    const currentTooth = teeth.find(tooth => tooth.id === id);
    if (!currentTooth) return;

    const nextStatus: ToothStatus =
      currentTooth.status === 'waiting'
        ? 'grown'
        : currentTooth.status === 'grown'
        ? 'lost'
        : 'waiting';

    const previousTeeth = teeth;

    setTeeth(previous =>
      previous.map(tooth =>
        tooth.id === id
          ? { ...tooth, status: nextStatus }
          : tooth
      )
    );

    try {
      setUpdatingTooth(id);

      const { error } = await supabase
        .from('tooth_records')
        .update({
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('child_id', child.id)
        .eq('tooth_number', id);

      if (error) throw error;
    } catch (error: any) {
      setTeeth(previousTeeth);

      Alert.alert(
        'Kayıt hatası',
        error.message || 'Diş durumu kaydedilemedi.'
      );
    } finally {
      setUpdatingTooth(null);
    }
  };

  if (!fontsLoaded || checkingSession || (session && loadingChild)) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#D96D9B" />
          <Text style={styles.loadingText}>
            Minik Gülüşler hazırlanıyor...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  // İlk çocuk profili henüz oluşturulmadıysa.
  if (!child) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" />
        <ScrollView
          contentContainerStyle={styles.profileContainer}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.profileLogo}>🦷</Text>

          <Text style={styles.profileTitle}>
            Minik'i tanıyalım!
          </Text>

          <Text style={styles.profileDescription}>
            Diş gelişimini takip etmek için önce çocuğunun
            profilini oluşturalım. 💗
          </Text>

          <View style={styles.formCard}>
            <Text style={styles.label}>Çocuğun adı</Text>
            <TextInput
              style={styles.input}
              placeholder="Örn. Deniz"
              placeholderTextColor="#B7A9BB"
              value={childName}
              onChangeText={setChildName}
            />

            <Text style={styles.label}>Doğum tarihi</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-AA-GG (Örn. 2024-05-18)"
              placeholderTextColor="#B7A9BB"
              value={birthDate}
              onChangeText={setBirthDate}
              keyboardType="numbers-and-punctuation"
            />

            <Text style={styles.label}>Çocuğun cinsiyeti</Text>

            <View style={styles.genderOptions}>
              <TouchableOpacity
                style={[
                  styles.genderOption,
                  gender === 'girl' && styles.girlSelected,
                ]}
                onPress={() => setGender('girl')}
              >
                <Text style={styles.genderEmoji}>👧</Text>
                <Text style={styles.genderText}>Kız</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.genderOption,
                  gender === 'boy' && styles.boySelected,
                ]}
                onPress={() => setGender('boy')}
              >
                <Text style={styles.genderEmoji}>👦</Text>
                <Text style={styles.genderText}>Erkek</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={createChild}
              disabled={savingChild}
            >
              {savingChild ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Profili oluştur 💗
                </Text>
              )}
            </TouchableOpacity>
          </View>

          
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Cinsiyet bilgisi olmayan profil için seçim ekranı.
  if (!child.gender) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.genderPage}>
          <Text style={styles.genderPageEmoji}>🦷</Text>
          <Text style={styles.profileTitle}>
            Minik hangi tasarımı sevsin?
          </Text>
          <Text style={styles.profileDescription}>
            Ana sayfanın görünümünü çocuğunun cinsiyetine göre
            düzenleyelim.
          </Text>

          <TouchableOpacity
            style={[styles.genderLargeOption, styles.girlLarge]}
            onPress={() => saveGender('girl')}
            disabled={savingGender}
          >
            <Text style={styles.genderLargeEmoji}>👧</Text>
            <View style={styles.genderLargeTextArea}>
              <Text style={styles.genderLargeTitle}>Kız çocuğu</Text>
              <Text style={styles.genderLargeDescription}>
                Pembe ve lila tonlarında sevimli tasarım
              </Text>
            </View>
            <Text style={styles.genderArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.genderLargeOption, styles.boyLarge]}
            onPress={() => saveGender('boy')}
            disabled={savingGender}
          >
            <Text style={styles.genderLargeEmoji}>👦</Text>
            <View style={styles.genderLargeTextArea}>
              <Text style={styles.genderLargeTitle}>Erkek çocuğu</Text>
              <Text style={styles.genderLargeDescription}>
                Mavi ve mint tonlarında sevimli tasarım
              </Text>
            </View>
            <Text style={styles.genderArrow}>›</Text>
          </TouchableOpacity>

          {savingGender && (
            <ActivityIndicator
              color="#A36BC0"
              style={{ marginTop: 20 }}
            />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const isGirl = child.gender === 'girl';

  const theme = isGirl
    ? {
        background: '#FFF9FC',
        card: '#FFFFFF',
        dark: '#75465C',
        purple: '#D96D9B',
        lightPurple: '#FCEAF2',
        border: '#F3DCE7',
      }
    : {
        background: '#F5FAFD',
        card: '#FFFFFF',
        dark: '#416D91',
        purple: '#679DC1',
        lightPurple: '#E1F1FA',
        border: '#D9EAF4',
      };

  const componentTheme = {
    dark: theme.dark,
    purple: theme.purple,
    lightPurple: theme.lightPurple,
    border: theme.border,
    card: theme.card,
  };

  const grownCount = teeth.filter(
    tooth => tooth.status === 'grown'
  ).length;

  const lostCount = teeth.filter(
    tooth => tooth.status === 'lost'
  ).length;

  const waitingCount = teeth.filter(
    tooth => tooth.status === 'waiting'
  ).length;

  const progressPercent = Math.round((grownCount / 20) * 100);

  const getToothColor = (status: ToothStatus) => {
    if (status === 'grown') return '#C5E8B8';
    if (status === 'lost') return '#FFD1E1';
    return '#FFFEFA';
  };

  const getToothBorder = (status: ToothStatus) => {
    if (status === 'grown') return '#5C9C58';
    if (status === 'lost') return '#DB78A0';
    return '#D8C9C1';
  };

  // Yeni anatomik diş çizimi.
  const renderTooth = (
    tooth: Tooth,
    index: number,
    positions: typeof upperToothPositions,
    isUpper: boolean = false
  ) => {
    const position = positions[index];

    const toothTypeColors = [
      '#9670B5',
      '#344F83',
      '#58A66B',
      '#F39A36',
      '#E74C55',
      '#E74C55',
      '#F39A36',
      '#58A66B',
      '#344F83',
      '#9670B5',
    ];

    const typeColor = toothTypeColors[index];

    const isMolar =
      index === 0 ||
      index === 1 ||
      index === 8 ||
      index === 9;

    const isCanine = index === 2 || index === 7;

    const toothColor = getToothColor(tooth.status);
    const toothBorder = getToothBorder(tooth.status);

    return (
      <TouchableOpacity
        key={tooth.id}
        activeOpacity={0.75}
        disabled={updatingTooth !== null}
        onPress={() => updateTooth(tooth.id)}
        style={[
          styles.archToothPosition,
          {
            left: `${position.x}%`,
            top: `${position.y}%`,
            transform: [
              { translateX: -23 },
              { translateY: -32 },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.toothDrawing,
            {
              transform: [
                { scale: 0.72 },
                {
                  rotate: `${position.r + (isUpper ? 180 : 0)}deg`,
                },
              ],
            },
          ]}
        >
          {tooth.status === 'waiting' && (
            <View style={styles.toothSocket} />
          )}

          {isMolar ? (
            <>
              <View
                style={[
                  styles.toothRoot,
                  styles.toothRootLeft,
                  {
                    backgroundColor: toothColor,
                    borderColor: toothBorder,
                  },
                ]}
              />
              <View
                style={[
                  styles.toothRoot,
                  styles.toothRootRight,
                  {
                    backgroundColor: toothColor,
                    borderColor: toothBorder,
                  },
                ]}
              />
            </>
          ) : (
            <View
              style={[
                styles.toothRoot,
                styles.toothRootSingle,
                isCanine && styles.toothRootCanine,
                {
                  backgroundColor: toothColor,
                  borderColor: toothBorder,
                },
              ]}
            />
          )}

          <View
            style={[
              styles.toothNeck,
              isMolar && styles.toothNeckMolar,
              {
                backgroundColor: toothColor,
                borderColor: toothBorder,
              },
            ]}
          />

          <View
            style={[
              styles.toothCrown,
              isMolar && styles.toothCrownMolar,
              isCanine && styles.toothCrownCanine,
              {
                backgroundColor: toothColor,
                borderColor: toothBorder,
              },
            ]}
          >
            {isMolar && (
              <>
                <View
                  style={[
                    styles.toothCusp,
                    styles.toothCuspLeft,
                    {
                      backgroundColor: toothColor,
                      borderColor: toothBorder,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.toothCusp,
                    styles.toothCuspRight,
                    {
                      backgroundColor: toothColor,
                      borderColor: toothBorder,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.toothCusp,
                    styles.toothCuspBackLeft,
                    {
                      backgroundColor: toothColor,
                      borderColor: toothBorder,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.toothCusp,
                    styles.toothCuspBackRight,
                    {
                      backgroundColor: toothColor,
                      borderColor: toothBorder,
                    },
                  ]}
                />
              </>
            )}

            {isCanine && (
              <View
                style={[
                  styles.toothCanineTip,
                  {
                    backgroundColor: toothColor,
                    borderColor: toothBorder,
                  },
                ]}
              />
            )}

            <View style={styles.toothCrownShine} />
            <View style={styles.toothCrownReflection} />

            {isMolar ? (
              <View style={styles.toothGrooveMolar}>
                <View style={styles.toothGrooveLine} />
              </View>
            ) : (
              <View style={styles.toothGrooveFront} />
            )}

            <View
              style={[
                styles.toothTypeMarker,
                { backgroundColor: typeColor },
              ]}
            />

            {tooth.status === 'grown' ? (
              <View style={styles.toothStatusMark}>
                <Text style={styles.toothStatusText}>✓</Text>
              </View>
            ) : tooth.status === 'lost' ? (
              <View style={styles.toothStatusMark}>
                <Text style={styles.toothStatusLost}>♡</Text>
              </View>
            ) : null}
          </View>

          <View
            style={[
              styles.toothNumberBadge,
              { borderColor: typeColor },
            ]}
          >
            <Text style={styles.toothNumberText}>{tooth.id}</Text>
          </View>
        </View>

        {updatingTooth === tooth.id && (
          <View style={styles.toothLoadingOverlay}>
            <ActivityIndicator size="small" color="#A64F76" />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderStatistics = () => (
    <View style={[styles.statisticsCard, { backgroundColor: theme.card }]}>
      <View style={styles.statColumn}>
        <Text style={styles.statIcon}>🦷</Text>
        <Text style={[styles.statLabel, { color: theme.dark }]}>
          Toplam Diş
        </Text>
        <Text style={[styles.statValue, { color: theme.dark }]}>20</Text>
      </View>

      <View style={styles.statDivider} />

      <View style={styles.statColumn}>
        <Text style={styles.statIcon}>🦷</Text>
        <Text style={[styles.statLabel, { color: theme.dark }]}>
          Çıkan Diş
        </Text>
        <Text style={[styles.statValue, { color: '#55AD65' }]}>
          {grownCount}
        </Text>
      </View>

      <View style={styles.statDivider} />

      <View style={styles.statColumn}>
        <Text style={styles.statIcon}>🦷</Text>
        <Text style={[styles.statLabel, { color: theme.dark }]}>
          Düşen Diş
        </Text>
        <Text style={[styles.statValue, { color: '#D94F9A' }]}>
          {lostCount}
        </Text>
      </View>
    </View>
  );

  // Ana sayfa.
  const renderHome = () => (
    <>
      <View style={styles.header}>
        <View style={styles.logoArea}>
          <Text style={[styles.logo, { color: theme.dark }]}>
            Minik Gülüşler 🦷 💗
          </Text>
          <Text style={styles.subtitle}>
            Küçük gülüşlerin büyük anıları
          </Text>
        </View>

        <TouchableOpacity
  style={styles.profileAvatar}
  onPress={() => setIsAddChildVisible(true)}
>
          <Text style={styles.profileAvatarText}>
            {isGirl ? '👧' : '👦'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.childSelectorCard}>
        <View style={styles.childSelectorHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.childSelectorTitle}>
              Ailemin Minik Gülüşleri 💗
            </Text>
            <Text style={styles.childSelectorSubtitle}>
              Takip etmek istediğin çocuğu seç
            </Text>
          </View>

          <TouchableOpacity
            style={styles.addChildButton}
            onPress={() => {
              setChildName('');
              setBirthDate('');
              setGender(null);
              setIsAddChildVisible(true);
            }}
          >
            <Text style={styles.addChildButtonText}>
              + Çocuk Ekle
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.childList}
        >
          {children.map(item => {
            const selected = child.id === item.id;

            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.childChip,
                  selected && {
                    backgroundColor: theme.lightPurple,
                    borderColor: theme.purple,
                  },
                ]}
                disabled={switchingChild}
                onPress={() => {
                  if (item.id !== child.id) {
                    selectChild(item);
                  }
                }}
              >
                <Text style={styles.childChipEmoji}>
                  {item.gender === 'girl' ? '👧' : '👦'}
                </Text>

                <Text
                  style={[
                    styles.childChipName,
                    selected && { color: theme.dark },
                  ]}
                >
                  {item.child_name}
                </Text>

                {selected && (
                  <Text style={styles.childSelectedCheck}>✓</Text>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {switchingChild && (
          <ActivityIndicator
            color={theme.purple}
            style={{ marginTop: 10 }}
          />
        )}
      </View>

      <View
        style={[
          styles.heroImageCard,
          {
            backgroundColor: isGirl ? '#FFF5FC' : '#EAF7FB',
            borderColor: isGirl ? '#F4DDF4' : '#CFE8F0',
          },
        ]}
      >
        <VideoView
          player={
            child.gender === 'girl'
              ? girlVideoPlayer
              : boyVideoPlayer
          }
          style={styles.heroImage}
          contentFit="contain"
          nativeControls={false}
        />
      </View>

      {renderStatistics()}

      
<TouchableOpacity
  style={styles.mainButton}
  onPress={() => setCurrentScreen('map')}
  activeOpacity={0.85}
>
  <Text style={styles.mainButtonIcon}>🦷</Text>
  <Text style={styles.mainButtonText}>
    Diş Gelişim Takvimini Gör
  </Text>
  <Text style={styles.mainButtonArrow}>›</Text>
</TouchableOpacity>

<TouchableOpacity
  style={[
    styles.mainButton,
    {
      backgroundColor: '#FFF0F6',
      marginTop: 12,
    },
  ]}
  onPress={() => setCurrentScreen('journal')}
  activeOpacity={0.85}
>
  <Text style={styles.mainButtonIcon}>📖</Text>

  <Text
    style={[
      styles.mainButtonText,
      { color: '#A66F88' },
    ]}
  >
    Minik Günlüğüm 💗
  </Text>

  <Text
    style={[
      styles.mainButtonArrow,
      { color: '#A66F88' },
    ]}
  >
    ›
  </Text>
</TouchableOpacity>


      <View style={styles.homeWelcome}>
        <Text style={[styles.homeWelcomeTitle, { color: theme.dark }]}>
          Merhaba, {child.child_name}! 💗
        </Text>
        <Text style={styles.homeWelcomeSubtitle}>
          Minik gülüşün gelişimini birlikte takip edelim.
        </Text>
      </View>

      <Text style={[styles.homeSectionTitle, { color: theme.dark }]}>
        Minik için neler yapabiliriz?
      </Text>

      <View style={styles.homeQuickGrid}>
        {([
          { key: 'memories', icon: '📸', title: 'Diş Anıları', detail: 'Güzel anıları sakla', color: '#FFF0F6' },
          { key: 'brushing', icon: '🪥', title: 'Fırçalama', detail: 'Günlük takibi yap', color: '#EAF7FF' },
          { key: 'reminders', icon: '⏰', title: 'Hatırlatmalar', detail: 'Saatleri düzenle', color: '#FFF5E8' },
          { key: 'calendar', icon: '📅', title: 'Diş Takvimi', detail: 'Önemli günleri gör', color: '#F1EDFF' },
          { key: 'report', icon: '📊', title: 'Gelişim Raporu', detail: 'İlerlemeyi incele', color: '#EAF8F0' },
          { key: 'growth', icon: '🌱', title: 'Büyüme Günlüğü', detail: 'Gelişimi kaydet', color: '#EFF8E9' },
        ] as const).map(item => (
          <TouchableOpacity
            key={item.key}
            style={[
              styles.homeQuickCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
            onPress={() => setCurrentScreen(item.key)}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.homeQuickIconBox,
                { backgroundColor: item.color },
              ]}
            >
              <Text style={styles.homeQuickIcon}>{item.icon}</Text>
            </View>
            <Text style={[styles.homeQuickTitle, { color: theme.dark }]}>
              {item.title}
            </Text>
            <Text style={styles.homeQuickDetail}>{item.detail}</Text>
            <Text style={[styles.homeQuickArrow, { color: theme.purple }]}>
              ›
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );

  const renderFeatureHeader = (title: string, subtitle: string) => (
    <View style={styles.mapHeader}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => setCurrentScreen('home')}
        activeOpacity={0.8}
      >
        <Text style={styles.backButtonText}>‹</Text>
      </TouchableOpacity>

      <View style={styles.mapHeaderText}>
        <Text style={[styles.mapTitle, { color: theme.dark }]}>
          {title}
        </Text>
        <Text style={styles.mapSubtitle}>{subtitle}</Text>
      </View>

      <View style={styles.headerToothIcon}>
        <Text style={{ fontSize: 25 }}>🦷</Text>
      </View>
    </View>
  );

  const renderGrowth = () => (
    <>
      {renderFeatureHeader(
        'Büyüme Günlüğü',
        `${child.child_name} için büyüme takibi`
      )}

      <GrowthJournal
        childId={child.id}
        childName={child.child_name}
        theme={componentTheme}
      />
    </>
  );

  
const renderMemories = () => (
  <>
    {renderFeatureHeader(
      'Minik Günlüğüm 💗',
      'Büyüyünce birlikte hatırlayacağımız anılar'
    )}

    <View style={styles.memoryContainer}>
      <ChildJournal childId={child.id} />
    </View>

    {renderFeatureHeader(
      'Diş Anıları 🦷',
      'İlk dişler ve unutulmaz küçük gülüşler'
    )}

    <View style={styles.memoryContainer}>
      <ToothMemories childId={child.id} />
    </View>
  </>
);


  const renderBrushing = () => (
    <>
      {renderFeatureHeader('Fırçalama Takibi', 'Günlük diş fırçalama alışkanlığı')}
      <BrushingTracker childId={child.id} theme={componentTheme} />
    </>
  );

  const renderReminders = () => (
    <>
      {renderFeatureHeader('Akıllı Hatırlatmalar', 'Fırçalama saatlerini düzenle')}
      <ReminderSettings childId={child.id} theme={componentTheme} />
    </>
  );

  const renderCalendar = () => (
    <>
      {renderFeatureHeader('Diş Takvimi', 'Önemli günleri ve gelişimi takip et')}
      <ToothCalendar childId={child.id} theme={componentTheme} />
    </>
  );

  const renderReport = () => (
    <>
      {renderFeatureHeader('Gelişim Raporu', `${child.child_name} için diş gelişimi`)}
      <DevelopmentReport
        childId={child.id}
        childName={child.child_name}
        teeth={teeth}
        theme={componentTheme}
      />
    </>
  );


  // Diş haritası.
    // Dişlerin gelişim takvimi.
  const renderMap = () => {
    const toothTypes = [
      { name: 'Ön kesiciler', color: '#E74C55' },
      { name: 'Yan kesiciler', color: '#F39A36' },
      { name: 'Köpek dişleri', color: '#58A66B' },
      { name: 'Birinci azılar', color: '#344F83' },
      { name: 'İkinci azılar', color: '#9670B5' },
    ];

    const upperAges = [
      '8–12 ay',
      '9–13 ay',
      '16–22 ay',
      '13–19 ay',
      '25–33 ay',
    ];

    const lowerAges = [
      '6–10 ay',
      '10–16 ay',
      '17–23 ay',
      '14–18 ay',
      '23–31 ay',
    ];

    const upperFallAges = [
      '6–7 yaş',
      '7–8 yaş',
      '10–12 yaş',
      '9–11 yaş',
      '10–12 yaş',
    ];

    const lowerFallAges = [
      '6–7 yaş',
      '7–8 yaş',
      '9–12 yaş',
      '9–11 yaş',
      '10–12 yaş',
    ];

    const renderAgeGuide = () => {
      const archPositions = [
        { x: 7, y: 22 },
        { x: 15, y: 12 },
        { x: 27, y: 6 },
        { x: 39, y: 4 },
        { x: 47, y: 4 },
        { x: 53, y: 4 },
        { x: 61, y: 4 },
        { x: 73, y: 6 },
        { x: 85, y: 12 },
        { x: 93, y: 22 },
      ];

      const lowerPositions = [
        { x: 7, y: 78 },
        { x: 15, y: 88 },
        { x: 27, y: 94 },
        { x: 39, y: 96 },
        { x: 47, y: 96 },
        { x: 53, y: 96 },
        { x: 61, y: 96 },
        { x: 73, y: 94 },
        { x: 85, y: 88 },
        { x: 93, y: 78 },
      ];

      const toothTypeOrder = [4, 3, 2, 1, 0, 0, 1, 2, 3, 4];

      
const renderArchTeeth = (
  positions: typeof archPositions,
  isUpper: boolean
) =>
  positions.map((position, index) => {
    const typeIndex = toothTypeOrder[index];
    const type = toothTypes[typeIndex];

    // Üst çene: 0-9, alt çene: 10-19
    const toothIndex = isUpper ? index : index + 10;
    const tooth = teeth[toothIndex];

    if (!tooth) return null;

    const statusColor =
      tooth.status === 'grown'
        ? '#C5E8B8'
        : tooth.status === 'lost'
        ? '#FFD1E1'
        : '#FFFFFF';

    return (
      <Pressable
        key={`${isUpper ? 'upper' : 'lower'}-${index}`}
        onPress={() => updateTooth(tooth.id)}
        style={[
          styles.archAgeTooth,
          {
            left: `${position.x}%`,
            top: `${position.y}%`,
            transform: [
              { translateX: -15 },
              { translateY: -18 },
            ],
            backgroundColor: statusColor,
            borderColor: type.color,
            borderWidth: 2,
          },
        ]}
      >
        <Text style={styles.archAgeToothEmoji}>🦷</Text>
        <View
          style={[
            styles.archAgeDot,
            { backgroundColor: type.color },
          ]}
        />
      </Pressable>
    );
  });

      return (
        <View
          style={[
            styles.ageGuide,
            {
              borderColor: isGirl ? '#F1D5E3' : '#D5E8F2',
            },
          ]}
        >
          <View style={styles.ageGuideHeader}>
            <View
              style={[
                styles.ageGuideHeaderIcon,
                {
                  backgroundColor: isGirl ? '#FCE8F1' : '#E5F3FA',
                },
              ]}
            >
              <Text style={styles.ageGuideHeaderEmoji}>📅</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.ageGuideHeading,
                  { color: theme.dark },
                ]}
              >
                Dişlerin Gelişim Takvimi
              </Text>
              <Text style={styles.ageGuideSubheading}>
                20 süt dişinin ağız içindeki yerleşimi
              </Text>
            </View>

            <View
              style={[
                styles.ageGuideBadge,
                {
                  backgroundColor: isGirl ? '#FCEAF2' : '#E8F4FA',
                },
              ]}
            >
              <Text style={styles.ageGuideBadgeText}>20 diş</Text>
            </View>
          </View>

          <View
            style={[
              styles.archAgeDiagram,
              {
                height: 285,
                backgroundColor: isGirl ? '#FFF0F4' : '#EDF7FB',
              },
            ]}
          >
            <View
              style={[
                styles.archAgeGum,
                {
                  borderColor: isGirl ? '#E7A0B0' : '#9BC9D9',
                  backgroundColor: isGirl ? '#F9D8E1' : '#D8EEF5',
                },
              ]}
            />

            <View
              style={[
                styles.archAgeInner,
                {
                  backgroundColor: isGirl ? '#A94E69' : '#477B91',
                },
              ]}
            />

            <View
              style={{
                position: 'absolute',
                top: '43%',
                width: '42%',
                height: '14%',
                borderRadius: 50,
                backgroundColor: isGirl ? '#E98C9F' : '#8BC2D5',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontFamily: 'Baloo2_700Bold',
                  fontSize: 10,
                  color: '#FFFFFF',
                }}
              >
                AĞIZ BOŞLUĞU
              </Text>
            </View>

            <Text
              style={{
                position: 'absolute',
                top: '1%',
                color: isGirl ? '#914C65' : '#416D91',
                fontFamily: 'Baloo2_800ExtraBold',
                fontSize: 10,
              }}
            >
              ÜST ÇENE
            </Text>

            <Text
              style={{
                position: 'absolute',
                bottom: '1%',
                color: isGirl ? '#914C65' : '#416D91',
                fontFamily: 'Baloo2_800ExtraBold',
                fontSize: 10,
              }}
            >
              ALT ÇENE
            </Text>

            {renderArchTeeth(archPositions, true)}
            {renderArchTeeth(lowerPositions, false)}
          </View>

          <View style={styles.archAgeLegend}>
            {toothTypes.map(type => (
              <View
                key={type.name}
                style={styles.archAgeLegendItem}
              >
                <View
                  style={[
                    styles.archAgeLegendDot,
                    { backgroundColor: type.color },
                  ]}
                />
                <Text style={styles.archAgeLegendText}>
                  {type.name}
                </Text>
              </View>
            ))}
          </View>

          <Text
            style={{
              fontFamily: 'Baloo2_800ExtraBold',
              fontSize: 15,
              color: theme.dark,
              marginBottom: 9,
            }}
          >
            Dişlerin çıkma ve düşme yaşları
          </Text>

          <View style={styles.archAgeTableHeader}>
            <Text style={[styles.archAgeColumn, { flex: 1.25 }]}>
              DİŞ GRUBU
            </Text>
            <Text style={styles.archAgeColumn}>
              ÇIKMA YAŞI
            </Text>
            <Text style={styles.archAgeColumn}>
              DÜŞME YAŞI
            </Text>
          </View>

          {toothTypes.map((type, index) => (
            <View
              key={`combined-age-${type.name}`}
              style={[
                styles.archAgeRow,
                { minHeight: 76, paddingVertical: 9 },
              ]}
            >
              <View
                style={[
                  styles.archAgeNameArea,
                  { flex: 1.25 },
                ]}
              >
                <View
                  style={[
                    styles.archAgeColorBar,
                    {
                      backgroundColor: type.color,
                      height: 34,
                    },
                  ]}
                />
                <Text style={styles.archAgeName}>
                  {type.name}
                </Text>
              </View>

              <View style={styles.archAgeValueArea}>
                <Text style={styles.combinedAgeLabel}>
                  Üst çene
                </Text>
                <Text style={styles.combinedAgeValue}>
                  {upperAges[index]}
                </Text>
                <Text style={styles.combinedAgeLabel}>
                  Alt çene
                </Text>
                <Text style={styles.combinedAgeValue}>
                  {lowerAges[index]}
                </Text>
              </View>

              <View style={styles.archAgeValueArea}>
                <Text style={styles.combinedAgeLabel}>
                  Üst çene
                </Text>
                <Text style={styles.combinedAgeValue}>
                  {upperFallAges[index]}
                </Text>
                <Text style={styles.combinedAgeLabel}>
                  Alt çene
                </Text>
                <Text style={styles.combinedAgeValue}>
                  {lowerFallAges[index]}
                </Text>
              </View>
            </View>
          ))}

          <View
            style={[
              styles.ageGuideFooter,
              {
                backgroundColor: isGirl ? '#FFF4F8' : '#F0F8FC',
              },
            ]}
          >
            <Text style={styles.ageGuideFooterText}>
              ✨ Her minik gülüşün gelişim takvimi kendine özeldir.
            </Text>
          </View>
        </View>
      );
    };



  return (
    <>
      {renderFeatureHeader(
        'Diş Haritam',
        `${child?.child_name ?? 'Minik'} için 20 süt dişinin gelişimi`
      )}

      <View style={styles.mapProgressCard}>
        <View style={styles.mapProgressTop}>
          <View>
            <Text style={[styles.mapProgressTitle, { color: theme.dark }]}>
              Diş gelişimi
            </Text>
            <Text style={styles.mapProgressSubtitle}>
              Çıkan dişlerin ilerlemesi
            </Text>
          </View>

          <View style={styles.mapProgressBadge}>
            <Text style={styles.mapProgressPercent}>
              %{progressPercent}
            </Text>
          </View>
        </View>

        <View style={styles.mapProgressTrack}>
          <View
            style={[
              styles.mapProgressFill,
              {
                width: `${progressPercent}%`,
                backgroundColor: theme.purple,
              },
            ]}
          />
        </View>

        <Text style={styles.mapProgressBottom}>
          {grownCount} / 20 diş çıktı
        </Text>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#FFFEFA' }]} />
          <Text style={styles.legendText}>Bekleniyor</Text>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#C5E8B8' }]} />
          <Text style={styles.legendText}>Çıktı</Text>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#FFD1E1' }]} />
          <Text style={styles.legendText}>Düştü</Text>
        </View>
      </View>

      <View style={styles.dentalCard}>
        <View style={styles.dentalCardHeading}>
          <Text style={[styles.dentalCardTitle, { color: theme.dark }]}>
            Minik'in diş haritası 🦷
          </Text>
          <Text style={styles.dentalCardSubtitle}>
            Durumunu değiştirmek için dişlere dokun.
          </Text>
        </View>

        <View
          style={[
            styles.mouthStage,
            { backgroundColor: isGirl ? '#FFF0F4' : '#EDF7FB' },
          ]}
        >
          <View
            style={[
              styles.mouthOuter,
              {
                backgroundColor: isGirl ? '#F5C5D3' : '#C9E6EF',
                borderColor: isGirl ? '#E7A0B0' : '#9BC9D9',
              },
            ]}
          >
            <View
              style={[
                styles.mouthGum,
                {
                  backgroundColor: isGirl ? '#F2AFC1' : '#A9D7E4',
                  borderColor: isGirl ? '#E58FA8' : '#83BDCF',
                },
              ]}
            />

            <View
              style={[
                styles.mouthOpening,
                { backgroundColor: isGirl ? '#9E4966' : '#477B91' },
              ]}
            />

            <View
              style={[
                styles.upperPalate,
                { backgroundColor: isGirl ? '#C8758D' : '#6D9FB1' },
              ]}
            />

            <View
              style={[
                styles.palateHighlight,
                { backgroundColor: 'rgba(255,255,255,0.10)' },
              ]}
            />

            <View
              style={[
                styles.tongue,
                {
                  backgroundColor: isGirl ? '#E98C9F' : '#8BC2D5',
                  borderColor: isGirl ? '#D97891' : '#70B0C6',
                },
              ]}
            >
              <View
                style={[
                  styles.tongueLine,
                  { backgroundColor: 'rgba(150,50,80,0.18)' },
                ]}
              />
              <View
                style={[
                  styles.tongueHighlight,
                  { backgroundColor: 'rgba(255,255,255,0.25)' },
                ]}
              />
            </View>

            <View style={styles.upperArchLabel}>
              <Text style={styles.archLabelText}>ÜST ÇENE</Text>
            </View>

            <View style={styles.lowerArchLabel}>
              <Text style={styles.archLabelText}>ALT ÇENE</Text>
            </View>

            {teeth.slice(0, 10).map((tooth, index) =>
              renderTooth(tooth, index, upperToothPositions, true)
            )}

            {teeth.slice(10, 20).map((tooth, index) =>
              renderTooth(tooth, index, lowerToothPositions, false)
            )}
          </View>
        </View>

        <View style={styles.mouthCaption}>
          <Text style={styles.mouthCaptionText}>
            Her dişe dokunarak durumunu güncelleyebilirsin 💗
          </Text>
        </View>

        <View style={styles.archHint}>
          <Text style={styles.archHintIcon}>👆</Text>
          <Text style={styles.archHintText}>
            Bir dişe dokunduğunda durumu sırasıyla bekleniyor, çıktı ve
            düştü olarak değişir. Değişiklikler hesabına kaydedilir.
          </Text>
        </View>
      </View>

      <Text style={[styles.summaryHeading, { color: theme.dark }]}>
        Diş gelişim özeti
      </Text>

      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, styles.grownSummary]}>
          <Text style={styles.summaryIcon}>🦷</Text>
          <Text style={[styles.summaryNumber, { color: '#55AD65' }]}>
            {grownCount}
          </Text>
          <Text style={styles.summaryLabel}>Çıkan</Text>
        </View>

        <View style={[styles.summaryCard, styles.lostSummary]}>
          <Text style={styles.summaryIcon}>💗</Text>
          <Text style={[styles.summaryNumber, { color: '#D94F9A' }]}>
            {lostCount}
          </Text>
          <Text style={styles.summaryLabel}>Düşen</Text>
        </View>

        <View style={[styles.summaryCard, styles.waitingSummary]}>
          <Text style={styles.summaryIcon}>⏳</Text>
          <Text style={[styles.summaryNumber, { color: '#9279AA' }]}>
            {waitingCount}
          </Text>
          <Text style={styles.summaryLabel}>Beklenen</Text>
        </View>
      </View>


      {/* SÜT DİŞLERİ HAKKINDA BİLGİLENDİRME */}
      <View
        style={{
          backgroundColor: theme.card,
          borderRadius: 24,
          padding: 17,
          marginTop: 8,
          marginBottom: 20,
          borderWidth: 1,
          borderColor: theme.border,
        }}
      >
        <Text
          style={{
            fontFamily: 'Baloo2_800ExtraBold',
            fontSize: 21,
            color: theme.dark,
            marginBottom: 5,
          }}
        >
          🦷 Süt Dişlerini Tanıyalım
        </Text>

        <Text
          style={{
            fontSize: 12,
            color: '#9A8791',
            lineHeight: 19,
            marginBottom: 16,
          }}
        >
          Minik gülüşlerin gelişim yolculuğu hakkında bilmen
          gerekenler!
        </Text>

        {/* 20 SÜT DİŞİ */}
        <View
          style={{
            backgroundColor: theme.lightPurple,
            borderRadius: 17,
            padding: 15,
            marginBottom: 14,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 38, marginRight: 13 }}>😁</Text>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '900',
                color: theme.dark,
              }}
            >
              20 süt dişi
            </Text>
            <Text
              style={{
                fontSize: 11,
                color: '#8F7D8B',
                lineHeight: 17,
                marginTop: 3,
              }}
            >
              Çocukların süt dişleri toplam 20 tanedir.
              10 tanesi üst çenede, 10 tanesi alt çenededir.
            </Text>
          </View>
        </View>

        {/* DİŞ ÇIKARMA ZAMANLARI */}
        <Text
          style={{
            fontSize: 16,
            fontWeight: '900',
            color: theme.dark,
            marginBottom: 10,
          }}
        >
          🌱 Dişler ne zaman çıkar?
        </Text>

        {[
          { name: 'Ön kesici dişler', age: '6–12 ay', icon: '🦷' },
          { name: 'Yan kesici dişler', age: '9–16 ay', icon: '✨' },
          { name: 'Birinci azı dişleri', age: '13–19 ay', icon: '🌸' },
          { name: 'Köpek dişleri', age: '16–23 ay', icon: '💗' },
          { name: 'İkinci azı dişleri', age: '23–33 ay', icon: '⭐' },
        ].map((item, index) => (
          <View
            key={item.name}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 11,
              paddingHorizontal: 12,
              marginBottom: 7,
              borderRadius: 13,
              backgroundColor: index % 2 === 0
                ? '#FFF5F8'
                : '#F5F8FC',
            }}
          >
            <Text style={{ fontSize: 20, marginRight: 10 }}>
              {item.icon}
            </Text>
            <Text
              style={{
                flex: 1,
                fontSize: 12,
                fontWeight: '700',
                color: '#756477',
              }}
            >
              {item.name}
            </Text>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '900',
                color: theme.purple,
              }}
            >
              {item.age}
            </Text>
          </View>
        ))}

        {/* SÜT DİŞLERİNİN DÜŞMESİ */}
        <View
          style={{
            backgroundColor: '#FFF4E8',
            borderRadius: 17,
            padding: 15,
            marginTop: 10,
            marginBottom: 15,
          }}
        >
          <Text
            style={{
              fontSize: 16,
              fontWeight: '900',
              color: '#986C45',
              marginBottom: 6,
            }}
          >
            🍂 Süt dişleri ne zaman düşer?
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: '#967C69',
              lineHeight: 19,
            }}
          >
            Süt dişleri genellikle 6 yaş civarında düşmeye
            başlar. Bu değişim çoğunlukla 12 yaşına kadar
            devam eder. Her çocuğun gelişim zamanı farklı
            olabilir.
          </Text>
        </View>

        {/* SÜT DİŞLERİ NEDEN ÖNEMLİ? */}
        <Text
          style={{
            fontSize: 16,
            fontWeight: '900',
            color: theme.dark,
            marginBottom: 10,
          }}
        >
          💗 Süt dişleri neden önemli?
        </Text>

        {[
          'Yiyeceklerin çiğnenmesine yardımcı olur.',
          'Konuşma ve seslerin doğru çıkarılmasını destekler.',
          'Kalıcı dişler için yer tutmaya yardımcı olur.',
          'Çene ve ağız gelişiminde rol oynar.',
        ].map((item, index) => (
          <View
            key={index}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              marginBottom: 9,
            }}
          >
            <Text
              style={{
                color: '#65A875',
                fontSize: 15,
                marginRight: 8,
                fontWeight: '900',
              }}
            >
              ✓
            </Text>
            <Text
              style={{
                flex: 1,
                fontSize: 12,
                color: '#827487',
                lineHeight: 18,
              }}
            >
              {item}
            </Text>
          </View>
        ))}

        {/* DİŞ HEKİMİ BİLGİSİ */}
        <View
          style={{
            backgroundColor: theme.lightPurple,
            borderRadius: 16,
            padding: 14,
            marginTop: 8,
          }}
        >
          <Text
            style={{
              fontSize: 14,
              fontWeight: '900',
              color: theme.dark,
              marginBottom: 5,
            }}
          >
            🩺 İlk diş hekimi ziyareti
          </Text>
          <Text
            style={{
              fontSize: 11,
              color: '#897B8D',
              lineHeight: 18,
            }}
          >
            İlk diş çıktıktan sonra veya en geç 1 yaşına
            kadar ilk diş hekimi kontrolü önerilir.
          </Text>
        </View>

        <Text
          style={{
            fontSize: 10,
            color: '#A69AA5',
            lineHeight: 16,
            textAlign: 'center',
            marginTop: 14,
          }}
        >
          Bilgilendirme amaçlıdır. Dişlerin çıkma ve düşme
          zamanları çocuklar arasında değişebilir.
        </Text>
      </View>


        
    </>
  );
  };
    

  const bottomTabs: { key: Screen; label: string; icon: string }[] = [
    { key: 'home', label: 'Ana Sayfa', icon: '🏠' },
   { key: 'map', label: 'Diş Haritası', icon: '🦷' },
    { key: 'memories', label: 'Diş Anıları', icon: '💗' },
    { key: 'brushing', label: 'Fırçalama', icon: '🪥' },
    { key: 'reminders', label: 'Hatırlatma', icon: '⏰' },
    { key: 'calendar', label: 'Takvim', icon: '📅' },
    { key: 'report', label: 'Rapor', icon: '📊' },
    { key: 'growth', label: 'Büyüme', icon: '📏' },
  ];

  
const renderCurrentScreen = () => {
  switch (currentScreen) {
    case 'home':
      return renderHome();
    case 'map':
      return renderMap();
    case 'memories':
      return renderMemories();
    case 'journal':
      return (
        <View style={styles.memoryContainer}>
          <ChildJournal childId={child.id} />
        </View>
      );
    case 'brushing':
      return renderBrushing();
    case 'reminders':
      return renderReminders();
    case 'calendar':
      return renderCalendar();
    case 'report':
      return renderReport();
    
    case 'growth':
      return renderGrowth();
    default:
      return renderHome();
  }
};


  

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <StatusBar barStyle="dark-content" />

            <ScrollView
        
        style={styles.screenScroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
      >
        {renderCurrentScreen()}
        <View {...swipeResponder.panHandlers}>

        </View>
      </ScrollView>

      <View
        style={[
          styles.bottomNav,
          {
            backgroundColor: theme.card,
            borderTopColor: theme.border,
          },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.bottomNavContent}
        >
          {bottomTabs.map(tab => {
            const isActive = currentScreen === tab.key;

            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.bottomNavItem,
                  isActive && {
                    backgroundColor: theme.lightPurple,
                  },
                ]}
                activeOpacity={0.75}
                onPress={() => setCurrentScreen(tab.key)}
              >
                <Text style={styles.bottomNavIcon}>{tab.icon}</Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.bottomNavLabel,
                    { color: isActive ? theme.purple : '#A49AA7' },
                    isActive && styles.bottomNavLabelActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <Modal
        visible={isAddChildVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsAddChildVisible(false)}
      >
        <View style={styles.childModalOverlay}>
          <View style={styles.childModalCard}>
            <View style={styles.childModalHeader}>
              <Text style={styles.childModalTitle}>
                Yeni Minik Ekle 💗
              </Text>

              <TouchableOpacity
                onPress={() => setIsAddChildVisible(false)}
              >
                <Text style={styles.childModalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.childModalDescription}>
              Yeni çocuğun için ayrı bir diş gelişim profili oluşturalım.
            </Text>

            <Text style={styles.label}>Çocuğun adı</Text>
            <TextInput
              style={styles.input}
              placeholder="Örn. Deniz"
              placeholderTextColor="#B7A9BB"
              value={childName}
              onChangeText={setChildName}
            />

            <Text style={styles.label}>Doğum tarihi</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-AA-GG (Örn. 2024-05-18)"
              placeholderTextColor="#B7A9BB"
              value={birthDate}
              onChangeText={setBirthDate}
              keyboardType="numbers-and-punctuation"
            />

            <Text style={styles.label}>Çocuğun cinsiyeti</Text>

            <View style={styles.genderOptions}>
              <TouchableOpacity
                style={[
                  styles.genderOption,
                  gender === 'girl' && styles.girlSelected,
                ]}
                onPress={() => setGender('girl')}
              >
                <Text style={styles.genderEmoji}>👧</Text>
                <Text style={styles.genderText}>Kız</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.genderOption,
                  gender === 'boy' && styles.boySelected,
                ]}
                onPress={() => setGender('boy')}
              >
                <Text style={styles.genderEmoji}>👦</Text>
                <Text style={styles.genderText}>Erkek</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={createChild}
              disabled={savingChild}
            >
              {savingChild ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Çocuğu Ekle 💗
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.childModalCancel}
              onPress={() => setIsAddChildVisible(false)}
            >
              <Text style={styles.childModalCancelText}>Vazgeç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFF9FC',
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 42,
    paddingBottom: 35,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 14,
    color: '#75628F',
    fontSize: 13,
    fontWeight: '600',
  },

  profileContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  profileLogo: {
    fontSize: 65,
    textAlign: 'center',
    marginBottom: 15,
  },
  profileTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#75409A',
    textAlign: 'center',
  },
  profileDescription: {
    fontSize: 13,
    color: '#A69AAA',
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 25,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: '#F3EAEF',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#75628F',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#FFF9FC',
    borderWidth: 1,
    borderColor: '#F0E4EF',
    paddingHorizontal: 15,
    color: '#665873',
    fontSize: 14,
  },
  genderOptions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 5,
  },
  genderOption: {
    flex: 1,
    minHeight: 90,
    borderRadius: 17,
    backgroundColor: '#FFF8FC',
    borderWidth: 2,
    borderColor: '#F0E4EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  girlSelected: {
    borderColor: '#E6A9C2',
    backgroundColor: '#FCEAF1',
  },
  boySelected: {
    borderColor: '#8DC6D9',
    backgroundColor: '#EAF7FB',
  },
  genderEmoji: {
    fontSize: 32,
  },
  genderText: {
    color: '#75628F',
    fontWeight: '800',
    marginTop: 5,
  },
  primaryButton: {
    height: 54,
    backgroundColor: '#A568C1',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 26,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  logoutButton: {
    alignItems: 'center',
    padding: 18,
  },
  logoutText: {
    color: '#987DAE',
    fontSize: 13,
    fontWeight: '700',
  },
  genderPage: {
    flex: 1,
    justifyContent: 'center',
    padding: 25,
  },
  genderPageEmoji: {
    fontSize: 75,
    textAlign: 'center',
    marginBottom: 20,
  },
  genderLargeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 22,
    marginBottom: 15,
    borderWidth: 1,
  },
  girlLarge: {
    backgroundColor: '#FCEAF1',
    borderColor: '#F0D3E0',
  },
  boyLarge: {
    backgroundColor: '#EAF7FB',
    borderColor: '#CFE8F0',
  },
  genderLargeEmoji: {
    fontSize: 45,
    marginRight: 15,
  },
  genderLargeTextArea: {
    flex: 1,
  },
  genderLargeTitle: {
    fontSize: 17,
    color: '#665873',
    fontWeight: '800',
  },
  genderLargeDescription: {
    fontSize: 11,
    color: '#8E8297',
    marginTop: 5,
  },
  genderArrow: {
    fontSize: 30,
    color: '#9B8DA4',
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  logoArea: {
    flex: 1,
  },
  logo: {
    fontFamily: 'Baloo2_800ExtraBold',
    fontSize: 29,
    letterSpacing: 0.2,
  },
  subtitle: {
    fontFamily: 'Baloo2_700Bold',
    fontSize: 13,
    color: '#9C7DAE',
    marginTop: 1,
  },
  profileAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: '#F0D7F5',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  profileAvatarText: {
    fontSize: 30,
  },

  childSelectorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 21,
    padding: 14,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#F1DCE6',
    elevation: 2,
  },
  childSelectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 13,
  },
  childSelectorTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#75465C',
  },
  childSelectorSubtitle: {
    fontSize: 10,
    color: '#A58D99',
    marginTop: 3,
  },
  addChildButton: {
    backgroundColor: '#A568C1',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 13,
  },
  addChildButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  childList: {
    gap: 9,
    paddingVertical: 2,
  },
  childChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 15,
    backgroundColor: '#FFF9FC',
    borderWidth: 1,
    borderColor: '#F0E4EF',
  },
  childChipEmoji: {
    fontSize: 21,
    marginRight: 7,
  },
  childChipName: {
    fontSize: 12,
    fontWeight: '800',
    color: '#8B7B91',
  },
  childSelectedCheck: {
    color: '#A568C1',
    fontWeight: '900',
    marginLeft: 7,
  },
  childModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(45, 30, 50, 0.48)',
    justifyContent: 'center',
    padding: 20,
  },
  childModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 22,
    maxHeight: '90%',
  },
  childModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  childModalTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: '#75465C',
  },
  childModalClose: {
    fontSize: 22,
    color: '#9A8791',
    padding: 5,
  },
  childModalDescription: {
    fontSize: 12,
    color: '#9A8791',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 10,
  },
  childModalCancel: {
    alignItems: 'center',
    padding: 12,
    marginTop: 5,
  },
  childModalCancelText: {
    color: '#987DAE',
    fontSize: 13,
    fontWeight: '800',
  },

  heroImageCard: {
    height: 220,
    backgroundColor: '#FFF5FC',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#F4DDF4',
    marginBottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  statisticsCard: {
    minHeight: 95,
    borderRadius: 23,
    paddingVertical: 13,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#F1DDF2',
    elevation: 3,
    shadowColor: '#B78CC8',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    marginBottom: 16,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statIcon: {
    fontSize: 25,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  statValue: {
    fontSize: 25,
    fontWeight: '900',
    marginTop: 1,
  },
  statDivider: {
    width: 1,
    height: 58,
    backgroundColor: '#E9D4ED',
  },
  mainButton: {
    minHeight: 76,
    borderRadius: 40,
    backgroundColor: '#A96BC1',
    borderWidth: 2,
    borderColor: '#C68DDB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginBottom: 23,
    elevation: 5,
    shadowColor: '#8B55A8',
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  mainButtonIcon: {
    color: '#FFFFFF',
    fontSize: 34,
    marginRight: 12,
  },
  mainButtonText: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  mainButtonArrow: {
    color: '#FFFFFF',
    fontSize: 35,
    fontWeight: '300',
  },
  homeWelcome: {
    marginTop: 2,
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  homeWelcomeTitle: {
    fontFamily: 'Baloo2_800ExtraBold',
    fontSize: 22,
  },
  homeWelcomeSubtitle: {
    color: '#9A8C9D',
    fontSize: 12,
    marginTop: 2,
  },
  homeSectionTitle: {
    fontFamily: 'Baloo2_800ExtraBold',
    fontSize: 19,
    marginBottom: 12,
    marginLeft: 3,
  },
  homeQuickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  homeQuickCard: {
    width: '48.3%',
    minHeight: 142,
    borderRadius: 19,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#8E7898',
    shadowOpacity: 0.07,
    shadowRadius: 5,
  },
  homeQuickIconBox: {
    width: 43,
    height: 43,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  homeQuickIcon: {
    fontSize: 25,
  },
  homeQuickTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  homeQuickDetail: {
    fontSize: 10,
    color: '#9A8D9F',
    marginTop: 4,
  },
  homeQuickArrow: {
    position: 'absolute',
    right: 12,
    top: 10,
    fontSize: 23,
    fontWeight: '700',
  },

  memoryContainer: {
    backgroundColor: '#FFF9FD',
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F2DDF2',
    overflow: 'hidden',
  },
  screenScroll: {
    flex: 1,
  },
  bottomNav: {
    minHeight: 70,
    borderTopWidth: 1,
    paddingTop: 7,
    paddingBottom: 5,
    elevation: 12,
    shadowColor: '#5B4050',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -3 },
  },
  bottomNavContent: {
    alignItems: 'center',
    paddingHorizontal: 7,
    gap: 4,
  },
  bottomNavItem: {
    width: 78,
    minHeight: 55,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  bottomNavIcon: {
    fontSize: 21,
    marginBottom: 2,
  },
  bottomNavLabel: {
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
  },
  bottomNavLabelActive: {
    fontWeight: '900',
  },

  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
    marginBottom: 19,
    gap: 12,
  },
  backButton: {
    width: 45,
    height: 45,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F0DCE5',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  backButtonText: {
    fontSize: 35,
    lineHeight: 40,
    color: '#89536B',
    marginTop: -4,
  },
  mapHeaderText: {
    flex: 1,
  },
  mapTitle: {
    fontSize: 25,
    fontWeight: '900',
  },
  mapSubtitle: {
    fontSize: 11,
    color: '#A58D99',
    marginTop: 4,
  },
  headerToothIcon: {
    width: 49,
    height: 49,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F0DCE5',
    alignItems: 'center',
    justifyContent: 'center',
  },

  mapProgressCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 23,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F2DDE6',
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#B77E98',
    shadowOpacity: 0.08,
    shadowRadius: 7,
  },
  mapProgressTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapProgressTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  mapProgressSubtitle: {
    fontSize: 11,
    color: '#A58D99',
    marginTop: 5,
  },
  mapProgressBadge: {
    minWidth: 65,
    height: 45,
    borderRadius: 15,
    backgroundColor: '#FCEAF2',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  mapProgressPercent: {
    fontSize: 21,
    fontWeight: '900',
    color: '#C45F89',
  },
  mapProgressTrack: {
    height: 10,
    backgroundColor: '#F6EAF0',
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: 17,
  },
  mapProgressFill: {
    height: '100%',
    borderRadius: 10,
  },
  mapProgressBottom: {
    color: '#A58D99',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 9,
  },

  legend: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#F2DDE6',
    paddingVertical: 14,
    marginBottom: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 15,
    height: 15,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E3C9D4',
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#806C76',
  },

  dentalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#F1DCE6',
    padding: 12,
    marginBottom: 20,
    elevation: 3,
    shadowColor: '#B77E98',
    shadowOpacity: 0.09,
    shadowRadius: 8,
  },
  dentalCardHeading: {
    paddingHorizontal: 6,
    paddingTop: 5,
    paddingBottom: 12,
  },
  dentalCardTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  dentalCardSubtitle: {
    fontSize: 11,
    color: '#A58D99',
    marginTop: 5,
  },

  // Ağız çiziminin yeni tasarımı.
  mouthStage: {
    width: '100%',
    height: 440,
    borderRadius: 28,
    padding: 9,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mouthOuter: {
    width: '100%',
    height: '100%',
    borderRadius: 220,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#7D4055',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
  },
  mouthGum: {
    position: 'absolute',
    width: '94%',
    height: '96%',
    left: '3%',
    top: '2%',
    borderRadius: 220,
    borderWidth: 3,
  },
  mouthOpening: {
    position: 'absolute',
    width: '76%',
    height: '70%',
    left: '12%',
    top: '15%',
    borderRadius: 180,
    opacity: 0.95,
  },
  upperPalate: {
    position: 'absolute',
    width: '42%',
    height: '30%',
    left: '29%',
    top: '18%',
    borderTopLeftRadius: 100,
    borderTopRightRadius: 100,
    borderBottomLeftRadius: 45,
    borderBottomRightRadius: 45,
    borderWidth: 2,
    opacity: 0.9,
  },
  palateHighlight: {
    position: 'absolute',
    width: '55%',
    height: '65%',
    left: '22.5%',
    top: '12%',
    borderRadius: 80,
  },
  tongue: {
    position: 'absolute',
    width: '47%',
    height: '29%',
    left: '26.5%',
    top: '54%',
    borderRadius: 100,
    borderWidth: 2,
    elevation: 3,
    alignItems: 'center',
    overflow: 'hidden',
  },
  tongueLine: {
    position: 'absolute',
    width: 2,
    height: '65%',
    top: '18%',
    borderRadius: 2,
  },
  tongueHighlight: {
    position: 'absolute',
    width: '55%',
    height: '18%',
    top: '12%',
    left: '22%',
    borderRadius: 20,
  },
  upperArchLabel: {
    position: 'absolute',
    top: '4%',
    alignSelf: 'center',
    zIndex: 2,
    backgroundColor: 'rgba(255,255,255,0.75)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  lowerArchLabel: {
    position: 'absolute',
    bottom: '4%',
    alignSelf: 'center',
    zIndex: 2,
    backgroundColor: 'rgba(255,255,255,0.75)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  archLabelText: {
    fontSize: 8,
    fontWeight: '900',
    color: '#805B68',
    letterSpacing: 1,
  },
  mouthCaption: {
    alignItems: 'center',
    paddingTop: 9,
  },
  mouthCaptionText: {
    color: '#9A8791',
    fontFamily: 'Baloo2_700Bold',
    fontSize: 11,
  },

  archToothPosition: {
    position: 'absolute',
    width: 46,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  toothDrawing: {
    width: 46,
    height: 64,
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
  },
  toothSocket: {
    position: 'absolute',
    top: 5,
    left: 5,
    width: 36,
    height: 38,
    borderRadius: 17,
    backgroundColor: 'rgba(115, 35, 65, 0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,235,240,0.45)',
    zIndex: 0,
  },
  toothRoot: {
    position: 'absolute',
    top: 25,
    width: 12,
    height: 29,
    borderWidth: 1.4,
    borderTopWidth: 0,
    borderBottomLeftRadius: 9,
    borderBottomRightRadius: 9,
    zIndex: 1,
  },
  toothRootLeft: {
    left: 9,
    height: 29,
    transform: [{ rotate: '10deg' }, { scaleX: 0.82 }],
  },
  toothRootRight: {
    right: 9,
    height: 29,
    transform: [{ rotate: '-10deg' }, { scaleX: 0.82 }],
  },
  toothRootSingle: {
    left: 17,
    width: 12,
    height: 31,
    transform: [{ scaleX: 0.85 }],
  },
  toothRootCanine: {
    height: 34,
    width: 10,
    left: 18,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  toothNeck: {
    position: 'absolute',
    top: 24,
    left: 14,
    width: 18,
    height: 12,
    borderWidth: 1.3,
    borderTopWidth: 0,
    borderBottomWidth: 0,
    borderRadius: 5,
    zIndex: 2,
  },
  toothNeckMolar: {
    left: 10,
    width: 26,
  },
  toothCrown: {
    position: 'absolute',
    top: 5,
    left: 8,
    width: 30,
    height: 35,
    borderWidth: 1.5,
    borderRadius: 13,
    borderTopLeftRadius: 17,
    borderTopRightRadius: 17,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    elevation: 5,
    shadowColor: '#79535C',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
  },
  toothCrownMolar: {
    left: 4,
    width: 38,
    height: 34,
    borderRadius: 14,
    borderTopLeftRadius: 17,
    borderTopRightRadius: 17,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  toothCrownCanine: {
    left: 10,
    width: 26,
    height: 36,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 9,
    borderBottomRightRadius: 9,
  },
  toothCusp: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderWidth: 1,
    borderRadius: 7,
    zIndex: -1,
  },
  toothCuspLeft: {
    top: -3,
    left: 3,
  },
  toothCuspRight: {
    top: -3,
    right: 3,
  },
  toothCuspBackLeft: {
    top: 2,
    left: 10,
    width: 11,
    height: 11,
  },
  toothCuspBackRight: {
    top: 2,
    right: 10,
    width: 11,
    height: 11,
  },
  toothCanineTip: {
    position: 'absolute',
    top: -4,
    left: 7,
    width: 11,
    height: 11,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    transform: [{ rotate: '45deg' }],
    zIndex: -1,
  },
  toothCrownShine: {
    position: 'absolute',
    top: 5,
    left: 5,
    width: 8,
    height: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    transform: [{ rotate: '18deg' }],
  },
  toothCrownReflection: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 4,
    height: 9,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  toothGrooveMolar: {
    position: 'absolute',
    top: 10,
    left: '50%',
    width: 9,
    height: 9,
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(150,125,125,0.28)',
    transform: [{ rotate: '-45deg' }],
  },
  toothGrooveLine: {
    position: 'absolute',
    top: 3,
    left: 3,
    width: 5,
    height: 1,
    backgroundColor: 'rgba(150,125,125,0.25)',
  },
  toothGrooveFront: {
    position: 'absolute',
    top: 9,
    width: 1,
    height: 14,
    borderRadius: 2,
    backgroundColor: 'rgba(160,139,132,0.17)',
  },
  toothTypeMarker: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    zIndex: 4,
  },
  toothStatusMark: {
    position: 'absolute',
    bottom: 3,
    right: 3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toothStatusText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '900',
    color: '#628D61',
  },
  toothStatusLost: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '900',
    color: '#D66B9C',
  },
  toothNumberBadge: {
    position: 'absolute',
    bottom: 0,
    minWidth: 21,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D9B8C7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    zIndex: 4,
    elevation: 5,
  },
  toothNumberText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#765568',
  },
  toothLoadingOverlay: {
    position: 'absolute',
    width: 44,
    height: 58,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
  },
  archHint: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 13,
    paddingBottom: 4,
  },
  archHintIcon: {
    fontSize: 22,
    marginRight: 9,
  },
  archHintText: {
    flex: 1,
    color: '#967E8A',
    fontSize: 10,
    lineHeight: 16,
  },

  summaryHeading: {
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 12,
    marginLeft: 3,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 17,
  },
  summaryCard: {
    flex: 1,
    minHeight: 108,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  grownSummary: {
    backgroundColor: '#F0F9EC',
    borderColor: '#DDEFD5',
  },
  lostSummary: {
    backgroundColor: '#FFF1F7',
    borderColor: '#F5DCE9',
  },
  waitingSummary: {
    backgroundColor: '#F5F1FA',
    borderColor: '#E8DFF0',
  },
  summaryIcon: {
    fontSize: 22,
  },
  summaryNumber: {
    fontSize: 24,
    fontWeight: '900',
    marginTop: 3,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#887A91',
    marginTop: 2,
  },
  mapInstruction: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    padding: 16,
    backgroundColor: '#FCEAF2',
    marginTop: 4,
  },
  instructionIcon: {
    fontSize: 26,
    marginRight: 12,
  },
  instructionTitle: {
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 4,
  },
  instructionText: {
    fontSize: 11,
    color: '#897A96',
    lineHeight: 17,
  },

  ageSectionTitle: {
    fontFamily: 'Baloo2_800ExtraBold',
    fontSize: 18,
    marginTop: 5,
    marginBottom: 8,
  },

  // Yenilenen diş çıkarma yaşı tablosu stilleri.
  
  ageGuide: {
    marginTop: 15,
    padding: 15,
    backgroundColor: '#FFFFFF',
    borderRadius: 25,
    borderWidth: 1.5,
    elevation: 3,
    shadowColor: '#9D7B91',
    shadowOpacity: 0.08,
    shadowRadius: 9,
    overflow: 'hidden',
  },
  ageGuideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 17,
  },
  ageGuideHeaderIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  ageGuideHeaderEmoji: {
    fontSize: 29,
  },
  ageGuideHeading: {
    fontFamily: 'Baloo2_800ExtraBold',
    fontSize: 20,
  },
  ageGuideSubheading: {
    fontSize: 10,
    color: '#A69AA5',
    marginTop: 2,
  },
  ageGuideBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
  },
  ageGuideBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#8B7187',
  },
  ageGuideColumnHeaders: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    backgroundColor: '#F8F5F8',
    borderRadius: 13,
    marginBottom: 8,
  },
  ageGuideColumnText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 8,
    fontWeight: '900',
    color: '#988795',
    letterSpacing: 0.3,
  },
  ageGuideItem: {
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: 74,
  paddingVertical: 9,
  borderBottomWidth: 1,
  borderBottomColor: '#F2EDF1',
},
  ageGuideToothInfo: {
    flex: 1.35,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  ageGuideToothIllustration: {
  width: 38,
  height: 42,
  borderRadius: 13,
  borderWidth: 1,
  alignItems: 'center',
  justifyContent: 'center',
  marginRight: 7,
  position: 'relative',
},
  ageGuideToothEmoji: {
    fontSize: 21,
  },
  ageGuideToothColor: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    right: -2,
    bottom: -2,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  ageGuideName: {
  flex: 1,
  fontFamily: 'Baloo2_700Bold',
  fontSize: 10,
  color: '#514454',
  lineHeight: 14,
},
  ageGuideAgeColumn: {
    flex: 1,
    paddingHorizontal: 2,
  },
  ageGuideEruptionBox: {
    minHeight: 43,
    borderRadius: 12,
    backgroundColor: '#EDF7EA',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  ageGuideFallBox: {
    minHeight: 43,
    borderRadius: 12,
    backgroundColor: '#FFF0F5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  ageGuideAgeIcon: {
    fontSize: 12,
    marginBottom: 2,
  },
  ageGuideAge: {
    fontFamily: 'Baloo2_700Bold',
    fontSize: 10,
    color: '#66566A',
    textAlign: 'center',
  },
  ageGuideFooter: {
    padding: 11,
    borderRadius: 12,
    marginTop: 13,
  },
  ageGuideFooterText: {
    fontSize: 10,
    color: '#8F7C8C',
    fontWeight: '700',
    textAlign: 'center',
  },
  ageGuideNote: {
    color: '#9A8791',
    fontFamily: 'Baloo2_700Bold',
    fontSize: 10,
    lineHeight: 16,
    marginTop: 8,
    marginBottom: 14,
    paddingHorizontal: 4,
    },

archAgeDiagram: {
  height: 245,
  width: '100%',
  borderRadius: 22,
  marginBottom: 15,
  overflow: 'hidden',
  position: 'relative',
  alignItems: 'center',
  justifyContent: 'center',
},

archAgeGum: {
  position: 'absolute',
  width: '91%',
  height: '88%',
  borderWidth: 13,
  borderRadius: 150,
  borderBottomWidth: 13,
},

archAgeInner: {
  position: 'absolute',
  width: '67%',
  height: '58%',
  borderRadius: 120,
  opacity: 0.8,
},

archAgeTooth: {
  position: 'absolute',
  width: 30,
  height: 36,
  borderWidth: 1.5,
  borderRadius: 12,
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 3,
  elevation: 3,
},

archAgeToothEmoji: {
  fontSize: 19,
},

archAgeDot: {
  position: 'absolute',
  width: 8,
  height: 8,
  borderRadius: 4,
  right: -3,
  top: -3,
  borderWidth: 1,
  borderColor: '#FFFFFF',
},

archAgeCenterText: {
  position: 'absolute',
  fontFamily: 'Baloo2_800ExtraBold',
  fontSize: 11,
  color: '#9B788A',
  backgroundColor: 'rgba(255,255,255,0.75)',
  paddingHorizontal: 12,
  paddingVertical: 5,
  borderRadius: 12,
},

archAgeLegend: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 10,
  marginBottom: 15,
  paddingHorizontal: 3,
},

archAgeLegendItem: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 5,
},

archAgeLegendDot: {
  width: 9,
  height: 9,
  borderRadius: 5,
},

archAgeLegendText: {
  fontSize: 9,
  color: '#817383',
  fontFamily: 'Baloo2_700Bold',
},

archAgeTableHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  paddingVertical: 11,
  paddingHorizontal: 5,
  backgroundColor: '#F8F5F8',
  borderRadius: 12,
  marginBottom: 5,
},

archAgeColumn: {
  flex: 1,
  textAlign: 'center',
  fontSize: 8,
  fontWeight: '900',
  color: '#988795',
},

archAgeRow: {
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: 48,
  borderBottomWidth: 1,
  borderBottomColor: '#F2EDF1',
},

archAgeNameArea: {
  flex: 1.5,
  flexDirection: 'row',
  alignItems: 'center',
  paddingRight: 3,
},

archAgeColorBar: {
  width: 4,
  height: 27,
  borderRadius: 4,
  marginRight: 7,
},

archAgeName: {
  flex: 1,
  fontFamily: 'Baloo2_700Bold',
  fontSize: 10,
  color: '#514454',
},

archAgeValueArea: {
  flex: 1,
  alignItems: 'center',
  justifyContent: 'center',
},

archAgeValue: {
  fontFamily: 'Baloo2_700Bold',
  fontSize: 10,
  color: '#66566A',
},

  combinedAgeLabel: {
    fontSize: 8,
    color: '#A18E9C',
    fontWeight: '700',
    marginTop: 2,
  },
  combinedAgeValue: {
    fontFamily: 'Baloo2_700Bold',
    fontSize: 10,
    color: '#66566A',
    marginBottom: 2,
  },

});
