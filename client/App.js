import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Feather } from '@expo/vector-icons';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import AuthScreen from './src/screens/auth/AuthScreen';
import OnboardingGate from './src/app/OnboardingGate';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

function AppContent() {
  const [fontsLoaded, fontError] = useFonts(Feather.font);
  const { loading, user } = useAuth();
  const { colors } = useTheme();

  if (fontError) {
    return (
      <>
        <StatusBar style="light" />
        <SafeAreaView style={[styles.loading, { backgroundColor: colors.background }]}>
          <Text style={{ color: colors.textPrimary }}>Unable to load icon fonts.</Text>
        </SafeAreaView>
      </>
    );
  }

  if (!fontsLoaded || loading) {
    return (
      <>
        <StatusBar style="light" />
        <SafeAreaView style={[styles.loading, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.accent} />
        </SafeAreaView>
      </>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <NavigationContainer>
        {user ? <OnboardingGate /> : <AuthScreen />}
      </NavigationContainer>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
