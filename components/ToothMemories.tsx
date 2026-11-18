
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '../lib/supabase';

type ToothMemoriesProps = {
  childId: string;
};

type ToothMemory = {
  id: string;
  tooth_number: number;
  memory_date: string;
  note: string | null;
  photo_path: string | null;
  imageUrl: string | null;
};

type SelectedPhoto = {
  uri: string;
  mimeType: string | null;
  fileName: string | null;
};

const monthNames = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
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

const formatDate = (dateKey: string) => {
  const date = parseDateKey(dateKey);

  return `${date.getDate()} ${monthNames[date.getMonth()]} ${date.getFullYear()}`;
};

export default function ToothMemories({
  childId,
}: ToothMemoriesProps) {
  const [memories, setMemories] = useState<ToothMemory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [calendarVisible, setCalendarVisible] = useState(false);

  const [currentMonth, setCurrentMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  const [selectedCalendarDate, setSelectedCalendarDate] =
    useState(getToday());

  const [modalVisible, setModalVisible] = useState(false);
  const [selectedTooth, setSelectedTooth] = useState(1);
  const [memoryDate, setMemoryDate] = useState(getToday());
  const [note, setNote] = useState('');

  const [selectedPhoto, setSelectedPhoto] =
    useState<SelectedPhoto | null>(null);

  const [datePickerVisible, setDatePickerVisible] = useState(false);

  const [datePickerMonth, setDatePickerMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  useEffect(() => {
    loadMemories();
  }, [childId]);

  const loadMemories = async () => {
    try {
      setLoading(true);

      const { data, error } = await supabase
        .from('tooth_memories')
        .select('id, tooth_number, memory_date, note, photo_path')
        .eq('child_id', childId)
        .order('memory_date', { ascending: false });

      if (error) throw error;

      const loadedMemories: ToothMemory[] = [];

      for (const item of data || []) {
        let imageUrl: string | null = null;

        if (item.photo_path) {
          const { data: imageData, error: imageError } =
            await supabase.storage
              .from('tooth-photos')
              .createSignedUrl(item.photo_path, 3600);

          if (!imageError && imageData) {
            imageUrl = imageData.signedUrl;
          }
        }

        loadedMemories.push({
          ...item,
          imageUrl,
        });
      }

      setMemories(loadedMemories);
    } catch (error: any) {
      Alert.alert(
        'Anılar yüklenemedi',
        error.message || 'Diş anıları alınamadı.'
      );
    } finally {
      setLoading(false);
    }
  };

  const choosePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'İzin gerekli',
          'Fotoğraf seçebilmek için galeri izni vermelisin.'
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.8,
        });

      if (result.canceled || !result.assets.length) {
        return;
      }

      const asset = result.assets[0];

      setSelectedPhoto({
        uri: asset.uri,
        mimeType: asset.mimeType || null,
        fileName: asset.fileName || null,
      });
    } catch (error: any) {
      Alert.alert(
        'Fotoğraf seçilemedi',
        error.message || 'Galeriden fotoğraf alınamadı.'
      );
    }
  };

  const saveMemory = async () => {
    if (!memoryDate.trim()) {
      Alert.alert('Eksik bilgi', 'Anı tarihini seç.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(memoryDate.trim())) {
      Alert.alert('Tarih formatı', 'Lütfen geçerli bir tarih seç.');
      return;
    }

    const parsedDate = parseDateKey(memoryDate.trim());

    if (
      Number.isNaN(parsedDate.getTime()) ||
      getDateKey(parsedDate) !== memoryDate.trim()
    ) {
      Alert.alert('Geçersiz tarih', 'Lütfen geçerli bir tarih seç.');
      return;
    }

    if (!selectedPhoto && !note.trim()) {
      Alert.alert(
        'Anı boş',
        'Lütfen bir fotoğraf veya kısa bir not ekle.'
      );
      return;
    }

    let uploadedPath: string | null = null;

    try {
      setSaving(true);

      if (selectedPhoto) {
        const extensionFromName =
          selectedPhoto.fileName
            ?.split('.')
            .pop()
            ?.toLowerCase();

        let extension = 'jpg';
        let contentType = 'image/jpeg';

        if (extensionFromName === 'png') {
          extension = 'png';
          contentType = 'image/png';
        } else if (extensionFromName === 'webp') {
          extension = 'webp';
          contentType = 'image/webp';
        }

        const response = await fetch(selectedPhoto.uri);

        if (!response.ok) {
          throw new Error('Fotoğraf dosyası okunamadı.');
        }

        const fileData = await response.arrayBuffer();

        if (fileData.byteLength === 0) {
          throw new Error('Seçilen fotoğraf boş görünüyor.');
        }

        if (fileData.byteLength > 5 * 1024 * 1024) {
          Alert.alert(
            'Fotoğraf çok büyük',
            'Fotoğraf boyutu 5 MB sınırını aşmamalı.'
          );
          return;
        }

        const fileName = `${Date.now()}.${extension}`;

        uploadedPath = `${childId}/${selectedTooth}/${fileName}`;

        const { error: uploadError } =
          await supabase.storage
            .from('tooth-photos')
            .upload(uploadedPath, fileData, {
              contentType,
              upsert: false,
            });

        if (uploadError) throw uploadError;
      }

      const { error: insertError } = await supabase
        .from('tooth_memories')
        .insert({
          child_id: childId,
          tooth_number: selectedTooth,
          memory_date: memoryDate.trim(),
          note: note.trim() || null,
          photo_path: uploadedPath,
        });

      if (insertError) throw insertError;

      const savedDate = memoryDate.trim();
      const savedDateObject = parseDateKey(savedDate);

      setModalVisible(false);
      setDatePickerVisible(false);
      setNote('');
      setMemoryDate(getToday());
      setSelectedPhoto(null);
      setSelectedTooth(1);

      setSelectedCalendarDate(savedDate);

      setCurrentMonth(
        new Date(
          savedDateObject.getFullYear(),
          savedDateObject.getMonth(),
          1
        )
      );

      setCalendarVisible(true);

      await loadMemories();

      Alert.alert(
        'Anı kaydedildi! 💗',
        'Minik için güzel bir anı daha sakladık.'
      );
    } catch (error: any) {
      if (uploadedPath) {
        await supabase.storage
          .from('tooth-photos')
          .remove([uploadedPath]);
      }

      Alert.alert(
        'Kayıt başarısız',
        error.message || 'Anı kaydedilemedi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const openMemoryForm = (date?: string) => {
    const chosenDate = date || selectedCalendarDate;

    setSelectedTooth(1);
    setMemoryDate(chosenDate);
    setNote('');
    setSelectedPhoto(null);
    setDatePickerVisible(false);
    setModalVisible(true);
  };

  const changeMonth = (direction: number) => {
    setCurrentMonth(previous =>
      new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      )
    );
  };

  const openCalendar = () => {
    const today = new Date();

    setCurrentMonth(
      new Date(today.getFullYear(), today.getMonth(), 1)
    );

    setSelectedCalendarDate(getToday());
    setCalendarVisible(previous => !previous);
  };

  const changeDatePickerMonth = (direction: number) => {
    setDatePickerMonth(previous =>
      new Date(
        previous.getFullYear(),
        previous.getMonth() + direction,
        1
      )
    );
  };

  const selectMemoryDate = (date: string) => {
    setMemoryDate(date);
    setDatePickerVisible(false);
  };

  const openDatePicker = () => {
    const date = parseDateKey(memoryDate);

    setDatePickerMonth(
      new Date(date.getFullYear(), date.getMonth(), 1)
    );

    setDatePickerVisible(true);
  };

  const firstDay = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth(),
    1
  );

  const daysInMonth = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() + 1,
    0
  ).getDate();

  const startingDay = (firstDay.getDay() + 6) % 7;

  const calendarCells = [
    ...Array(startingDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const datePickerFirstDay = new Date(
    datePickerMonth.getFullYear(),
    datePickerMonth.getMonth(),
    1
  );

  const datePickerDays = new Date(
    datePickerMonth.getFullYear(),
    datePickerMonth.getMonth() + 1,
    0
  ).getDate();

  const datePickerStartingDay =
    (datePickerFirstDay.getDay() + 6) % 7;

  const datePickerCells = [
    ...Array(datePickerStartingDay).fill(null),
    ...Array.from(
      { length: datePickerDays },
      (_, index) => index + 1
    ),
  ];

  const memoryDates = new Set(
    memories.map(memory => memory.memory_date)
  );

  const selectedDayMemories = memories.filter(
    memory => memory.memory_date === selectedCalendarDate
  );

  const renderMemory = (memory: ToothMemory) => (
    <View key={memory.id} style={styles.memoryItem}>
      {memory.imageUrl ? (
        <Image
          source={{ uri: memory.imageUrl }}
          style={styles.memoryImage}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.noImage}>
          <Text style={styles.noImageEmoji}>🦷</Text>
        </View>
      )}

      <View style={styles.memoryInfo}>
        <Text style={styles.memoryTooth}>
          Diş {memory.tooth_number}
        </Text>

        <Text style={styles.memoryDate}>
          {formatDate(memory.memory_date)}
        </Text>

        {memory.note ? (
          <Text style={styles.memoryNote}>
            {memory.note}
          </Text>
        ) : null}
      </View>
    </View>
  );

  const renderTooth = (toothNumber: number, index: number) => {
    const selected = selectedTooth === toothNumber;
    const curve = Math.abs(4.5 - index);

    return (
      <TouchableOpacity
        key={toothNumber}
        style={[
          styles.archTooth,
          { marginTop: curve * 3 },
          selected && styles.archToothSelected,
        ]}
        onPress={() => setSelectedTooth(toothNumber)}
        activeOpacity={0.7}
      >
        <Text style={styles.archToothEmoji}>🦷</Text>

        <Text
          style={[
            styles.archToothNumber,
            selected && styles.archToothNumberSelected,
          ]}
        >
          {toothNumber}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View>
      <TouchableOpacity
        style={styles.heading}
        onPress={openCalendar}
        activeOpacity={0.75}
      >
        <View style={styles.headingText}>
          <Text style={styles.sectionTitle}>
            Tatlı anılar 📸
          </Text>

          <Text style={styles.sectionDescription}>
            Minik'in büyüme anlarını takvimde keşfet.
          </Text>
        </View>

        <Text style={styles.headingArrow}>
          {calendarVisible ? '⌃' : '⌄'}
        </Text>
      </TouchableOpacity>

      {calendarVisible ? (
        <View style={styles.calendarCard}>
          <View style={styles.calendarHeader}>
            <TouchableOpacity
              style={styles.monthArrow}
              onPress={() => changeMonth(-1)}
            >
              <Text style={styles.monthArrowText}>‹</Text>
            </TouchableOpacity>

            <Text style={styles.monthTitle}>
              {monthNames[currentMonth.getMonth()]}{' '}
              {currentMonth.getFullYear()}
            </Text>

            <TouchableOpacity
              style={styles.monthArrow}
              onPress={() => changeMonth(1)}
            >
              <Text style={styles.monthArrowText}>›</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {weekDays.map(day => (
              <View key={day} style={styles.weekDayCell}>
                <Text style={styles.weekDayText}>{day}</Text>
              </View>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {calendarCells.map((day, index) => {
              if (day === null) {
                return (
                  <View
                    key={`empty-${index}`}
                    style={styles.dayCell}
                  />
                );
              }

              const dateKey = getDateKey(
                new Date(
                  currentMonth.getFullYear(),
                  currentMonth.getMonth(),
                  day
                )
              );

              const isSelected =
                selectedCalendarDate === dateKey;

              const isToday = getToday() === dateKey;
              const hasMemory = memoryDates.has(dateKey);

              return (
                <TouchableOpacity
                  key={dateKey}
                  style={styles.dayCell}
                  onPress={() => setSelectedCalendarDate(dateKey)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.dayCircle,
                      isToday && styles.todayCircle,
                      isSelected && styles.selectedDayCircle,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isToday && styles.todayText,
                        isSelected && styles.selectedDayText,
                      ]}
                    >
                      {day}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.memoryDot,
                      hasMemory && styles.memoryDotActive,
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.calendarLegend}>
            <View style={styles.legendDot} />
            <Text style={styles.legendText}>
              Anı bulunan gün
            </Text>
          </View>

          <View style={styles.selectedDateHeader}>
            <View>
              <Text style={styles.selectedDateLabel}>
                Seçilen gün
              </Text>

              <Text style={styles.selectedDateTitle}>
                {formatDate(selectedCalendarDate)}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.addSmallButton}
              onPress={() => openMemoryForm(selectedCalendarDate)}
            >
              <Text style={styles.addSmallButtonText}>
                ＋ Anı ekle
              </Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color="#A98BC9" />
              <Text style={styles.loadingText}>
                Anılar yükleniyor...
              </Text>
            </View>
          ) : selectedDayMemories.length === 0 ? (
            <View style={styles.emptyDayBox}>
              <Text style={styles.emptyEmoji}>🌸</Text>

              <Text style={styles.emptyTitle}>
                Bu gün için henüz anı yok
              </Text>

              <Text style={styles.emptyDescription}>
                Bu güne ait güzel bir hatıra ekleyebilirsin.
              </Text>
            </View>
          ) : (
            <View style={styles.memoryList}>
              {selectedDayMemories.map(renderMemory)}
            </View>
          )}
        </View>
      ) : (
        <TouchableOpacity
          style={styles.openCalendarButton}
          onPress={openCalendar}
          activeOpacity={0.8}
        >
          <Text style={styles.openCalendarEmoji}>🗓️</Text>

          <View style={styles.addButtonContent}>
            <Text style={styles.addButtonTitle}>
              Anı takvimini aç
            </Text>

            <Text style={styles.addButtonDescription}>
              {memories.length} güzel anı biriktirildi.
            </Text>
          </View>

          <Text style={styles.addButtonArrow}>›</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={styles.addButton}
        onPress={() => openMemoryForm()}
        activeOpacity={0.8}
      >
        <Text style={styles.addButtonIcon}>＋</Text>

        <View style={styles.addButtonContent}>
          <Text style={styles.addButtonTitle}>
            Yeni diş anısı ekle
          </Text>

          <Text style={styles.addButtonDescription}>
            Fotoğraf, tarih ve kısa bir not ekleyebilirsin.
          </Text>
        </View>

        <Text style={styles.addButtonArrow}>›</Text>
      </TouchableOpacity>

      {/* Yeni anı ekleme penceresi */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setDatePickerVisible(false);
          setModalVisible(false);
        }}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Yeni diş anısı 💗
              </Text>

              <TouchableOpacity
                onPress={() => {
                  setDatePickerVisible(false);
                  setModalVisible(false);
                }}
                disabled={saving}
              >
                <Text style={styles.closeButton}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.label}>
                Hangi diş için anı ekliyorsun?
              </Text>

              <View style={styles.toothArch}>
                <Text style={styles.archLabel}>ÜST ÇENE</Text>

                <View style={styles.archRow}>
                  {Array.from(
                    { length: 10 },
                    (_, index) => renderTooth(index + 1, index)
                  )}
                </View>

                <View style={styles.archDivider} />

                <Text style={styles.archLabel}>ALT ÇENE</Text>

                <View style={styles.archRow}>
                  {Array.from(
                    { length: 10 },
                    (_, index) => renderTooth(index + 11, index)
                  )}
                </View>

                <Text style={styles.selectedToothLabel}>
                  Seçilen diş: {selectedTooth} 💗
                </Text>
              </View>

              <Text style={styles.label}>Anı tarihi</Text>

              <TouchableOpacity
                style={styles.dateInput}
                onPress={openDatePicker}
                activeOpacity={0.75}
              >
                <Text style={styles.dateInputEmoji}>🗓️</Text>

                <Text style={styles.dateInputText}>
                  {formatDate(memoryDate)}
                </Text>

                <Text style={styles.dateInputArrow}>
                  {datePickerVisible ? '⌃' : '⌄'}
                </Text>
              </TouchableOpacity>

              {/* Takvim artık aynı pencerenin içinde açılıyor */}
              {datePickerVisible && (
                <View style={styles.dateModalCard}>
                  <View style={styles.dateModalHeader}>
                    <Text style={styles.dateModalTitle}>
                      Anı tarihini seç 💗
                    </Text>

                    <TouchableOpacity
                      onPress={() => setDatePickerVisible(false)}
                    >
                      <Text style={styles.closeButton}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.calendarHeader}>
                    <TouchableOpacity
                      style={styles.monthArrow}
                      onPress={() => changeDatePickerMonth(-1)}
                    >
                      <Text style={styles.monthArrowText}>‹</Text>
                    </TouchableOpacity>

                    <Text style={styles.monthTitle}>
                      {monthNames[datePickerMonth.getMonth()]}{' '}
                      {datePickerMonth.getFullYear()}
                    </Text>

                    <TouchableOpacity
                      style={styles.monthArrow}
                      onPress={() => changeDatePickerMonth(1)}
                    >
                      <Text style={styles.monthArrowText}>›</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.weekRow}>
                    {weekDays.map(day => (
                      <View key={day} style={styles.weekDayCell}>
                        <Text style={styles.weekDayText}>{day}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.calendarGrid}>
                    {datePickerCells.map((day, index) => {
                      if (day === null) {
                        return (
                          <View
                            key={`date-empty-${index}`}
                            style={styles.dateDayCell}
                          />
                        );
                      }

                      const dateKey = getDateKey(
                        new Date(
                          datePickerMonth.getFullYear(),
                          datePickerMonth.getMonth(),
                          day
                        )
                      );

                      const selected = memoryDate === dateKey;
                      const today = getToday() === dateKey;

                      return (
                        <TouchableOpacity
                          key={dateKey}
                          style={styles.dateDayCell}
                          onPress={() => selectMemoryDate(dateKey)}
                          activeOpacity={0.7}
                        >
                          <View
                            style={[
                              styles.dayCircle,
                              today && styles.todayCircle,
                              selected && styles.selectedDayCircle,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayText,
                                today && styles.todayText,
                                selected && styles.selectedDayText,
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
                    onPress={() => selectMemoryDate(getToday())}
                  >
                    <Text style={styles.dateTodayButtonText}>
                      Bugünü seç
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={styles.label}>Kısa bir not</Text>

              <TextInput
                style={[styles.input, styles.noteInput]}
                value={note}
                onChangeText={setNote}
                placeholder="Örn. İlk dişimiz bugün çıktı! 💕"
                placeholderTextColor="#B7A9BB"
                multiline
                maxLength={500}
                textAlignVertical="top"
              />

              <Text style={styles.label}>Fotoğraf</Text>

              {selectedPhoto ? (
                <View style={styles.photoPreviewContainer}>
                  <Image
                    source={{ uri: selectedPhoto.uri }}
                    style={styles.photoPreview}
                    resizeMode="cover"
                  />

                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => setSelectedPhoto(null)}
                  >
                    <Text style={styles.removePhotoText}>
                      Fotoğrafı kaldır
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.photoButton}
                  onPress={choosePhoto}
                >
                  <Text style={styles.photoButtonEmoji}>📷</Text>

                  <Text style={styles.photoButtonText}>
                    Galeriden fotoğraf seç
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={styles.photoHint}>
                JPEG, PNG veya WebP · En fazla 5 MB
              </Text>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  saving && styles.saveButtonDisabled,
                ]}
                onPress={saveMemory}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveButtonText}>
                    Anıyı kaydet 💗
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF5F8',
    borderRadius: 17,
    padding: 13,
  },
  headingText: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#665873',
  },
  sectionDescription: {
    color: '#A69AAA',
    fontSize: 12,
    marginTop: 5,
  },
  headingArrow: {
    color: '#A98BC9',
    fontSize: 27,
    paddingHorizontal: 8,
  },
  openCalendarButton: {
    backgroundColor: '#FCECEF',
    borderRadius: 20,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  openCalendarEmoji: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 23,
    overflow: 'hidden',
    marginRight: 12,
  },
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 21,
    padding: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F3EAEF',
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
  monthTitle: {
    color: '#75628F',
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
  dayCell: {
    width: '14.2857%',
    height: 48,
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
  memoryDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 1,
    backgroundColor: 'transparent',
  },
  memoryDotActive: {
    backgroundColor: '#EC91AE',
  },
  calendarLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 17,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EC91AE',
    marginRight: 7,
  },
  legendText: {
    color: '#A69AAA',
    fontSize: 10,
  },
  selectedDateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F3EAF2',
    paddingTop: 15,
    marginBottom: 12,
  },
  selectedDateLabel: {
    color: '#AD9DB5',
    fontSize: 10,
  },
  selectedDateTitle: {
    color: '#75628F',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },
  addSmallButton: {
    backgroundColor: '#FCECEF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addSmallButtonText: {
    color: '#A66F88',
    fontSize: 11,
    fontWeight: '800',
  },
  emptyDayBox: {
    backgroundColor: '#FFF8FB',
    borderRadius: 15,
    padding: 17,
    alignItems: 'center',
  },
  addButton: {
    backgroundColor: '#FCECEF',
    borderRadius: 20,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  addButtonIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 27,
    color: '#A77F9A',
    overflow: 'hidden',
    marginRight: 12,
  },
  addButtonContent: {
    flex: 1,
  },
  addButtonTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#906A7A',
  },
  addButtonDescription: {
    fontSize: 11,
    color: '#A98796',
    lineHeight: 16,
    marginTop: 4,
  },
  addButtonArrow: {
    fontSize: 27,
    color: '#B58DA0',
    marginLeft: 8,
  },
  loadingBox: {
    alignItems: 'center',
    padding: 25,
  },
  loadingText: {
    color: '#A69AAA',
    fontSize: 12,
    marginTop: 9,
  },
  emptyEmoji: {
    fontSize: 30,
    marginBottom: 8,
  },
  emptyTitle: {
    color: '#75628F',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyDescription: {
    color: '#A69AAA',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 7,
  },
  memoryList: {
    gap: 12,
  },
  memoryItem: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F3EAEF',
    alignItems: 'center',
  },
  memoryImage: {
    width: 88,
    height: 88,
    borderRadius: 13,
    backgroundColor: '#F4EEF9',
  },
  noImage: {
    width: 88,
    height: 88,
    borderRadius: 13,
    backgroundColor: '#F4EEF9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noImageEmoji: {
    fontSize: 34,
  },
  memoryInfo: {
    flex: 1,
    marginLeft: 13,
  },
  memoryTooth: {
    fontSize: 14,
    fontWeight: '800',
    color: '#75628F',
  },
  memoryDate: {
    color: '#A69AAA',
    fontSize: 11,
    marginTop: 4,
  },
  memoryNote: {
    color: '#89799B',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 7,
  },
  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(35, 25, 45, 0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFF9FC',
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    padding: 22,
    paddingBottom: 35,
    maxHeight: '92%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  modalTitle: {
    color: '#75628F',
    fontSize: 20,
    fontWeight: '800',
  },
  closeButton: {
    fontSize: 22,
    color: '#A69AAA',
    padding: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    color: '#75628F',
    marginBottom: 9,
    marginTop: 14,
  },
  toothArch: {
    backgroundColor: '#FFF7FA',
    borderRadius: 20,
    paddingVertical: 17,
    paddingHorizontal: 5,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#F3E5EF',
  },
  archLabel: {
    color: '#A98BC9',
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 8,
    letterSpacing: 1,
  },
  archRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  archTooth: {
    width: '9.5%',
    minHeight: 57,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F0E4EF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
  },
  archToothSelected: {
    backgroundColor: '#A98BC9',
    borderColor: '#9272B8',
    transform: [{ scale: 1.08 }],
  },
  archToothEmoji: {
    fontSize: 18,
  },
  archToothNumber: {
    fontSize: 10,
    fontWeight: '800',
    color: '#89799B',
    marginTop: 2,
  },
  archToothNumberSelected: {
    color: '#FFFFFF',
  },
  archDivider: {
    height: 1,
    backgroundColor: '#F0E4EF',
    marginHorizontal: 12,
    marginVertical: 13,
  },
  selectedToothLabel: {
    textAlign: 'center',
    color: '#967BB4',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 15,
  },
  dateInput: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F0E4EF',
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
    color: '#75628F',
    fontSize: 13,
    fontWeight: '700',
  },
  dateInputArrow: {
    color: '#A98BC9',
    fontSize: 22,
  },
  input: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F0E4EF',
    paddingHorizontal: 13,
    color: '#665873',
    fontSize: 13,
  },
  noteInput: {
    minHeight: 90,
    paddingTop: 13,
  },
  photoButton: {
    minHeight: 75,
    backgroundColor: '#F4EEF9',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  photoButtonEmoji: {
    fontSize: 25,
  },
  photoButtonText: {
    color: '#75628F',
    fontSize: 13,
    fontWeight: '700',
  },
  photoHint: {
    color: '#A69AAA',
    fontSize: 10,
    marginTop: 8,
  },
  photoPreviewContainer: {
    alignItems: 'center',
  },
  photoPreview: {
    width: '100%',
    height: 180,
    borderRadius: 15,
    backgroundColor: '#F4EEF9',
  },
  removePhotoButton: {
    padding: 10,
  },
  removePhotoText: {
    color: '#C56E83',
    fontSize: 12,
    fontWeight: '700',
  },
  saveButton: {
    height: 53,
    backgroundColor: '#A98BC9',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  dateModalCard: {
    width: '100%',
    backgroundColor: '#FFF9FC',
    borderRadius: 20,
    padding: 14,
    marginTop: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#F0E4EF',
  },
  dateModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  dateModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#75628F',
  },
  dateDayCell: {
    width: '14.2857%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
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
});
