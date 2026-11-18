
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { supabase } from '../lib/supabase';

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleAuth = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      Alert.alert(
        'Eksik bilgi',
        'E-posta adresinizi ve şifrenizi girin.'
      );
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        'Şifre çok kısa',
        'Şifreniz en az 6 karakter olmalıdır.'
      );
      return;
    }

    try {
      setLoading(true);

      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });

        if (error) {
          throw error;
        }

        if (data.session) {
          Alert.alert(
            'Hoş geldiniz! 💗',
            'Hesabınız oluşturuldu.'
          );
        } else {
          Alert.alert(
            'Kayıt başarılı 🌸',
            'E-posta adresinize doğrulama bağlantısı gönderildi. E-postanızı kontrol ederek hesabınızı doğrulayın.'
          );
          setIsSignUp(false);
        }
      } else {
        const { error } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });

        if (error) {
          throw error;
        }
      }
    } catch (error: any) {
      Alert.alert(
        isSignUp ? 'Kayıt yapılamadı' : 'Giriş yapılamadı',
        error.message || 'Bir hata oluştu. Lütfen tekrar deneyin.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.safeArea}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.logoContainer}>
          <Text style={styles.logo}>🦷</Text>

          <Text style={styles.title}>
            Minik Gülüşler
          </Text>

          <Text style={styles.subtitle}>
            Küçük gülüşlerin büyük anıları
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.emoji}>🌸</Text>

          <Text style={styles.heading}>
            {isSignUp ? 'Aramıza hoş geldiniz!' : 'Tekrar hoş geldiniz!'}
          </Text>

          <Text style={styles.description}>
            {isSignUp
              ? 'Minik Gülüşler ailesine katılın ve çocuğunuzun büyüme yolculuğunu kaydetmeye başlayın.'
              : 'Çocuğunuzun büyüme yolculuğuna kaldığınız yerden devam edin.'}
          </Text>

          <Text style={styles.label}>
            E-posta adresi
          </Text>

          <TextInput
            style={styles.input}
            placeholder="E-posta adresinizi girin"
            placeholderTextColor="#B7A9BB"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            editable={!loading}
          />

          <Text style={styles.label}>
            Şifre
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Şifrenizi girin"
            placeholderTextColor="#B7A9BB"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            editable={!loading}
            onSubmitEditing={handleAuth}
          />

          <TouchableOpacity
            style={[
              styles.primaryButton,
              loading && styles.disabledButton,
            ]}
            onPress={handleAuth}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>
                {isSignUp ? 'Kayıt ol 💗' : 'Giriş yap 💗'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.switchButton}
            onPress={() => {
              setIsSignUp(!isSignUp);
              setPassword('');
            }}
            disabled={loading}
          >
            <Text style={styles.switchText}>
              {isSignUp
                ? 'Zaten hesabınız var mı? Giriş yap'
                : 'Henüz hesabınız yok mu? Kayıt ol'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>
          Made with love for little smiles 💕
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFF9F4',
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },
  logo: {
    fontSize: 65,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#75628F',
  },
  subtitle: {
    fontSize: 13,
    color: '#A69AAA',
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 24,
    borderWidth: 1,
    borderColor: '#F3EAEF',
  },
  emoji: {
    fontSize: 32,
    textAlign: 'center',
    marginBottom: 12,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    color: '#665873',
    textAlign: 'center',
  },
  description: {
    fontSize: 12,
    color: '#A69AAA',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 10,
    marginBottom: 24,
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
  primaryButton: {
    height: 54,
    backgroundColor: '#A98BC9',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 26,
  },
  disabledButton: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  switchButton: {
    alignItems: 'center',
    marginTop: 22,
  },
  switchText: {
    color: '#9276AE',
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    textAlign: 'center',
    color: '#B7A7B8',
    fontSize: 11,
    marginTop: 30,
  },
});
