import React, { useState, useEffect, useRef } from 'react';

import { View, Text, StyleSheet, SafeAreaView, Alert, TouchableOpacity, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withRepeat, withTiming, withSequence } from 'react-native-reanimated';
import { Audio } from 'expo-av';
import * as SecureStore from 'expo-secure-store';
import { sipClient } from '../lib/sipClient';
import { useKeepAwake } from 'expo-keep-awake';
import * as Notifications from 'expo-notifications';

export default function CallScreen() {
  useKeepAwake();
  const router = useRouter();
  const { number } = useLocalSearchParams();
  
  const [callDuration, setCallDuration] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [callStatus, setCallStatus] = useState('SOZLANMOQDA...'); 
  const [errorMessage, setErrorMessage] = useState('');
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const durationRef = useRef(0);



  // Animatsiyalar uchun qadriyatlar
  const pulseScale = useSharedValue(1);
  const avatarScale = useSharedValue(0.5);
  const avatarOpacity = useSharedValue(0);

  const startForegroundService = async () => {
    if (Platform.OS !== 'android') return;
    try {
      await Notifications.setNotificationChannelAsync('call', {
        name: 'Active Call',
        importance: Notifications.AndroidImportance.HIGH,
      });
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Suhbat davom etmoqda',
          body: 'AI Sales Pilot orqali gaplashyapsiz...',
          sticky: true,
        },
        trigger: null,
        identifier: 'active-call',
      });
    } catch (e) {
      console.log('Notification Error', e);
    }
  };

  const stopForegroundService = async () => {
    try {
      await Notifications.dismissNotificationAsync('active-call');
    } catch (e) {}
  };

  useEffect(() => {
    // Ekran ochilganda "Gudok" animatsiyasini boshlash
    avatarScale.value = withSpring(1);
    avatarOpacity.value = withTiming(1, { duration: 500 });
    pulseScale.value = withRepeat(
      withSequence(withTiming(1.2, { duration: 1000 }), withTiming(1, { duration: 1000 })),
      -1, true
    );

    const initCall = async () => {
      // 1. Mikrofon ruxsatini oldindan so'rash (WebRTC session uchun muhim)
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
          Alert.alert("Ruxsat yo'q", "Qo'ng'iroq qilish uchun mikrofon kerak!", [
              { text: "OK", onPress: () => router.back() }
          ]);
          return;
      }

      // Audio-ni VOIP rejimiga o'tkazish
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false, // Dinamikda gaplashish uchun
      });

      // 2. Foydalanuvchi SIP ma'lumotlarini o'qish
      let userDataStr = null;
      if (Platform.OS === 'web') {
        userDataStr = localStorage.getItem('user_data');
      } else {
        userDataStr = await SecureStore.getItemAsync('user_data');
      }

      if (!userDataStr) {
        Alert.alert("Xato", "SIP parollari topilmadi. Qaytadan login qiling.");
        router.back();
        return;
      }

      const userData = JSON.parse(userDataStr);
      if (!userData.zadarmSipBase || !userData.sipExtension || !userData.sipPassword) {
         Alert.alert("Xato", "Sizga ATS raqami yoki paroli biriktirilmagan!");
         // Fallback mock uchun (agar xohlasangiz) lekin rostdan ishlashi uchun bular kerak.
      }

      const sipUsername = `${userData.zadarmSipBase}-${userData.sipExtension}`;
      const sipPassword = userData.sipPassword;

      // 3. SIP-ni ishga tushirish
      console.log(`[CALL] Initializing SIP as ${sipUsername}...`);

      await sipClient.initialize(
        sipUsername,
        sipPassword,
        async () => {
          // Disconnect callback
          console.log("[CALL] SIP Disconnected. Stopping recording...");
          await stopRecordingAndUpload(true);
          router.back();
        },
        () => {
          // General Answered callback
        }
      );

      // 3. Start Recording IMMEDIATELY (for testing/local purposes)
      console.log("[CALL] Recording starting now...");
      startRecording();
      setCallStatus('BOG\'LANMOQDA (TEST)...');

      // 4. Start timer immediately
      timerRef.current = setInterval(() => {
        setCallDuration((prev) => {
          const next = prev + 1;
          durationRef.current = next;
          return next;
        });
      }, 1000);

      // 5. Attempt SIP call in background
      startForegroundService();
      sipClient.makeCall(
        (number as string), 
        () => {
          console.log("[CALL] SIP Answered!");
          setCallStatus('CONNECTED');
        },
        () => {
          console.log("[CALL] SIP Ended");
          handleHangUp();
        }
      );
    };

    initCall();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      stopForegroundService();
      sipClient.dispose();
      // Cleanup: Agar recording qolib ketgan bo'lsa to'xtatamiz
      if (recordingRef.current) {
         recordingRef.current.stopAndUnloadAsync().catch(console.error);
         recordingRef.current = null;
      }
    };

  }, []);


  // Format Timer (MM:SS)
  const formatTime = (seconds: number) => {
    const min = Math.floor(seconds / 60).toString().padStart(2, '0');
    const sec = (seconds % 60).toString().padStart(2, '0');
    return `${min}:${sec}`;
  };

  const startRecording = async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert("Ruxsat yo'q", "Ovoz yozayotgan ilovaga mikrofon kerak!");
        return;
      }
      
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      
      recordingRef.current = recording;
      setIsRecording(true);
      console.log('Recording started');

    } catch (err) {
      console.error('Failed to start recording', err);
    }
  };

  const stopRecordingAndUpload = async (shouldUpload = true) => {
    if (!recordingRef.current) return;

    try {
      setIsRecording(false);
      const rec = recordingRef.current;
      recordingRef.current = null;
      
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      console.log('Recording stopped and saved at', uri);

      if (shouldUpload && uri) {
        // Hamma qo'ng'iroqlarni yuklash (testing uchun)
        if (durationRef.current >= 0) {
            console.log("[CALL] Uploading recording...");
            uploadAudio(uri);
        }
      }

    } catch (err) {
      console.error('Failed to stop recording', err);
    }
  };

  const uploadAudio = async (uri: string) => {
    try {
      // 1. Tokenni olish
      let token = null;
      if (Platform.OS === 'web') {
        token = localStorage.getItem('auth_token');
      } else {
        token = await SecureStore.getItemAsync('auth_token');
      }

      if (!token) {
         console.warn("Foydalanuvchi tokeni topilmadi!");
         return;
      }

      // API URL sozlash (Webda localhost, Mobilda IP yaxshi)
      const API_URL = Platform.OS === 'web' ? 'http://localhost:3000' : 'http://172.24.96.1:3000'; 
      
      let formData = new FormData();
      
      if (Platform.OS === 'web') {
        // Webda URI bu aslida blob URL, uni haqiqiy blobga o'tkazish kerak
        const response = await fetch(uri);
        const blob = await response.blob();
        formData.append('audio', blob, 'test_call_recording.m4a');
      } else {
        formData.append('audio', {
          uri: uri,
          name: 'test_call_recording.m4a',
          type: 'audio/m4a'
        } as any);
      }

      formData.append('customerPhone', (number as string) || '+998900000000');
      formData.append('durationSec', durationRef.current.toString());

      console.log("[UPLOAD] Final Step: Sending fetch to", `${API_URL}/api/upload/audio`);

      const response = await fetch(`${API_URL}/api/upload/audio`, {
        method: 'POST',
        body: formData,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          // Note: Content-Type omitted so browser sets boundary
        },
      });

      console.log("[UPLOAD] Status Received:", response.status);
      
      let result;
      try {
          const text = await response.text();
          console.log("[UPLOAD] Raw Response Text:", text);
          result = JSON.parse(text);
      } catch (e) {
          console.error("[UPLOAD] JSON Parse Error:", e);
          result = { error: "Server noto'g'ri javob qaytardi" };
      }

      if (response.ok) {
         console.log("[UPLOAD] SUCCESS!");
         const msg = "Ajoyib! Ovoz AI tahlili uchun yuborildi. Dashboarddan tekshiring.";
         if (Platform.OS === 'web') {
           window.alert(msg);
         } else {
           Alert.alert("Ajoyib!", msg);
         }
      } else {
         const errorMsg = result.error || "Audio yuklashda xatolik (Status: " + response.status + ")";
         console.error("[UPLOAD] FAILED:", errorMsg);
         if (Platform.OS === 'web') {
           window.alert("Xato: " + errorMsg);
         } else {
           Alert.alert("Xato", errorMsg);
         }
      }
    } catch (error: any) {
      console.error("[UPLOAD] FATAL ERROR:", error);
      const fatalMsg = "Serverga ulanib bo'lmadi! Tarmoqni yoki IP-ni tekshiring. (Xato: " + error.message + ")";
      if (Platform.OS === 'web') {
        window.alert(fatalMsg);
      } else {
        Alert.alert("Xatolik", fatalMsg);
      }
    }
  };

  const handleHangUp = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    stopForegroundService();
    sipClient.hangUp();
    // Muhim: Navigatsiyadan OLDIN stopRecordingandUpload chaqiramiz (kutib kutmasligimiz ixtiyoriy lekin yozish to'xtashi shart)
    await stopRecordingAndUpload(true); 
    router.back();
  };


  const animatedPulseStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: pulseScale.value }],
      opacity: 1 - (pulseScale.value - 1) * 2, // Kattalashganda shaffoflashadi
    };
  });

  const animatedAvatarStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: avatarScale.value }],
      opacity: avatarOpacity.value,
    };
  });

  return (
    <SafeAreaView style={styles.container}>
      {/* Yuqori qism - Foydalanuvchi info */}
      <View style={styles.topSection}>
        <Text style={{ color: '#fff', fontSize: 16, marginBottom: 10 }}>{callStatus}</Text>
        <View style={styles.avatarWrapper}>

          <Animated.View style={[styles.pulseCircle, animatedPulseStyle]} />
          <Animated.View style={[styles.avatar, animatedAvatarStyle]}>
             <Text style={styles.avatarText}>{((number as string) || "Unknown").charAt(0) || "U"}</Text>
          </Animated.View>
        </View>

        <Text style={styles.nameText}>Mijoz bilan suhbat</Text>
        <Text style={styles.numberText}>{number}</Text>
        
        <View style={styles.statusContainer}>
           {isRecording && <Ionicons name="mic" size={16} color="#EF4444" style={{marginRight: 6}}/>}
          <Text style={styles.timeText}>{formatTime(callDuration)}</Text>
        </View>
        <Text style={styles.recordingText}>
            {isRecording ? "Ovoz yozilmoqda (AI uchun)..." : ""}
        </Text>
        {errorMessage ? (
          <Text style={{color: '#ff4444', fontSize: 16, textAlign: 'center', marginTop: 20, marginHorizontal: 20}}>
            {errorMessage}
          </Text>
        ) : null}
      </View>

      {/* Pastki qism - Boshqaruv elementlari */}
      <View style={styles.bottomSection}>
        <Animated.View style={styles.hangupWrapper}>
          <TouchableOpacity onPress={handleHangUp} style={styles.hangupButton}>
             <Ionicons name="call-outline" size={36} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
          </TouchableOpacity>
          <Text style={styles.hangupText}>Tugatish</Text>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A', // Slate 900
    justifyContent: 'space-between',
  },
  topSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 60,
  },
  avatarWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 40,
    width: 150,
    height: 150,
  },
  pulseCircle: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(56, 189, 248, 0.2)', // Sky blue shaffof
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#1E293B',
    borderWidth: 2,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  avatarText: {
    fontSize: 42,
    color: '#38BDF8',
    fontWeight: '600',
  },
  nameText: {
    fontSize: 28,
    color: '#F8FAFC',
    fontWeight: '600',
    marginBottom: 8,
  },
  numberText: {
    fontSize: 20,
    color: '#94A3B8',
    letterSpacing: 1,
    marginBottom: 16,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  timeText: {
    fontSize: 22,
    color: '#10B981', // Emerald 500
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  recordingText: {
      fontSize: 12,
      color: '#EF4444',
      marginTop: 8,
      fontWeight: '500'
  },
  bottomSection: {
    paddingBottom: 60,
    alignItems: 'center',
  },
  hangupWrapper: {
    alignItems: 'center',
  },
  hangupButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#EF4444', // Red 500
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 8,
    marginBottom: 12,
  },
  hangupText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '500',
  },
});
