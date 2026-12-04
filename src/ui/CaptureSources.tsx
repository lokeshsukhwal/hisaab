// The list of automatic tracking sources and their live status — used in setup and settings.
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, View } from 'react-native';

import { requestAlertPermission } from '@/data/alerts';
import { useLedger } from '@/data/LedgerContext';
import { notificationAccessEnabled, openNotificationAccessSettings } from '../../modules/payment-notifications';

import { Card, Divider, Ionicons, PressableScale, Row, T, haptic, type IconName } from './kit';
import { font, useTheme } from './theme';

type Status = 'on' | 'off' | 'na';

function SourceRow({ icon, color, title, body, status, action, onPress }: { icon: IconName; color: string; title: string; body: string; status: Status; action: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Row gap={12} style={{ paddingVertical: 12, alignItems: 'flex-start' }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={19} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyB">{title}</T>
        <T v="small">{body}</T>
      </View>
      {status === 'on' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 2 }}>
          <Ionicons name="checkmark-circle" size={18} color={c.income} />
          <T v="small" color={c.income} style={{ fontFamily: font.bold }}>On</T>
        </View>
      ) : (
        <PressableScale onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: c.brandSoft }}>
          <T v="small" color={c.brand} style={{ fontFamily: font.bold }}>{action}</T>
        </PressableScale>
      )}
    </Row>
  );
}

export function CaptureSources({ compact }: { compact?: boolean }) {
  const { smsAvailable, notificationsAvailable, syncNow } = useLedger();
  const [sms, setSms] = useState<Status>('na');
  const [notif, setNotif] = useState<Status>('na');
  const [alerts, setAlerts] = useState<Status>('off');

  const refresh = useCallback(async () => {
    if (Platform.OS === 'android') {
      if (smsAvailable) setSms((await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS)) ? 'on' : 'off');
      if (notificationsAvailable) setNotif(notificationAccessEnabled() ? 'on' : 'off');
    }
  }, [smsAvailable, notificationsAvailable]);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  const allowSms = async () => {
    const r = await PermissionsAndroid.requestMultiple([PermissionsAndroid.PERMISSIONS.READ_SMS, PermissionsAndroid.PERMISSIONS.RECEIVE_SMS]);
    if (r[PermissionsAndroid.PERMISSIONS.READ_SMS] === PermissionsAndroid.RESULTS.GRANTED) {
      haptic('success');
      setSms('on');
      syncNow(true).catch(() => {});
    }
  };

  // web preview used for screenshots can show the Android layout
  const androidPreview = Platform.OS === 'web' && (() => { try { return window.localStorage.getItem('hisaab.preview') === 'android'; } catch { return false; } })();
  const rows: React.ReactNode[] = [];
  if (Platform.OS === 'android' || androidPreview) {
    rows.push(
      <SourceRow key="sms" icon="chatbubble-ellipses" color="#8B7CFF" title="Bank SMS" body="Every debit, credit, card spend and ATM withdrawal. Reads the last 12 months on first run." status={smsAvailable ? sms : 'off'} action={smsAvailable || androidPreview ? 'Allow' : 'Needs app build'} onPress={smsAvailable ? allowSms : () => {}} />,
      <SourceRow key="notif" icon="notifications" color="#3DD6C6" title="UPI app alerts" body="Google Pay, PhonePe, Paytm & bank apps. Gives real shop names behind QR codes and catches payments without SMS." status={notificationsAvailable ? notif : 'off'} action={notificationsAvailable || androidPreview ? 'Turn on' : 'Needs app build'} onPress={() => openNotificationAccessSettings()} />,
    );
  } else if (Platform.OS === 'ios') {
    rows.push(<SourceRow key="ios" icon="flash" color="#8B7CFF" title="Bank SMS via Shortcuts" body="Apple doesn't let apps read SMS. A 3-minute Shortcuts automation hands each bank SMS to Hisaab." status="off" action="Set up" onPress={() => router.push('/ios-setup')} />);
  }
  rows.push(
    <SourceRow key="stmt" icon="document-text" color="#F59E0B" title="Bank statements" body="Import CSV statements from any bank to fill gaps and past months." status="off" action="Import" onPress={() => router.push('/import')} />,
  );
  if (Platform.OS !== 'web' || androidPreview) {
    rows.push(<SourceRow key="alerts" icon="sparkles" color="#F472B6" title="Smart alerts" body="Salary credited, big spends, budgets crossed, bills due tomorrow." status={alerts} action="Allow" onPress={async () => setAlerts((await requestAlertPermission()) ? 'on' : 'off')} />);
  }
  if (!compact) rows.push(<SourceRow key="email" icon="mail" color="#60A5FA" title="Bank email alerts" body="Coming soon — reads bank alert emails for people whose SMS go elsewhere." status="off" action="Soon" onPress={() => {}} />);

  return (
    <Card pad={4} style={{ paddingVertical: 4 }}>
      {rows.map((r, i) => (
        <View key={i}>
          {i > 0 && <Divider inset={52} />}
          {r}
        </View>
      ))}
    </Card>
  );
}
