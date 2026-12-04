import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Compass, Home, Info, User, Users, type LucideIcon } from 'lucide-react-native';
import { SessionProvider } from '../providers/SessionProvider';
import { HomeScreen } from '../screens/HomeScreen';
import { colors } from '../theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const icon = (Icon: LucideIcon) =>
  function TabIcon({ color, size }: { color: string; size: number }) {
    return <Icon size={size - 2} color={color} />;
  };

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        // No fixed height: the tab bar must grow to clear the system gesture area.
        tabBarStyle: { backgroundColor: '#122018', borderTopColor: colors.border, paddingTop: 6 },
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: icon(Home) }} />
      {/* getComponent defers loading maps and the other screens until first opened. */}
      <Tab.Screen
        name="TripWorkspace"
        getComponent={() => require('../screens/TripScreen').TripScreen}
        options={{ tabBarLabel: 'Trip Workspace', tabBarIcon: icon(Compass) }}
      />
      <Tab.Screen name="Rides" getComponent={() => require('../screens/RidesScreen').RidesScreen} options={{ tabBarIcon: icon(Users) }} />
      <Tab.Screen
        name="HowItWorks"
        getComponent={() => require('../screens/HowItWorksScreen').HowItWorksScreen}
        options={{ tabBarLabel: 'How It Works', tabBarIcon: icon(Info) }}
      />
      <Tab.Screen name="Profile" getComponent={() => require('../screens/ProfileScreen').ProfileScreen} options={{ tabBarIcon: icon(User) }} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  return (
    <SessionProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Group screenOptions={{ presentation: 'modal', animation: 'slide_from_bottom' }}>
            <Stack.Screen name="Login" getComponent={() => require('../screens/AuthScreen').LoginScreen} />
            <Stack.Screen name="SignUp" getComponent={() => require('../screens/AuthScreen').SignUpScreen} />
          </Stack.Group>
        </Stack.Navigator>
      </NavigationContainer>
    </SessionProvider>
  );
}
