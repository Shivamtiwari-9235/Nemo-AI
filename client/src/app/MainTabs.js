import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Feather } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import NemoMascot from '../components/nemo/NemoMascot';
import { useTheme } from '../theme/ThemeContext';
import { TYPOGRAPHY } from '../theme/tokens';
import HomeScreen from '../screens/dashboard/HomeScreen';
import MoneyScreen from '../screens/money/MoneyScreen';
import NemoRoomScreen from '../screens/nemo/NemoRoomScreen';
import GoalsScreen from '../screens/goals/GoalsScreen';
import MeScreen from '../screens/me/MeScreen';

const Tab = createBottomTabNavigator();

export default function MainTabs() {
  const { colors, spacing } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          paddingTop: spacing.xs,
          overflow: 'visible',
        },
        tabBarItemStyle: { minHeight: 48 },
        tabBarLabelStyle: { fontSize: TYPOGRAPHY.captionSize },
        tabBarActiveTintColor: colors.mint,
        tabBarInactiveTintColor: colors.text2,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarIcon: ({ color, size }) => <Feather name="home" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Money"
        component={MoneyScreen}
        options={{ tabBarIcon: ({ color, size }) => <Feather name="credit-card" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Nemo"
        component={NemoRoomScreen}
        options={{
          tabBarIcon: () => (
            <NemoMascot
              expression="neutral"
              size="sm"
              float={false}
              style={{ marginTop: -spacing.md }}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Goals"
        component={GoalsScreen}
        options={{ tabBarIcon: ({ color, size }) => <Feather name="target" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Me"
        component={MeScreen}
        options={{ tabBarIcon: ({ color, size }) => <Feather name="user" color={color} size={size} /> }}
      />
    </Tab.Navigator>
  );
}
