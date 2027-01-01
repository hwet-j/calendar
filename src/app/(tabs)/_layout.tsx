import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/theme';

/** 아래 탭: 달력 · 메모 */
export default function TabsLayout() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarHideOnKeyboard: true,
      tabBarActiveTintColor: t.primary, tabBarInactiveTintColor: t.sub,
      // 높이를 직접 주면 아래 여백(제스처 막대)도 직접 더해야 한다
      tabBarStyle: { height: 58 + insets.bottom, paddingTop: 4, backgroundColor: t.card, borderTopColor: t.line }, tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      sceneStyle: { backgroundColor: t.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: '달력', tabBarIcon: ({ focused, size }) => <Ionicons name="calendar-outline" size={size} color={focused ? t.primary : t.sub} /> }} />
      <Tabs.Screen name="memo" options={{ title: '메모', tabBarIcon: ({ focused, size }) => <Ionicons name="checkbox-outline" size={size} color={focused ? t.primary : t.sub} /> }} />
    </Tabs>
  );
}
