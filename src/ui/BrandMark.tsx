// The Hisaab mark: a rupee stroke inside a gradient squircle.
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, overflow: 'hidden', shadowColor: '#7C5CFF', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
      <LinearGradient colors={['#9D8CFF', '#6A4CF0', '#18B7A8']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size * 0.52} height={size * 0.52} viewBox="0 0 24 24">
          <Path d="M6 4h12M6 9h12M6 4c5.5 0 8 1.2 8 5s-3 5-8 5l8 6" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      </LinearGradient>
    </View>
  );
}
