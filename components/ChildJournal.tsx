
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';

import { supabase } from '../lib/supabase';

type ChildJournalProps = {
  childId: string;
};

type JournalEntry = {
  id: string;
  child_id: string;
  entry_date: string;
  title: string | null;
  note: string | null;
  feeling: string | null;
  media_path: string | null;
  media_type: string | null;
  future_letter: string | null;
  created_at: string;
  mediaUrl: string | null;
};

type SelectedMedia = {
  uri: string;
  fileName: string | null;
  mimeType: string | null;
  type: 'image' | 'video';
};

const feelings = [
  { label: 'Mutlu', emoji: '🥰' },
  { label: 'Heyecanlı', emoji: '🤩' },
  { label: 'Huzurlu', emoji: '😌' },
  { label: 'Şaşkın', emoji: '😮' },
  { label: 'Biraz üzgün', emoji: '🥺' },
  { label: 'Yorgun', emoji: '😴' },
];

const formatDate = (value: string) => {
  const date = new Date(`${value}T12:00:00`);

  return date.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

export default function ChildJournal({
  childId,
}: ChildJournalProps) {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formVisible, setFormVisible] = useState(false);

  const [entryDate, setEntryDate] = useState(getToday());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [feeling, setFeeling] = useState('');
  const [futureLetter, setFutureLetter] = useState('');
  const [selectedMedia, setSelectedMedia] =
    useState<SelectedMedia | null>(null);

  useEffect(() => {
    loadEntries();
  }, [childId]);

  const loadEntries = async () => {
    try {
      setLoading(true);

      const { data, error } = await supabase
        .from('child_journal')
        .select(
          'id, child_id, entry_date, title, note, feeling, media_path, media_type, future_letter, created_at'
        )
        .eq('child_id', childId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;

      const loadedEntries: JournalEntry[] = [];

      for (const item of data || []) {
        let mediaUrl: string | null = null;

        if (item.media_path) {
          const { data: mediaData, error: mediaError } =
            await supabase.storage
              .from('child-journal')
              .createSignedUrl(item.media_path, 3600);

          if (!mediaError && mediaData) {
            mediaUrl = mediaData.signedUrl;
          }
        }

        loadedEntries.push({
          ...item,
          mediaUrl,
        });
      }

      setEntries(loadedEntries);
    } catch (error: any) {
      Alert.alert(
        'Günlük yüklenemedi',
        error.message || 'Günlük kayıtları alınamadı.'
      );
    } finally {
      setLoading(false);
    }
  };

  const chooseMedia = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'İzin gerekli',
          'Fotoğraf ve video seçebilmek için galeri izni vermelisin.'
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images', 'videos'],
          allowsEditing: false,
          quality: 0.8,
          videoMaxDuration: 300,
        });

      if (result.canceled || !result.assets.length) {
        return;
      }

      const asset = result.assets[0];

      const mediaType =
        asset.type === 'video' ? 'video' : 'image';

      setSelectedMedia({
        uri: asset.uri,
        fileName: asset.fileName || null,
        mimeType: asset.mimeType || null,
        type: mediaType,
      });
    } catch (error: any) {
      Alert.alert(
        'Dosya seçilemedi',
        error.message || 'Galeriden dosya alınamadı.'
      );
    }
  };

  const resetForm = () => {
    setEntryDate(getToday());
    setShowDatePicker(false);
    setTitle('');
    setNote('');
    setFeeling('');
    setFutureLetter('');
    setSelectedMedia(null);
    setFormVisible(false);
  };

  const saveEntry = async () => {
    if (!entryDate.trim()) {
      Alert.alert('Eksik bilgi', 'Lütfen günlük tarihini gir.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate.trim())) {
      Alert.alert(
        'Tarih hatası',
        'Tarih YYYY-AA-GG biçiminde olmalı.'
      );
      return;
    }

    const parsedDate = new Date(`${entryDate.trim()}T12:00:00`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== entryDate.trim()
    ) {
      Alert.alert('Geçersiz tarih', 'Lütfen geçerli bir tarih gir.');
      return;
    }

    if (
      !title.trim() &&
      !note.trim() &&
      !selectedMedia &&
      !futureLetter.trim()
    ) {
      Alert.alert(
        'Günlük boş',
        'Lütfen bir başlık, not, fotoğraf, video veya mektup ekle.'
      );
      return;
    }

    let uploadedPath: string | null = null;

    try {
      setSaving(true);

      if (selectedMedia) {
        const response = await fetch(selectedMedia.uri);

        if (!response.ok) {
          throw new Error('Seçilen dosya okunamadı.');
        }

        const fileData = await response.arrayBuffer();

        if (fileData.byteLength === 0) {
          throw new Error('Seçilen dosya boş görünüyor.');
        }

        if (fileData.byteLength > 50 * 1024 * 1024) {
          throw new Error(
            'Dosya 50 MB sınırını aşıyor. Daha küçük bir dosya seç.'
          );
        }

        const extensionFromName =
          selectedMedia.fileName
            ?.split('.')
            .pop()
            ?.toLowerCase();

        let extension =
          selectedMedia.type === 'video' ? 'mp4' : 'jpg';

        if (extensionFromName) {
          extension = extensionFromName;
        }

        let contentType =
          selectedMedia.mimeType ||
          (selectedMedia.type === 'video'
            ? 'video/mp4'
            : 'image/jpeg');

        if (extension === 'jpg' || extension === 'jpeg') {
          contentType = 'image/jpeg';
        } else if (extension === 'png') {
          contentType = 'image/png';
        } else if (extension === 'webp') {
          contentType = 'image/webp';
        } else if (extension === 'mov') {
          contentType = 'video/quicktime';
        } else if (extension === 'mp4') {
          contentType = 'video/mp4';
        }

        const fileName = `${Date.now()}.${extension}`;

        uploadedPath = `${childId}/${fileName}`;

        const { error: uploadError } =
          await supabase.storage
            .from('child-journal')
            .upload(uploadedPath, fileData, {
              contentType,
              upsert: false,
            });

        if (uploadError) throw uploadError;
      }

      const { error: insertError } = await supabase
        .from('child_journal')
        .insert({
          child_id: childId,
          entry_date: entryDate.trim(),
          title: title.trim() || null,
          note: note.trim() || null,
          feeling: feeling || null,
          media_path: uploadedPath,
          media_type: selectedMedia?.type || null,
          future_letter: futureLetter.trim() || null,
        });

      if (insertError) throw insertError;

      resetForm();

      await loadEntries();

      Alert.alert(
        'Anı saklandı! 💗',
        "Minik'in günlüğüne güzel bir hatıra daha eklendi."
      );
    } catch (error: any) {
      if (uploadedPath) {
        await supabase.storage
          .from('child-journal')
          .remove([uploadedPath]);
      }

      Alert.alert(
        'Kayıt başarısız',
        error.message || 'Günlük kaydedilemedi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const openMedia = async (entry: JournalEntry) => {
    if (!entry.mediaUrl) {
      Alert.alert('Dosya bulunamadı', 'Bu medya dosyası açılamıyor.');
      return;
    }

    try {
      await Linking.openURL(entry.mediaUrl);
    } catch {
      Alert.alert(
        'Dosya açılamadı',
        'Medya dosyası cihazda açılamadı.'
      );
    }
  };

  const renderEntry = (entry: JournalEntry) => (
    <View key={entry.id} style={styles.entryCard}>
      <View style={styles.entryDateRow}>
        <Text style={styles.entryDate}>
          📅 {formatDate(entry.entry_date)}
        </Text>

        {entry.feeling ? (
          <Text style={styles.entryFeeling}>
            {entry.feeling}
          </Text>
        ) : null}
      </View>

      {entry.title ? (
        <Text style={styles.entryTitle}>{entry.title}</Text>
      ) : null}

      {entry.mediaUrl && entry.media_type === 'image' ? (
        <Image
          source={{ uri: entry.mediaUrl }}
          style={styles.entryImage}
          resizeMode="cover"
        />
      ) : null}

      {entry.mediaUrl && entry.media_type === 'video' ? (
        <TouchableOpacity
          style={styles.videoButton}
          onPress={() => openMedia(entry)}
        >
          <Text style={styles.videoEmoji}>🎬</Text>

          <View style={{ flex: 1 }}>
            <Text style={styles.videoTitle}>Video anısı</Text>
            <Text style={styles.videoDescription}>
              Videoyu açmak için dokun
            </Text>
          </View>

          <Text style={styles.videoArrow}>›</Text>
        </TouchableOpacity>
      ) : null}

      {entry.note ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteLabel}>O gün neler oldu? 💗</Text>
          <Text style={styles.entryNote}>{entry.note}</Text>
        </View>
      ) : null}

      {entry.future_letter ? (
        <View style={styles.letterBox}>
          <Text style={styles.letterTitle}>
            💌 Gelecekteki sana...
          </Text>
          <Text style={styles.letterText}>
            {entry.future_letter}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.introCard}>
        <Text style={styles.introEmoji}>📖💗</Text>
        <Text style={styles.introTitle}>Minik Günlüğüm</Text>
        <Text style={styles.introDescription}>
          Bugünün küçük mutlulukları, yarının en güzel hatıraları.
        </Text>
      </View>

      <TouchableOpacity
        style={styles.addButton}
        onPress={() => setFormVisible(!formVisible)}
        activeOpacity={0.8}
      >
        <Text style={styles.addButtonIcon}>＋</Text>

        <View style={{ flex: 1 }}>
          <Text style={styles.addButtonTitle}>
            Yeni bir anı ekle
          </Text>
          <Text style={styles.addButtonDescription}>
            Fotoğraf, video, duygu ve mektup sakla.
          </Text>
        </View>

        <Text style={styles.addButtonArrow}>
          {formVisible ? '⌃' : '›'}
        </Text>
      </TouchableOpacity>

      {formVisible ? (
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Bugünün hatırası 💗</Text>

          <Text style={styles.label}>Tarih</Text>

          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.dateButtonText}>
              {formatDate(entryDate)}
            </Text>
            <Text style={{ fontSize: 20 }}>📅</Text>
          </TouchableOpacity>

          {showDatePicker ? (
            <View style={styles.datePickerContainer}>
              <DateTimePicker
                value={new Date(`${entryDate}T12:00:00`)}
                mode="date"
                display="inline"
                locale="tr-TR"
                maximumDate={new Date()}
                onChange={(event, selectedDate) => {
                  if (selectedDate) {
                    const year = selectedDate.getFullYear();
                    const month = String(
                      selectedDate.getMonth() + 1
                    ).padStart(2, '0');
                    const day = String(
                      selectedDate.getDate()
                    ).padStart(2, '0');

                    setEntryDate(`${year}-${month}-${day}`);
                  }
                }}
              />

              <TouchableOpacity
                onPress={() => setShowDatePicker(false)}
                style={styles.dateConfirmButton}
              >
                <Text style={styles.dateConfirmText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <Text style={styles.label}>Anıya bir başlık ver</Text>

          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Örn. Bugün ilk dişin çıktı!"
            placeholderTextColor="#B7A9BB"
            maxLength={100}
          />

          <Text style={styles.label}>
            Bugün nasıl hissediyordu? 🥰
          </Text>

          <View style={styles.feelingGrid}>
            {feelings.map(item => {
              const selected = feeling === item.label;

              return (
                <TouchableOpacity
                  key={item.label}
                  style={[
                    styles.feelingButton,
                    selected && styles.feelingButtonSelected,
                  ]}
                  onPress={() =>
                    setFeeling(selected ? '' : item.label)
                  }
                >
                  <Text style={styles.feelingEmoji}>
                    {item.emoji}
                  </Text>

                  <Text
                    style={[
                      styles.feelingText,
                      selected && styles.feelingTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>O gün neler yaşandı?</Text>

          <TextInput
            style={[styles.input, styles.multilineInput]}
            value={note}
            onChangeText={setNote}
            placeholder="Bugün dişin çıktı, çok heyecanlandık..."
            placeholderTextColor="#B7A9BB"
            multiline
            maxLength={2000}
            textAlignVertical="top"
          />

          <Text style={styles.label}>
            Fotoğraf veya video ekle
          </Text>

          {selectedMedia ? (
            <View style={styles.selectedMediaBox}>
              {selectedMedia.type === 'image' ? (
                <Image
                  source={{ uri: selectedMedia.uri }}
                  style={styles.selectedImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.selectedVideo}>
                  <Text style={styles.videoEmoji}>🎬</Text>
                  <Text style={styles.selectedVideoText}>
                    Video seçildi
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.removeMediaButton}
                onPress={() => setSelectedMedia(null)}
              >
                <Text style={styles.removeMediaText}>
                  Dosyayı kaldır
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.mediaButton}
              onPress={chooseMedia}
            >
              <Text style={styles.mediaButtonEmoji}>📷 🎥</Text>
              <Text style={styles.mediaButtonText}>
                Galeriden fotoğraf veya video seç
              </Text>
            </TouchableOpacity>
          )}

          <Text style={styles.mediaHint}>
            En fazla 50 MB · Fotoğraf ve video
          </Text>

          <Text style={styles.label}>
            Gelecekteki minik için bir mektup 💌
          </Text>

          <TextInput
            style={[
              styles.input,
              styles.multilineInput,
              styles.letterInput,
            ]}
            value={futureLetter}
            onChangeText={setFutureLetter}
            placeholder="Canım yavrum, büyüdüğünde bu günü hatırlamanı istiyorum..."
            placeholderTextColor="#B7A9BB"
            multiline
            maxLength={3000}
            textAlignVertical="top"
          />

          <TouchableOpacity
            style={[
              styles.saveButton,
              saving && styles.saveButtonDisabled,
            ]}
            onPress={saveEntry}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>
                Günlüğe kaydet 💗
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={resetForm}
            disabled={saving}
          >
            <Text style={styles.cancelButtonText}>Vazgeç</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>
          Biriktirdiğimiz anılar
        </Text>
        <Text style={styles.countText}>
          {entries.length} anı
        </Text>
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color="#A98BC9" size="large" />
          <Text style={styles.loadingText}>
            Güzel anılar yükleniyor...
          </Text>
        </View>
      ) : entries.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyEmoji}>🌸</Text>
          <Text style={styles.emptyTitle}>
            Günlüğümüz henüz boş
          </Text>
          <Text style={styles.emptyDescription}>
            İlk anını ekle ve birlikte güzel hatıralar biriktirmeye başla.
          </Text>
        </View>
      ) : (
        <View style={styles.entryList}>
          {entries.map(renderEntry)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  introCard: {
    backgroundColor: '#FFF2F7',
    borderRadius: 22,
    padding: 21,
    alignItems: 'center',
    marginBottom: 14,
  },
  introEmoji: {
    fontSize: 35,
    marginBottom: 8,
  },
  introTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#75628F',
  },
  introDescription: {
    color: '#A38FA7',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 7,
  },
  addButton: {
    backgroundColor: '#FCECEF',
    borderRadius: 19,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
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
  addButtonTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#906A7A',
  },
  addButtonDescription: {
    fontSize: 11,
    color: '#A98796',
    marginTop: 4,
  },
  addButtonArrow: {
    fontSize: 25,
    color: '#B58DA0',
    marginLeft: 8,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 21,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#F3EAEF',
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#75628F',
    marginBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    color: '#75628F',
    marginBottom: 8,
    marginTop: 15,
  },
  input: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: '#FFF9FC',
    borderWidth: 1,
    borderColor: '#F0E4EF',
    paddingHorizontal: 13,
    color: '#665873',
    fontSize: 13,
  },
  dateButton: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: '#FFF9FC',
    borderWidth: 1,
    borderColor: '#F0E4EF',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateButtonText: {
    color: '#665873',
    fontSize: 13,
  },
  datePickerContainer: {
    marginTop: 8,
  },
  dateConfirmButton: {
    backgroundColor: '#A98BC9',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  dateConfirmText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  multilineInput: {
    minHeight: 100,
    paddingTop: 13,
  },
  letterInput: {
    minHeight: 125,
    backgroundColor: '#FFF7FA',
  },
  feelingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  feelingButton: {
    width: '31%',
    minHeight: 66,
    marginRight: '2.3%',
    marginBottom: 8,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#F0E4EF',
    backgroundColor: '#FFF9FC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  feelingButtonSelected: {
    backgroundColor: '#F0E5F8',
    borderColor: '#A98BC9',
  },
  feelingEmoji: {
    fontSize: 21,
  },
  feelingText: {
    fontSize: 10,
    color: '#89799B',
    fontWeight: '700',
    marginTop: 4,
  },
  feelingTextSelected: {
    color: '#8063A1',
  },
  mediaButton: {
    minHeight: 78,
    backgroundColor: '#F4EEF9',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaButtonEmoji: {
    fontSize: 25,
    marginBottom: 5,
  },
  mediaButtonText: {
    color: '#75628F',
    fontSize: 12,
    fontWeight: '700',
  },
  mediaHint: {
    color: '#A69AAA',
    fontSize: 10,
    marginTop: 7,
  },
  selectedMediaBox: {
    alignItems: 'center',
  },
  selectedImage: {
    width: '100%',
    height: 180,
    borderRadius: 15,
  },
  selectedVideo: {
    width: '100%',
    height: 100,
    borderRadius: 15,
    backgroundColor: '#F4EEF9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedVideoText: {
    color: '#75628F',
    fontWeight: '700',
    marginTop: 5,
  },
  removeMediaButton: {
    padding: 10,
  },
  removeMediaText: {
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
  cancelButton: {
    padding: 13,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#A69AAA',
    fontWeight: '700',
    fontSize: 12,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  listTitle: {
    color: '#75628F',
    fontSize: 16,
    fontWeight: '800',
  },
  countText: {
    color: '#A98BC9',
    fontSize: 11,
    fontWeight: '700',
  },
  entryList: {
    marginBottom: 15,
  },
  entryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 19,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F3EAEF',
  },
  entryDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  entryDate: {
    color: '#A18BAA',
    fontSize: 11,
    fontWeight: '700',
  },
  entryFeeling: {
    color: '#A66F88',
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: '#FFF2F7',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  entryTitle: {
    color: '#75628F',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 10,
  },
  entryImage: {
    width: '100%',
    height: 205,
    borderRadius: 15,
    backgroundColor: '#F4EEF9',
    marginBottom: 10,
  },
  noteBox: {
    backgroundColor: '#FFF8FB',
    borderRadius: 13,
    padding: 12,
    marginTop: 5,
  },
  noteLabel: {
    color: '#A66F88',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 6,
  },
  entryNote: {
    color: '#89799B',
    fontSize: 12,
    lineHeight: 19,
  },
  letterBox: {
    backgroundColor: '#F8F1FC',
    borderRadius: 13,
    padding: 13,
    marginTop: 10,
  },
  letterTitle: {
    color: '#8B6BA9',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 7,
  },
  letterText: {
    color: '#806E91',
    fontSize: 12,
    lineHeight: 19,
  },
  videoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4EEF9',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  videoEmoji: {
    fontSize: 29,
    marginRight: 12,
  },
  videoTitle: {
    color: '#75628F',
    fontWeight: '800',
    fontSize: 13,
  },
  videoDescription: {
    color: '#A69AAA',
    fontSize: 11,
    marginTop: 4,
  },
  videoArrow: {
    fontSize: 25,
    color: '#A98BC9',
  },
  loadingBox: {
    alignItems: 'center',
    padding: 30,
  },
  loadingText: {
    color: '#A69AAA',
    fontSize: 12,
    marginTop: 10,
  },
  emptyBox: {
    backgroundColor: '#FFF8FB',
    borderRadius: 17,
    padding: 23,
    alignItems: 'center',
    marginBottom: 15,
  },
  emptyEmoji: {
    fontSize: 34,
    marginBottom: 9,
  },
  emptyTitle: {
    color: '#75628F',
    fontSize: 14,
    fontWeight: '800',
  },
  emptyDescription: {
    color: '#A69AAA',
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
  },
});
