import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Reveal, Row, Screen, T, haptic } from '@/ui/kit';
import { font, useTheme } from '@/ui/theme';

const URL_TEMPLATE = 'hisaab://add?sms=';

const STEPS = [
  { title: 'Open Shortcuts → Automation → +', body: 'Shortcuts comes with every iPhone.' },
  { title: 'Choose “Message”', body: 'Message Contains:  Rs  — leave Sender empty so every bank is covered. Pick “Run Immediately” and switch off “Notify When Run”.' },
  { title: 'Add the action “URL Encode”', body: 'Set its input to Shortcut Input → Message → Content.' },
  { title: 'Add “Text”', body: 'Paste the link below, then insert the “URL Encoded Text” variable right after it, with no space.' },
  { title: 'Add “Open URLs”', body: 'It opens the Text from step 4. Tap Done.' },
  { title: 'Repeat once with “INR”', body: 'Some banks write INR instead of Rs.' },
];

export default function IosSetup() {
  const c = useTheme();
  const [copied, setCopied] = useState(false);
  return (
    <Screen padTop={false}>
      <Card style={{ gap: 6, borderColor: c.brand + '50' }}>
        <T v="h3">Why this step?</T>
        <T v="small">Apple doesn't allow any app to read SMS. A personal Shortcuts automation — which you control — hands each bank SMS to Hisaab. About 3 minutes, once. Messages never leave your iPhone.</T>
      </Card>
      {STEPS.map((s, i) => (
        <Reveal key={s.title} i={i}>
          <Card>
            <Row style={{ alignItems: 'flex-start' }} gap={12}>
              <View style={{ width: 30, height: 30, borderRadius: 11, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
                <T v="small" color="#fff" style={{ fontFamily: font.heavy }}>{i + 1}</T>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T v="bodyB">{s.title}</T>
                <T v="small">{s.body}</T>
              </View>
            </Row>
          </Card>
        </Reveal>
      ))}
      <Card style={{ gap: 10 }}>
        <T v="label">LINK FOR STEP 4</T>
        <T v="bodyB" style={{ fontFamily: 'monospace' }}>{URL_TEMPLATE}</T>
        <Button title={copied ? 'Copied' : 'Copy link'} icon={copied ? 'checkmark' : 'copy-outline'} kind="secondary" onPress={async () => { await Clipboard.setStringAsync(URL_TEMPLATE); haptic('success'); setCopied(true); }} />
      </Card>
      <Card style={{ gap: 4 }}>
        <T v="h3">Test it</T>
        <T v="small">Send ₹1 to a friend by UPI. Hisaab opens for a moment and shows “1 saved”. Promotional or OTP messages are ignored automatically.</T>
      </Card>
    </Screen>
  );
}
