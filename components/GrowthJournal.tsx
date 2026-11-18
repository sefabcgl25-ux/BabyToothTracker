
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../lib/supabase';

type Measurement = {
  id: string;
  child_id: string;
  measured_on: string;
  height_cm: number | null;
  weight_kg: number | null;
  note: string | null;
  created_at: string;
};

type GrowthPhoto = {
  id: string;
  child_id: string;
  photo_path: string;
  photo_date: string;
  caption: string | null;
  created_at: string;
  imageUrl?: string;
};

type Props = {
  childId: string;
  childName: string;
  theme: {
    dark: string;
    purple: string;
    lightPurple: string;
    border: string;
    card: string;
  };
};

const PHOTO_BUCKET = 'growth-photos';

const monthNames = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const weekDays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getToday = () => getDateKey(new Date());

const parseDateKey = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatDate = (date: string) => {
  const parts = date.split('-');
  if (parts.length !== 3) return date;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
};

const formatPhotoDate = (dateKey: string) => {
  const date = parseDateKey(dateKey);
  return `${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}`;
};

const isValidDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = parseDateKey(date);
  return (
    !Number.isNaN(parsed.getTime()) &&
    getDateKey(parsed) === date &&
    date <= getToday()
  );
};

export default function GrowthJournal({
  childId,
  childName,
  theme,
}: Props) {
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [photos, setPhotos] = useState<GrowthPhoto[]>([]);

  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [measuredOn, setMeasuredOn] = useState(getToday());
  const [note, setNote] = useState('');

  const [photoDate, setPhotoDate] = useState(getToday());
  const [photoCaption, setPhotoCaption] = useState('');

  // Ölçüm ve fotoğraf takvimleri ayrı ayrı açılır.
  const [measurementCalendarVisible, setMeasurementCalendarVisible] =
    useState(false);
  const [photoCalendarVisible, setPhotoCalendarVisible] = useState(false);

  const [measurementCalendarMonth, setMeasurementCalendarMonth] = useState(() => {
    const selected = new Date();
    return new Date(selected.getFullYear(), selected.getMonth(), 1);
  });

  const [photoCalendarMonth, setPhotoCalendarMonth] = useState(() => {
    const selected = new Date();
    return new Date(selected.getFullYear(), selected.getMonth(), 1);
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    loadMeasurements();
    loadPhotos();
  }, [childId]);

  const loadMeasurements = async () => {
    try {
      const { data, error } = await supabase
        .from('growth_measurements')
        .select('*')
        .eq('child_id', childId)
        .order('measured_on', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMeasurements((data || []) as Measurement[]);
    } catch (error) {
      console.log('Growth measurements load error:', error);
      Alert.alert('Bir sorun oluştu', 'Ölçümler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  };

  const loadPhotos = async () => {
    try {
      const { data, error } = await supabase
        .from('growth_photos')
        .select('*')
        .eq('child_id', childId)
        .order('photo_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;

      const photoRows = (data || []) as GrowthPhoto[];

      const photosWithUrls = await Promise.all(
        photoRows.map(async (photo) => {
          const { data: signedData, error: signedError } =
            await supabase.storage
              .from(PHOTO_BUCKET)
              .createSignedUrl(photo.photo_path, 60 * 60);

          if (signedError) {
            console.log('Photo URL error:', signedError);
            return photo;
          }

          return { ...photo, imageUrl: signedData?.signedUrl };
        })
      );

      setPhotos(photosWithUrls);
    } catch (error) {
      console.log('Growth photos load error:', error);
      Alert.alert('Fotoğraflar yüklenemedi', 'Lütfen tekrar dene.');
    }
  };

  const openMeasurementCalendar = () => {
    const selectedDate = parseDateKey(measuredOn);
    setMeasurementCalendarMonth(
      new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
    );
    setMeasurementCalendarVisible((previous) => !previous);
    setPhotoCalendarVisible(false);
  };

  const openPhotoCalendar = () => {
    const selectedDate = parseDateKey(photoDate);
    setPhotoCalendarMonth(
      new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
    );
    setPhotoCalendarVisible((previous) => !previous);
    setMeasurementCalendarVisible(false);
  };

  const changeMeasurementCalendarMonth = (direction: number) => {
    setMeasurementCalendarMonth((previous) => {
      const nextMonth = new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      );
      const current = new Date();
      const currentMonth = new Date(current.getFullYear(), current.getMonth(), 1);
      return nextMonth > currentMonth ? previous : nextMonth;
    });
  };

  const changePhotoCalendarMonth = (direction: number) => {
    setPhotoCalendarMonth((previous) => {
      const nextMonth = new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      );
      const current = new Date();
      const currentMonth = new Date(current.getFullYear(), current.getMonth(), 1);
      return nextMonth > currentMonth ? previous : nextMonth;
    });
  };

  const selectMeasurementDate = (date: string) => {
    if (!isValidDate(date)) return;
    setMeasuredOn(date);
    setMeasurementCalendarVisible(false);
  };

  const selectPhotoDate = (date: string) => {
    if (!isValidDate(date)) return;
    setPhotoDate(date);
    setPhotoCalendarVisible(false);
  };

  const today = getToday();

  const getCalendarCells = (month: Date) => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(
      month.getFullYear(),
      month.getMonth() + 1,
      0
    ).getDate();

    const startingDay = (firstDay.getDay() + 6) % 7;

    return [
      ...Array(startingDay).fill(null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
  };

  const isCurrentMonth = (month: Date) => {
    const current = new Date();
    return (
      month.getFullYear() === current.getFullYear() &&
      month.getMonth() === current.getMonth()
    );
  };

  const renderCalendar = (
    calendarMonth: Date,
    selectedDate: string,
    title: string,
    onMonthChange: (direction: number) => void,
    onDateSelect: (date: string) => void,
    onClose: () => void
  ) => {
    const cells = getCalendarCells(calendarMonth);

    return (
      <View
        style={[
          styles.calendarCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <View style={styles.dateModalHeader}>
          <Text style={[styles.dateModalTitle, { color: theme.dark }]}>
            {title}
          </Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.closeButton}>✕</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.calendarHeader}>
          <TouchableOpacity
            style={styles.monthArrow}
            onPress={() => onMonthChange(-1)}
          >
            <Text style={styles.monthArrowText}>‹</Text>
          </TouchableOpacity>

          <Text style={[styles.monthTitle, { color: theme.dark }]}>
            {monthNames[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
          </Text>

          <TouchableOpacity
            style={[
              styles.monthArrow,
              isCurrentMonth(calendarMonth) && styles.disabledMonthArrow,
            ]}
            onPress={() => onMonthChange(1)}
            disabled={isCurrentMonth(calendarMonth)}
          >
            <Text style={styles.monthArrowText}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.weekRow}>
          {weekDays.map((day) => (
            <View key={day} style={styles.weekDayCell}>
              <Text style={styles.weekDayText}>{day}</Text>
            </View>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {cells.map((day, index) => {
            if (day === null) {
              return (
                <View key={`empty-${index}`} style={styles.dateDayCell} />
              );
            }

            const dateKey = getDateKey(
              new Date(
                calendarMonth.getFullYear(),
                calendarMonth.getMonth(),
                day
              )
            );

            const selected = selectedDate === dateKey;
            const isToday = today === dateKey;
            const isFuture = dateKey > today;

            return (
              <TouchableOpacity
                key={dateKey}
                style={styles.dateDayCell}
                onPress={() => onDateSelect(dateKey)}
                disabled={isFuture}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.dayCircle,
                    isToday && styles.todayCircle,
                    selected && styles.selectedDayCircle,
                    isFuture && styles.disabledDayCircle,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      isToday && styles.todayText,
                      selected && styles.selectedDayText,
                      isFuture && styles.disabledDayText,
                    ]}
                  >
                    {day}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.dateTodayButton}
          onPress={() => onDateSelect(today)}
        >
          <Text style={styles.dateTodayButtonText}>Bugünü seç</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const saveMeasurement = async () => {
    const heightValue = height.trim()
      ? Number(height.replace(',', '.'))
      : null;

    const weightValue = weight.trim()
      ? Number(weight.replace(',', '.'))
      : null;

    if (heightValue === null && weightValue === null) {
      Alert.alert(
        'Eksik bilgi',
        'Lütfen boy veya kilo bilgilerinden en az birini gir.'
      );
      return;
    }

    if (
      (heightValue !== null &&
        (!Number.isFinite(heightValue) ||
          heightValue <= 0 ||
          heightValue > 250)) ||
      (weightValue !== null &&
        (!Number.isFinite(weightValue) ||
          weightValue <= 0 ||
          weightValue > 300))
    ) {
      Alert.alert(
        'Geçersiz ölçüm',
        'Lütfen boy ve kilo için geçerli pozitif değerler gir.'
      );
      return;
    }

    if (!isValidDate(measuredOn)) {
      Alert.alert(
        'Geçersiz tarih',
        'Lütfen geçmiş veya bugüne ait geçerli bir tarih seç.'
      );
      return;
    }

    try {
      setSaving(true);

      const { error } = await supabase
        .from('growth_measurements')
        .insert({
          child_id: childId,
          measured_on: measuredOn,
          height_cm: heightValue,
          weight_kg: weightValue,
          note: note.trim() || null,
        });

      if (error) throw error;

      setHeight('');
      setWeight('');
      setNote('');
      setMeasuredOn(getToday());
      setMeasurementCalendarVisible(false);

      await loadMeasurements();
      Alert.alert('Harika! 🌟', 'Ölçüm başarıyla kaydedildi.');
    } catch (error) {
      console.log('Growth journal save error:', error);
      Alert.alert('Kaydedilemedi', 'Ölçüm kaydedilirken bir sorun oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const chooseAndUploadPhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Galeri izni gerekli',
          'Fotoğraf eklemek için galeri erişimine izin vermelisin.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];

      if (!isValidDate(photoDate)) {
        Alert.alert('Geçersiz tarih', 'Fotoğraf için geçerli bir tarih seç.');
        return;
      }

      setUploadingPhoto(true);

      const response = await fetch(asset.uri);
      const fileData = await response.arrayBuffer();
      const mimeType = asset.mimeType || 'image/jpeg';

      let extension = 'jpg';
      if (mimeType === 'image/png') extension = 'png';
      if (mimeType === 'image/webp') extension = 'webp';
      if (mimeType === 'image/heic') extension = 'heic';

      const fileName = `${childId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(fileName, fileData, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase
        .from('growth_photos')
        .insert({
          child_id: childId,
          photo_path: fileName,
          photo_date: photoDate,
          caption: photoCaption.trim() || null,
        });

      if (insertError) {
        await supabase.storage.from(PHOTO_BUCKET).remove([fileName]);
        throw insertError;
      }

      setPhotoCaption('');
      setPhotoDate(getToday());
      setPhotoCalendarVisible(false);

      await loadPhotos();
      Alert.alert('Çok güzel! 📸', 'Fotoğraf anılarına eklendi.');
    } catch (error: any) {
      console.log('Photo upload error:', error);
      Alert.alert(
        'Fotoğraf eklenemedi',
        error?.message || 'Fotoğraf yüklenirken bir sorun oluştu.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const deleteMeasurement = (measurementId: string) => {
    Alert.alert('Ölçümü sil', 'Bu ölçümü silmek istediğine emin misin?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error } = await supabase
              .from('growth_measurements')
              .delete()
              .eq('id', measurementId)
              .eq('child_id', childId);

            if (error) throw error;

            setMeasurements((previous) =>
              previous.filter((item) => item.id !== measurementId)
            );
          } catch (error) {
            console.log('Measurement delete error:', error);
            Alert.alert('Hata', 'Ölçüm silinemedi.');
          }
        },
      },
    ]);
  };

  const deletePhoto = (photo: GrowthPhoto) => {
    Alert.alert(
      'Fotoğrafı sil',
      'Bu fotoğrafı anılarından silmek istediğine emin misin?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error: deleteRowError } = await supabase
                .from('growth_photos')
                .delete()
                .eq('id', photo.id)
                .eq('child_id', childId);

              if (deleteRowError) throw deleteRowError;

              const { error: deleteFileError } = await supabase.storage
                .from(PHOTO_BUCKET)
                .remove([photo.photo_path]);

              if (deleteFileError) {
                console.log('Photo file delete error:', deleteFileError);
              }

              setPhotos((previous) =>
                previous.filter((item) => item.id !== photo.id)
              );

              Alert.alert('Silindi', 'Fotoğraf anılardan kaldırıldı.');
            } catch (error) {
              console.log('Photo delete error:', error);
              Alert.alert('Hata', 'Fotoğraf silinemedi.');
            }
          },
        },
      ]
    );
  };

  const latestMeasurement = measurements[0];
  const recentMeasurements = [...measurements].reverse().slice(-6);

  const heightValues = recentMeasurements
    .map((item) => Number(item.height_cm))
    .filter((value) => Number.isFinite(value) && value > 0);

  const weightValues = recentMeasurements
    .map((item) => Number(item.weight_kg))
    .filter((value) => Number.isFinite(value) && value > 0);

  const heightMin = heightValues.length ? Math.min(...heightValues) : 0;
  const heightMax = heightValues.length ? Math.max(...heightValues) : 0;
  const weightMin = weightValues.length ? Math.min(...weightValues) : 0;
  const weightMax = weightValues.length ? Math.max(...weightValues) : 0;

  const getBarHeight = (value: number, min: number, max: number) => {
    if (max === min) return 70;
    return 30 + ((value - min) / (max - min)) * 70;
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.card }]}>
        <ActivityIndicator size="large" color={theme.purple} />
        <Text style={[styles.loadingText, { color: theme.dark }]}>
          Büyüme bilgileri yükleniyor...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.card }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.heading, { color: theme.dark }]}>
        📏 Büyüme Günlüğü
      </Text>

      <Text style={[styles.subtitle, { color: theme.dark }]}>
        {childName} için gelişimi ve güzel anıları takip et.
      </Text>

      <View
        style={[
          styles.latestCard,
          { backgroundColor: theme.lightPurple, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.latestTitle, { color: theme.dark }]}>
          🌱 Son ölçüm
        </Text>

        {latestMeasurement ? (
          <>
            <Text style={[styles.latestDate, { color: theme.dark }]}>
              {formatDate(latestMeasurement.measured_on)}
            </Text>

            <View style={styles.latestValues}>
              <View style={styles.latestValueBox}>
                <Text style={styles.latestEmoji}>📏</Text>
                <Text style={[styles.latestNumber, { color: theme.dark }]}>
                  {latestMeasurement.height_cm !== null
                    ? `${latestMeasurement.height_cm} cm`
                    : '—'}
                </Text>
                <Text style={[styles.latestLabel, { color: theme.dark }]}>
                  Boy
                </Text>
              </View>

              <View style={styles.latestValueBox}>
                <Text style={styles.latestEmoji}>⚖️</Text>
                <Text style={[styles.latestNumber, { color: theme.dark }]}>
                  {latestMeasurement.weight_kg !== null
                    ? `${latestMeasurement.weight_kg} kg`
                    : '—'}
                </Text>
                <Text style={[styles.latestLabel, { color: theme.dark }]}>
                  Kilo
                </Text>
              </View>
            </View>
          </>
        ) : (
          <Text style={[styles.emptyLatest, { color: theme.dark }]}>
            Henüz ölçüm eklenmedi. İlk ölçümünü kaydederek başlayabilirsin.
          </Text>
        )}
      </View>

      {/* Yeni ölçüm ekle */}
      <View
        style={[
          styles.formCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          ➕ Yeni ölçüm ekle
        </Text>

        <Text style={[styles.inputLabel, { color: theme.dark }]}>
          Ölçüm tarihi
        </Text>

        <TouchableOpacity
          style={[
            styles.dateInput,
            { backgroundColor: theme.lightPurple, borderColor: theme.border },
          ]}
          onPress={openMeasurementCalendar}
          activeOpacity={0.75}
        >
          <Text style={styles.dateInputEmoji}>🗓️</Text>
          <Text style={[styles.dateInputText, { color: theme.dark }]}>
            {formatPhotoDate(measuredOn)}
          </Text>
          <Text style={[styles.dateInputArrow, { color: theme.purple }]}>
            {measurementCalendarVisible ? '⌃' : '⌄'}
          </Text>
        </TouchableOpacity>

        {measurementCalendarVisible &&
          renderCalendar(
            measurementCalendarMonth,
            measuredOn,
            'Ölçüm tarihini seç 💗',
            changeMeasurementCalendarMonth,
            selectMeasurementDate,
            () => setMeasurementCalendarVisible(false)
          )}

        <Text style={[styles.inputLabel, { color: theme.dark }]}>Boy (cm)</Text>
        <TextInput
          value={height}
          onChangeText={setHeight}
          placeholder="Örn. 105"
          placeholderTextColor="#999999"
          keyboardType="decimal-pad"
          style={[
            styles.input,
            {
              backgroundColor: theme.lightPurple,
              borderColor: theme.border,
              color: theme.dark,
            },
          ]}
        />

        <Text style={[styles.inputLabel, { color: theme.dark }]}>Kilo (kg)</Text>
        <TextInput
          value={weight}
          onChangeText={setWeight}
          placeholder="Örn. 18.5"
          placeholderTextColor="#999999"
          keyboardType="decimal-pad"
          style={[
            styles.input,
            {
              backgroundColor: theme.lightPurple,
              borderColor: theme.border,
              color: theme.dark,
            },
          ]}
        />

        <Text style={[styles.inputLabel, { color: theme.dark }]}>
          Not (isteğe bağlı)
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Örn. Doktor kontrolü sonrası"
          placeholderTextColor="#999999"
          multiline
          maxLength={300}
          style={[
            styles.input,
            styles.noteInput,
            {
              backgroundColor: theme.lightPurple,
              borderColor: theme.border,
              color: theme.dark,
            },
          ]}
        />

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={saveMeasurement}
          disabled={saving}
          style={[
            styles.saveButton,
            { backgroundColor: theme.purple },
            saving && styles.disabledButton,
          ]}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>💾 Ölçümü Kaydet</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Fotoğraf albümü */}
      <View
        style={[
          styles.photoSection,
          { backgroundColor: theme.lightPurple, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          📸 Büyüme anıları
        </Text>

        <Text style={[styles.photoDescription, { color: theme.dark }]}>
          {childName} için güzel anları fotoğraflarla sakla.
        </Text>

        <Text style={[styles.inputLabel, { color: theme.dark }]}>
          Fotoğraf tarihi
        </Text>

        <TouchableOpacity
          style={[
            styles.dateInput,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
          onPress={openPhotoCalendar}
          activeOpacity={0.75}
        >
          <Text style={styles.dateInputEmoji}>🗓️</Text>
          <Text style={[styles.dateInputText, { color: theme.dark }]}>
            {formatPhotoDate(photoDate)}
          </Text>
          <Text style={[styles.dateInputArrow, { color: theme.purple }]}>
            {photoCalendarVisible ? '⌃' : '⌄'}
          </Text>
        </TouchableOpacity>

        {photoCalendarVisible &&
          renderCalendar(
            photoCalendarMonth,
            photoDate,
            'Fotoğraf tarihini seç 💗',
            changePhotoCalendarMonth,
            selectPhotoDate,
            () => setPhotoCalendarVisible(false)
          )}

        <Text style={[styles.inputLabel, { color: theme.dark }]}>
          Fotoğraf açıklaması (isteğe bağlı)
        </Text>
        <TextInput
          value={photoCaption}
          onChangeText={setPhotoCaption}
          placeholder="Örn. İlk okul günü 🌸"
          placeholderTextColor="#999999"
          maxLength={200}
          style={[
            styles.input,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              color: theme.dark,
            },
          ]}
        />

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={chooseAndUploadPhoto}
          disabled={uploadingPhoto}
          style={[
            styles.photoButton,
            { backgroundColor: theme.purple },
            uploadingPhoto && styles.disabledButton,
          ]}
        >
          {uploadingPhoto ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>🖼️ Galeriden Fotoğraf Ekle</Text>
          )}
        </TouchableOpacity>

        <Text style={[styles.photoCount, { color: theme.dark }]}>
          {photos.length} fotoğraf anısı
        </Text>

        {photos.length === 0 ? (
          <View style={styles.emptyPhotos}>
            <Text style={styles.emptyEmoji}>🌈</Text>
            <Text style={[styles.emptyText, { color: theme.dark }]}>
              Henüz fotoğraf eklenmedi. İlk fotoğrafını ekleyerek anı
              albümünü oluşturmaya başlayabilirsin.
            </Text>
          </View>
        ) : (
          photos.map((photo) => (
            <View
              key={photo.id}
              style={[
                styles.photoCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              {photo.imageUrl ? (
                <Image
                  source={{ uri: photo.imageUrl }}
                  style={styles.photoImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.photoUnavailable}>
                  <Text style={styles.emptyEmoji}>🖼️</Text>
                  <Text style={[styles.photoUnavailableText, { color: theme.dark }]}>
                    Fotoğraf şu anda görüntülenemiyor.
                  </Text>
                </View>
              )}

              <View style={styles.photoInfo}>
                <Text style={[styles.photoDate, { color: theme.dark }]}>
                  📅 {formatDate(photo.photo_date)}
                </Text>

                {photo.caption ? (
                  <Text style={[styles.photoCaption, { color: theme.dark }]}>
                    {photo.caption}
                  </Text>
                ) : null}

                <TouchableOpacity
                  onPress={() => deletePhoto(photo)}
                  style={styles.deleteButton}
                >
                  <Text style={styles.deleteText}>Fotoğrafı Sil</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Gelişim grafikleri */}
      {measurements.length > 0 && (
        <View style={styles.chartSection}>
          <Text style={[styles.sectionTitle, { color: theme.dark }]}>
            📈 Gelişim grafikleri
          </Text>

          {heightValues.length > 0 && (
            <View
              style={[
                styles.chartCard,
                { backgroundColor: theme.lightPurple, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.chartTitle, { color: theme.dark }]}>
                📏 Boy gelişimi
              </Text>

              <View style={styles.chart}>
                {recentMeasurements.map((item) => {
                  if (item.height_cm === null) return null;
                  const value = Number(item.height_cm);

                  return (
                    <View key={`height-${item.id}`} style={styles.barColumn}>
                      <Text style={[styles.barValue, { color: theme.dark }]}>
                        {value}
                      </Text>
                      <View style={styles.barArea}>
                        <View
                          style={[
                            styles.bar,
                            {
                              height: getBarHeight(value, heightMin, heightMax),
                              backgroundColor: theme.purple,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barDate, { color: theme.dark }]}>
                        {item.measured_on.slice(5).replace('-', '/')}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <Text style={[styles.chartUnit, { color: theme.dark }]}>
                Ölçümler santimetre cinsindendir.
              </Text>
            </View>
          )}

          {weightValues.length > 0 && (
            <View
              style={[
                styles.chartCard,
                { backgroundColor: theme.lightPurple, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.chartTitle, { color: theme.dark }]}>
                ⚖️ Kilo gelişimi
              </Text>

              <View style={styles.chart}>
                {recentMeasurements.map((item) => {
                  if (item.weight_kg === null) return null;
                  const value = Number(item.weight_kg);

                  return (
                    <View key={`weight-${item.id}`} style={styles.barColumn}>
                      <Text style={[styles.barValue, { color: theme.dark }]}>
                        {value}
                      </Text>
                      <View style={styles.barArea}>
                        <View
                          style={[
                            styles.bar,
                            {
                              height: getBarHeight(value, weightMin, weightMax),
                              backgroundColor: '#36AFA0',
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barDate, { color: theme.dark }]}>
                        {item.measured_on.slice(5).replace('-', '/')}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <Text style={[styles.chartUnit, { color: theme.dark }]}>
                Ölçümler kilogram cinsindendir.
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Ölçüm geçmişi */}
      <View style={styles.historySection}>
        <Text style={[styles.sectionTitle, { color: theme.dark }]}>
          📚 Ölçüm geçmişi
        </Text>

        {measurements.length === 0 ? (
          <View
            style={[
              styles.emptyHistory,
              { backgroundColor: theme.lightPurple },
            ]}
          >
            <Text style={styles.emptyEmoji}>🌈</Text>
            <Text style={[styles.emptyText, { color: theme.dark }]}>
              Henüz kayıt yok. İlk ölçümünü eklediğinde burada görebileceksin.
            </Text>
          </View>
        ) : (
          measurements.map((item) => (
            <View
              key={item.id}
              style={[
                styles.historyCard,
                { backgroundColor: theme.lightPurple, borderColor: theme.border },
              ]}
            >
              <View style={styles.historyTop}>
                <Text style={[styles.historyDate, { color: theme.dark }]}>
                  📅 {formatDate(item.measured_on)}
                </Text>

                <TouchableOpacity
                  onPress={() => deleteMeasurement(item.id)}
                  style={styles.deleteButton}
                >
                  <Text style={styles.deleteText}>Sil</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.historyValues}>
                <Text style={[styles.historyValue, { color: theme.dark }]}>
                  📏 {item.height_cm !== null
                    ? `${item.height_cm} cm`
                    : 'Boy girilmedi'}
                </Text>

                <Text style={[styles.historyValue, { color: theme.dark }]}>
                  ⚖️ {item.weight_kg !== null
                    ? `${item.weight_kg} kg`
                    : 'Kilo girilmedi'}
                </Text>
              </View>

              {item.note ? (
                <Text style={[styles.historyNote, { color: theme.dark }]}>
                  {item.note}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </View>

      <Text style={[styles.disclaimer, { color: theme.dark }]}>
        Bu günlük ölçümleri ve anıları takip etmek içindir. Büyüme ve
        gelişim değerlendirmesi için çocuk doktoruna danışmalısın.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 20,
    borderRadius: 22,
  },
  content: {
    padding: 18,
    paddingBottom: 25,
  },
  loadingContainer: {
    marginTop: 20,
    padding: 30,
    borderRadius: 22,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  heading: {
    fontSize: 21,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 7,
    lineHeight: 20,
  },
  latestCard: {
    marginTop: 18,
    padding: 17,
    borderRadius: 19,
    borderWidth: 1,
  },
  latestTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  latestDate: {
    fontSize: 12,
    marginTop: 6,
    opacity: 0.7,
  },
  latestValues: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  latestValueBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 15,
    padding: 12,
  },
  latestEmoji: {
    fontSize: 25,
  },
  latestNumber: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 5,
  },
  latestLabel: {
    fontSize: 12,
    marginTop: 3,
  },
  emptyLatest: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 20,
  },
  formCard: {
    marginTop: 18,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 7,
    marginTop: 12,
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14,
  },
  noteInput: {
    height: 75,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  saveButton: {
    height: 49,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  photoSection: {
    marginTop: 20,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  photoDescription: {
    fontSize: 13,
    lineHeight: 20,
  },
  dateInput: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateInputEmoji: {
    fontSize: 21,
    marginRight: 11,
  },
  dateInputText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  dateInputArrow: {
    fontSize: 22,
  },
  calendarCard: {
    borderRadius: 20,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
  },
  dateModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  dateModalTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  closeButton: {
    fontSize: 20,
    color: '#A69AAA',
    paddingHorizontal: 5,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 17,
  },
  monthArrow: {
    width: 37,
    height: 37,
    borderRadius: 13,
    backgroundColor: '#F4EEF9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthArrowText: {
    color: '#967BB4',
    fontSize: 29,
    lineHeight: 32,
  },
  disabledMonthArrow: {
    opacity: 0.35,
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekDayCell: {
    width: '14.2857%',
    alignItems: 'center',
  },
  weekDayText: {
    color: '#AD9DB5',
    fontSize: 11,
    fontWeight: '700',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dateDayCell: {
    width: '14.2857%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayCircle: {
    borderWidth: 1.5,
    borderColor: '#D9B8E9',
  },
  selectedDayCircle: {
    backgroundColor: '#A98BC9',
  },
  dayText: {
    color: '#75628F',
    fontSize: 12,
    fontWeight: '600',
  },
  todayText: {
    color: '#A078BB',
    fontWeight: '800',
  },
  selectedDayText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  disabledDayCircle: {
    opacity: 0.3,
  },
  disabledDayText: {
    color: '#AAAAAA',
  },
  dateTodayButton: {
    backgroundColor: '#FCECEF',
    borderRadius: 13,
    padding: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  dateTodayButtonText: {
    color: '#A66F88',
    fontSize: 13,
    fontWeight: '800',
  },
  photoButton: {
    height: 49,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  photoCount: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 10,
  },
  emptyPhotos: {
    padding: 20,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderRadius: 14,
  },
  emptyEmoji: {
    fontSize: 35,
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  photoCard: {
    borderRadius: 15,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 13,
  },
  photoImage: {
    width: '100%',
    height: 230,
    backgroundColor: '#EEEEEE',
  },
  photoUnavailable: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
  },
  photoUnavailableText: {
    fontSize: 12,
    marginTop: 8,
  },
  photoInfo: {
    padding: 13,
  },
  photoDate: {
    fontSize: 13,
    fontWeight: '800',
  },
  photoCaption: {
    fontSize: 13,
    marginTop: 7,
    lineHeight: 19,
  },
  deleteButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#FFE7E7',
    marginTop: 10,
  },
  deleteText: {
    color: '#D94343',
    fontSize: 11,
    fontWeight: '800',
  },
  chartSection: {
    marginTop: 24,
  },
  chartCard: {
    borderRadius: 17,
    borderWidth: 1,
    padding: 14,
    marginBottom: 13,
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 15,
  },
  chart: {
    minHeight: 130,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    gap: 5,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  barValue: {
    fontSize: 10,
    fontWeight: '800',
    marginBottom: 5,
  },
  barArea: {
    height: 105,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: 22,
    minHeight: 8,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
  },
  barDate: {
    fontSize: 9,
    marginTop: 7,
  },
  chartUnit: {
    fontSize: 10,
    marginTop: 12,
    opacity: 0.7,
  },
  historySection: {
    marginTop: 23,
  },
  historyCard: {
    padding: 14,
    borderRadius: 15,
    borderWidth: 1,
    marginBottom: 10,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyDate: {
    fontSize: 13,
    fontWeight: '800',
  },
  historyValues: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 12,
  },
  historyValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  historyNote: {
    fontSize: 12,
    marginTop: 10,
    opacity: 0.8,
  },
  emptyHistory: {
    padding: 22,
    borderRadius: 16,
    alignItems: 'center',
  },
  disclaimer: {
    fontSize: 10,
    lineHeight: 16,
    opacity: 0.65,
    marginTop: 20,
    textAlign: 'center',
  },
});
